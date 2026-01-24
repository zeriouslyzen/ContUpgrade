import { Listbox, Transition } from "@headlessui/react";
import { CheckIcon, ChevronUpDownIcon } from "@heroicons/react/24/solid";
import { Fragment, memo } from "react";
import { useAppDispatch, useAppSelector } from "../../redux/hooks";
import { setMode } from "../../redux/slices/sessionSlice";
import { ToolTip } from "../gui/Tooltip";

const modes = [
  { id: "chat", name: "Chat", description: "Standard" },
  { id: "agent", name: "Agent", description: "Auto-Execute" },
  { id: "plan", name: "Plan", description: "Reasoning Only" },
  { id: "ask", name: "Ask", description: "RAG / Docs" },
];

function ModeSelector() {
  const dispatch = useAppDispatch();
  const currentMode = useAppSelector((state) => state.session.mode);

  const selectedMode = modes.find((m) => m.id === currentMode) || modes[0];

  return (
    <Listbox
      value={currentMode}
      onChange={(val: any) => dispatch(setMode(val))}
    >
      <div className="relative">
        <ToolTip place="top" content="Select Mode">
          <Listbox.Button
            className={`text-description hover:text-vsc-foreground flex cursor-pointer items-center gap-1 text-xs font-medium transition-colors duration-200`}
          >
            <span
              className={`h-2 w-2 rounded-full transition-colors ${
                currentMode === "agent"
                  ? "bg-purple-400"
                  : currentMode === "plan"
                    ? "bg-blue-400"
                    : currentMode === "ask"
                      ? "bg-green-400"
                      : "bg-gray-500"
              }`}
            />
            <span>{selectedMode.name}</span>
            <ChevronUpDownIcon className="h-3 w-3 opacity-50" />
          </Listbox.Button>
        </ToolTip>
        <Transition
          as={Fragment}
          leave="transition ease-in duration-100"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <Listbox.Options className="bg-vsc-background border-vsc-input-border absolute bottom-full z-30 mb-1 max-h-60 w-32 overflow-auto rounded-md border shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none sm:text-sm">
            {modes.map((mode) => (
              <Listbox.Option
                key={mode.id}
                className={({ active }) =>
                  `relative cursor-pointer select-none py-2 pl-3 pr-4 ${
                    active ? "bg-vsc-input-background" : ""
                  }`
                }
                value={mode.id}
              >
                {({ selected }) => (
                  <>
                    <span
                      className={`block truncate ${
                        selected
                          ? "text-vsc-foreground font-medium"
                          : "text-description"
                      }`}
                    >
                      {mode.name}
                    </span>
                    {selected ? (
                      <span className="absolute inset-y-0 right-0 flex items-center pr-2 text-amber-400">
                        <CheckIcon className="h-3 w-3" aria-hidden="true" />
                      </span>
                    ) : null}
                  </>
                )}
              </Listbox.Option>
            ))}
          </Listbox.Options>
        </Transition>
      </div>
    </Listbox>
  );
}

export default memo(ModeSelector);
