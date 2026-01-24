/**
 * @vitest-environment jsdom
 */
import { BuiltInToolNames } from "core/tools/builtIn";
import { updateConfig } from "../../../redux/slices/configSlice";
import { renderWithProviders } from "../../../util/test/render";
import { Chat } from "../Chat";

import { act, waitFor } from "@testing-library/react";
import { ChatMessage } from "core";
import { setInactive } from "../../../redux/slices/sessionSlice";
import {
  getElementByTestId,
  getElementByText,
  sendInputWithMockedResponse,
} from "../../../util/test/utils";

// --- Benchmark A: "The Creator" (Single Complex File) ---
const SNAKE_FILEPATH = "snake.html";
const SNAKE_CONTENT =
  "<html><body><canvas id='game'></canvas><script>/* Game Logic */</script></body></html>";
const CREATOR_MESSAGES: ChatMessage[] = [
  { role: "assistant", content: "I will create the snake game for you." },
  {
    role: "assistant",
    content: "",
    toolCalls: [
      {
        id: "call_creator_1",
        function: {
          name: BuiltInToolNames.EditExistingFile, // Using EditExistingFile as "Create" for simplicity in this mock context if file doesn't exist, or we can mock fileExists false
          arguments: JSON.stringify({
            filepath: SNAKE_FILEPATH,
            changes: SNAKE_CONTENT,
          }), // Simulating creation via edit/write
        },
      },
    ],
  },
];

// --- Benchmark B: "The Architect" (Parallel Multi-File) ---
const COMP_FILE = "UserProfile.tsx";
const CSS_FILE = "UserProfile.module.css";
const TEST_FILE = "UserProfile.test.tsx";
const ARCHITECT_MESSAGES: ChatMessage[] = [
  { role: "assistant", content: "Scaffolding component files..." },
  {
    role: "assistant",
    content: "",
    toolCalls: [
      {
        id: "call_arch_1",
        function: {
          name: BuiltInToolNames.EditExistingFile,
          arguments: JSON.stringify({
            filepath: COMP_FILE,
            changes: "Component",
          }),
        },
      },
      {
        id: "call_arch_2",
        function: {
          name: BuiltInToolNames.EditExistingFile,
          arguments: JSON.stringify({ filepath: CSS_FILE, changes: "Style" }),
        },
      },
      {
        id: "call_arch_3",
        function: {
          name: BuiltInToolNames.EditExistingFile,
          arguments: JSON.stringify({ filepath: TEST_FILE, changes: "Test" }),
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

test(
  "The Gauntlet: Benchmark A - The Creator (Single File)",
  { timeout: 15000 },
  async () => {
    const { ideMessenger, store, user } = await renderWithProviders(<Chat />);
    ideMessenger.resetMocks();
    store.dispatch(setInactive());

    // Setup Mock Config
    const currentConfig = store.getState().config.config;
    store.dispatch(
      updateConfig({
        ...currentConfig,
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

    // Mock file system responses
    ideMessenger.responses["getWorkspaceDirs"] = ["file:///workspace"];
    ideMessenger.responses["getOpenFiles"] = [] as any;
    ideMessenger.responses["tools/evaluatePolicy"] = {
      policy: "allowedWithoutPermission",
    }; // Auto-apply for speed

    const messengerRequestSpy = vi.spyOn(ideMessenger, "request");

    // Run Interaction
    await sendInputWithMockedResponse(
      ideMessenger,
      "Create Snake Game",
      CREATOR_MESSAGES,
    );

    // Verify Tool Call
    await waitFor(() => {
      expect(messengerRequestSpy).toHaveBeenCalledWith(
        "applyToFile",
        expect.objectContaining({
          filepath: expect.stringContaining(SNAKE_FILEPATH),
          text: SNAKE_CONTENT,
        }),
      );
    });
  },
);

test(
  "The Gauntlet: Benchmark B - The Architect (Parallel Files)",
  { timeout: 15000 },
  async () => {
    const { ideMessenger, store } = await renderWithProviders(<Chat />);
    ideMessenger.resetMocks();
    store.dispatch(setInactive());

    // Setup Mock Config
    const currentConfig = store.getState().config.config;
    store.dispatch(
      updateConfig({
        ...currentConfig,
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

    ideMessenger.responses["getWorkspaceDirs"] = ["file:///workspace"];
    ideMessenger.responses["getOpenFiles"] = [] as any;
    ideMessenger.responses["tools/evaluatePolicy"] = {
      policy: "allowedWithoutPermission",
    };

    const messengerRequestSpy = vi.spyOn(ideMessenger, "request");

    // Run Interaction
    await sendInputWithMockedResponse(
      ideMessenger,
      "Scaffold UserProfile",
      ARCHITECT_MESSAGES,
    );

    // Verify ALL 3 Tool Calls were made (Parallel execution check)
    await waitFor(() => {
      expect(messengerRequestSpy).toHaveBeenCalledWith(
        "applyToFile",
        expect.objectContaining({
          filepath: expect.stringContaining(COMP_FILE),
        }),
      );
      expect(messengerRequestSpy).toHaveBeenCalledWith(
        "applyToFile",
        expect.objectContaining({
          filepath: expect.stringContaining(CSS_FILE),
        }),
      );
      expect(messengerRequestSpy).toHaveBeenCalledWith(
        "applyToFile",
        expect.objectContaining({
          filepath: expect.stringContaining(TEST_FILE),
        }),
      );
    });
  },
);

// --- Benchmark C: "The Surgeon" (Multi-File Refactor) ---
const REF_FILE_1 = "utils.ts";
const REF_FILE_2 = "main.ts";
const SURGEON_MESSAGES: ChatMessage[] = [
  { role: "assistant", content: "Renaming foo to bar..." },
  {
    role: "assistant",
    content: "",
    toolCalls: [
      {
        id: "call_surg_1",
        function: {
          name: BuiltInToolNames.EditExistingFile,
          arguments: JSON.stringify({
            filepath: REF_FILE_1,
            changes: "const bar = 1;",
          }),
        },
      },
      {
        id: "call_surg_2",
        function: {
          name: BuiltInToolNames.EditExistingFile,
          arguments: JSON.stringify({
            filepath: REF_FILE_2,
            changes: "import { bar } from './utils';",
          }),
        },
      },
    ],
  },
];

test(
  "The Gauntlet: Benchmark C - The Surgeon (Refactor)",
  { timeout: 15000 },
  async () => {
    const { ideMessenger, store } = await renderWithProviders(<Chat />);
    ideMessenger.resetMocks();
    store.dispatch(setInactive());

    // Setup Mock Config
    const currentConfig = store.getState().config.config;
    store.dispatch(
      updateConfig({
        ...currentConfig,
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

    ideMessenger.responses["getWorkspaceDirs"] = ["file:///workspace"];
    ideMessenger.responses["getOpenFiles"] = [] as any;
    ideMessenger.responses["tools/evaluatePolicy"] = {
      policy: "allowedWithoutPermission",
    };

    const messengerRequestSpy = vi.spyOn(ideMessenger, "request");

    // Run Interaction
    await sendInputWithMockedResponse(
      ideMessenger,
      "Rename foo to bar",
      SURGEON_MESSAGES,
    );

    // Verify Parallel Edits
    await waitFor(() => {
      expect(messengerRequestSpy).toHaveBeenCalledWith(
        "applyToFile",
        expect.objectContaining({
          filepath: expect.stringContaining(REF_FILE_1),
        }),
      );
      expect(messengerRequestSpy).toHaveBeenCalledWith(
        "applyToFile",
        expect.objectContaining({
          filepath: expect.stringContaining(REF_FILE_2),
        }),
      );
    });
  },
);
