/**
 * @vitest-environment jsdom
 */
import { renderWithProviders } from "../../../util/test/render";
import { Chat } from "../Chat";
import { act } from "@testing-library/react";
import { setAntigravityMode } from "../../../redux/slices/uiSlice";
import { updateConfig } from "../../../redux/slices/configSlice";
import { sendInputWithMockedResponse } from "../../../util/test/utils";
import { ChatMessage } from "core";
import { BuiltInToolNames } from "core/tools/builtIn";
import { waitFor } from "@testing-library/react";

const TOOL_CALL_ID = "call_anti_1";

const TOOL_MESSAGES: ChatMessage[] = [
  { role: "assistant", content: "I'll do that." },
  {
    role: "assistant",
    content: "",
    toolCalls: [
      {
        id: TOOL_CALL_ID,
        function: {
          name: BuiltInToolNames.RunTerminalCommand,
          arguments: JSON.stringify({ command: "echo 'Antigravity'" }),
        },
      },
    ],
  },
];

beforeEach(async () => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  await new Promise((resolve) => setTimeout(resolve, 50));
});

test("Antigravity Mode: Verification", { timeout: 15000 }, async () => {
  const { ideMessenger, store } = await renderWithProviders(<Chat />);
  ideMessenger.resetMocks();

  // 1. Initial State: Antigravity OFF
  expect(store.getState().ui.antigravityMode).toBe(false);

  // 2. Mock Config with tools
  const currentConfig = store.getState().config.config;
  store.dispatch(
    updateConfig({
      ...currentConfig,
      tools: [
        {
          function: {
            name: BuiltInToolNames.RunTerminalCommand,
            description: "Run a shell command",
            parameters: {
              type: "object",
              properties: { command: { type: "string" } },
            },
          },
          type: "function",
        },
      ],
      selectedModelByRole: {
        ...currentConfig.selectedModelByRole,
        chat: {
          model: "mock",
          provider: "mock",
          title: "Mock",
          underlyingProviderName: "mock",
        },
      },
    }),
  );

  // 3. Enable Antigravity Mode via Redux
  act(() => {
    store.dispatch(setAntigravityMode(true));
  });
  expect(store.getState().ui.antigravityMode).toBe(true);

  // 4. Mock Policy Rejection (Default behavior)
  ideMessenger.responses["tools/evaluatePolicy"] = {
    policy: "allowedWithPermission",
  };
  ideMessenger.responses["getWorkspaceDirs"] = ["file:///workspace"];
  ideMessenger.responses["runCommand"] = undefined; // Mock success for runCommand

  const messengerRequestSpy = vi.spyOn(ideMessenger, "request");

  // 5. Run Interaction
  await sendInputWithMockedResponse(
    ideMessenger,
    "Run risky command",
    TOOL_MESSAGES,
  );

  // 6. Verify Execution
  // We expect the tool to run despite the "allowedWithPermission" policy because Antigravity overrides it.
  await waitFor(
    () => {
      expect(messengerRequestSpy).toHaveBeenCalledWith(
        "runCommand",
        expect.objectContaining({
          command: "echo 'Antigravity'",
        }),
      );
    },
    { timeout: 10000 },
  );
});
