import { fetchwithRequestOptions } from "@continuedev/fetch";
import { ChatMessage, IDE, PromptLog } from "..";
import { ConfigHandler } from "../config/ConfigHandler";
import { usesCreditsBasedApiKey } from "../config/usesFreeTrialApiKey";
import { FromCoreProtocol, ToCoreProtocol } from "../protocol";
import { IMessenger, Message } from "../protocol/messenger";
import { Telemetry } from "../util/posthog";
import { TTS } from "../util/tts";
import { isOutOfStarterCredits } from "./utils/starterCredits";

export async function* llmStreamChat(
  configHandler: ConfigHandler,
  abortController: AbortController,
  msg: Message<ToCoreProtocol["llm/streamChat"][0]>,
  ide: IDE,
  messenger: IMessenger<ToCoreProtocol, FromCoreProtocol>,
): AsyncGenerator<ChatMessage, PromptLog> {
  const { config } = await configHandler.loadConfig();
  if (!config) {
    throw new Error("Config not loaded");
  }

  // Stop TTS on new StreamChat
  if (config.experimental?.readResponseTTS) {
    void TTS.kill();
  }

  const {
    legacySlashCommandData,
    completionOptions,
    messages,
    messageOptions,
    advancedMode,
  } = msg.data;

  let model = config.selectedModelByRole.chat;

  // --- AUTO MODE ROUTER LOGIC ---
  if (advancedMode?.autoMode) {
    const lastUserMsg = messages[messages.length - 1];
    const content =
      typeof lastUserMsg.content === "string"
        ? lastUserMsg.content.toLowerCase()
        : Array.isArray(lastUserMsg.content)
          ? lastUserMsg.content
              .map((p) => (p.type === "text" ? p.text : ""))
              .join(" ")
              .toLowerCase()
          : "";

    // 1. REASONING / ARCHITECTURE / RESEARCH -> Route to MAX (R1)
    if (
      content.includes("plan") ||
      content.includes("architect") ||
      content.includes("design") ||
      content.includes("research") ||
      content.includes("reason") ||
      content.includes("think")
    ) {
      const reasoningModel = config.modelsByRole.chat.find(
        (m) =>
          m.title?.includes("R1") ||
          m.title?.includes("Max") ||
          m.title?.includes("O1"),
      );
      if (reasoningModel) {
        model = reasoningModel;
        completionOptions.reasoning = true; // Enforce reasoning capability
      }
    }
    // 2. CODING / FIXING / DEBUGGING -> Route to AGENT (DeepSeek Coder)
    else if (
      content.includes("fix") ||
      content.includes("error") ||
      content.includes("debug") ||
      content.includes("code") ||
      content.includes("implement")
    ) {
      const codingModel = config.modelsByRole.chat.find(
        (m) =>
          m.title?.includes("DeepSeek Coder") || m.title?.includes("Agent"),
      );
      if (codingModel) {
        model = codingModel;
        // Coding tasks don't always need extended reasoning, prioritize speed/diffs
      }
    }
  }

  // --- MAX MODE LOGIC ---
  if (advancedMode?.maxMode) {
    // Max Mode forces the most powerful reasoning model available
    const maxModel = config.modelsByRole.chat.find(
      (m) =>
        m.title?.includes("R1") ||
        m.title?.includes("Max") ||
        m.title?.includes("Opus"),
    );
    if (maxModel) {
      model = maxModel;
      completionOptions.reasoning = true; // Enable reasoning if supported
    }
  }

  // --- MULTI-MODEL SWARM LOGIC ---
  if (advancedMode?.useMultipleModels) {
    yield {
      role: "assistant",
      content:
        "🤖 **Swarm Activated**: Querying DeepSeek, Qwen, and Llama in parallel...\n\n",
    };

    // Soft fallback: Use the primary model if a specialist is missing
    const codingModel =
      config.modelsByRole.chat.find(
        (m) => m.title?.includes("DeepSeek") || m.title?.includes("Coder"),
      ) || model;
    const planningModel =
      config.modelsByRole.chat.find(
        (m) => m.title?.includes("Qwen") || m.title?.includes("Plan"),
      ) || model;
    const generalModel =
      config.modelsByRole.chat.find(
        (m) => m.title?.includes("Llama") || m.title?.includes("General"),
      ) || model;

    if (!codingModel || !planningModel || !generalModel) {
      throw new Error("Swarm models could not be initialized");
    }

    // Execute parallel requests with fault tolerance
    const results = await Promise.allSettled([
      codingModel.chat(messages, abortController.signal, {
        ...completionOptions,
        reasoning: false,
      }),
      planningModel.chat(messages, abortController.signal, {
        ...completionOptions,
        reasoning: false,
      }),
      generalModel.chat(messages, abortController.signal, {
        ...completionOptions,
        reasoning: false,
      }),
    ]);

    const getContent = (
      res: PromiseSettledResult<ChatMessage>,
      name: string,
    ) =>
      res.status === "fulfilled"
        ? res.value.content
        : `[${name} failed to respond]`;

    const codingContent = getContent(results[0], "Coding Expert");
    const planningContent = getContent(results[1], "Strategic Planner");
    const generalContent = getContent(results[2], "General Intelligence");

    const synthesisPrompt = `
You are the Swarm Commander. Synthesize the following three perspectives into a single, perfect answer.
Preserve the technical depth of the Coding Expert, the strategic structure of the Planner, and the clarity of the Generalist.

---
🔍 **Perspective 1: Coding Expert (DeepSeek/Code)**
${codingContent}

---
🧠 **Perspective 2: Strategic Planner (Qwen/Plan)**
${planningContent}

---
💡 **Perspective 3: General Intelligence (Llama/General)**
${generalContent}
---

Your Final Synthesis:
`;

    // Replace the last message with the synthesis prompt for the final stream
    const synthesisMessages = [...messages];
    synthesisMessages[synthesisMessages.length - 1] = {
      role: "user",
      content: synthesisPrompt,
    };

    // Stream the synthesis using the strongest available model (Max vs current)
    const synthesisModel =
      config.modelsByRole.chat.find(
        (m) => m.title?.includes("R1") || m.title?.includes("Max"),
      ) || model;

    if (!synthesisModel) throw new Error("No synthesis model found");

    yield {
      role: "assistant",
      content: "⚡ **Synthesizing Perspectives**...\n\n---\n\n",
    };

    const gen = synthesisModel.streamChat(
      synthesisMessages,
      abortController.signal,
      completionOptions,
      messageOptions,
    );

    let next = await gen.next();
    while (!next.done) {
      if (abortController.signal.aborted) {
        break;
      }
      yield next.value;
      next = await gen.next();
    }

    // Ensure we return a PromptLog-compatible object (or the generator return value which is typically PromptLog)
    return next.value as unknown as PromptLog;
  }

  if (!model) {
    throw new Error("No chat model selected");
  }

  // Log to return in case of error
  const errorPromptLog = {
    modelTitle: model?.title ?? model?.model,
    modelProvider: model?.underlyingProviderName ?? "unknown",
    completion: "",
    prompt: "",
    completionOptions: {
      ...msg.data.completionOptions,
      model: model?.model,
    },
  };

  try {
    if (legacySlashCommandData) {
      const { command, contextItems, historyIndex, input, selectedCode } =
        legacySlashCommandData;
      const slashCommand = config.slashCommands?.find(
        (sc) => sc.name === command.name,
      );
      if (!slashCommand) {
        throw new Error(`Unknown slash command ${command.name}`);
      }
      if (!slashCommand.run) {
        console.error(
          `Slash command ${command.name} (${command.source}) has no run function`,
        );
        throw new Error(`Slash command not found`);
      }

      const gen = slashCommand.run({
        input,
        history: messages,
        llm: model,
        contextItems,
        params: command.params,
        ide,
        addContextItem: (item) => {
          void messenger.request("addContextItem", {
            item,
            historyIndex,
          });
        },
        selectedCode,
        config,
        fetch: (url, init) =>
          fetchwithRequestOptions(
            url,
            {
              ...init,
              signal: abortController.signal,
            },
            model.requestOptions,
          ),
        completionOptions,
        abortController,
      });
      let next = await gen.next();
      while (!next.done) {
        if (abortController.signal.aborted) {
          next = await gen.return(errorPromptLog);
          break;
        }
        if (next.value) {
          yield {
            role: "assistant",
            content: next.value,
          };
        }
        next = await gen.next();
      }
      if (!next.done) {
        throw new Error("Will never happen");
      }

      return next.value;
    } else {
      const gen = model.streamChat(
        messages,
        abortController.signal,
        completionOptions,
        messageOptions,
      );
      let next = await gen.next();
      while (!next.done) {
        if (abortController.signal.aborted) {
          next = await gen.return(errorPromptLog);
          break;
        }

        const chunk = next.value;

        yield chunk;
        next = await gen.next();
      }
      if (config.experimental?.readResponseTTS && "completion" in next.value) {
        void TTS.read(next.value?.completion);
      }

      void Telemetry.capture(
        "chat",
        {
          model: model.model,
          provider: model.providerName,
        },
        true,
      );

      void checkForOutOfStarterCredits(configHandler, messenger);

      if (!next.done) {
        throw new Error("Will never happen");
      }

      return next.value;
    }
  } catch (error) {
    // Moved error handling that was here to GUI, keeping try/catch for clean diff
    throw error;
  }
}

async function checkForOutOfStarterCredits(
  configHandler: ConfigHandler,
  messenger: IMessenger<ToCoreProtocol, FromCoreProtocol>,
) {
  try {
    const { config } = await configHandler.getSerializedConfig();
    const creditStatus =
      await configHandler.controlPlaneClient.getCreditStatus();

    if (
      config &&
      creditStatus &&
      isOutOfStarterCredits(usesCreditsBasedApiKey(config), creditStatus)
    ) {
      void messenger.request("freeTrialExceeded", undefined);
    }
  } catch (error) {
    console.error("Error checking free trial status:", error);
  }
}
