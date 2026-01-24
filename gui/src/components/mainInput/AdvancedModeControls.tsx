import { Switch } from "@headlessui/react";
import {
  SparklesIcon,
  CpuChipIcon,
  UserGroupIcon,
} from "@heroicons/react/24/outline";
import { useState } from "react";
import { useAppDispatch, useAppSelector } from "../../redux/hooks";
import { ToolTip } from "../gui/Tooltip";
import {
  setAutoMode,
  setMaxMode,
  setUseMultipleModels,
} from "../../redux/slices/sessionSlice";
import { setAntigravityMode } from "../../redux/slices/uiSlice";
import { RocketLaunchIcon } from "@heroicons/react/24/outline";

/**
 * Advanced Mode Controls
 * Implements the Cursor-style toggle menu for advanced AI capabilities
 */
export function AdvancedModeControls() {
  const dispatch = useAppDispatch();
  const autoMode = useAppSelector((state) => state.session.autoMode);
  const maxMode = useAppSelector((state) => state.session.maxMode);
  const useMultipleModels = useAppSelector(
    (state) => state.session.useMultipleModels,
  );
  const antigravityMode = useAppSelector((state) => state.ui.antigravityMode);

  return (
    <div className="border-vsc-input-border bg-vsc-background flex flex-col gap-2 border-b p-2">
      {/* Auto Mode Toggle */}
      <div className="group flex items-center justify-between">
        <div className="flex items-center gap-2">
          <SparklesIcon className="h-4 w-4 text-[var(--vscode-charts-purple)]" />
          <div className="flex flex-col">
            <span className="text-vsc-foreground text-xs font-medium">
              Auto Mode
            </span>
            <span className="text-description-muted text-[10px]">
              Smart routing
            </span>
          </div>
        </div>
        <Switch
          checked={autoMode}
          onChange={(val) => {
            dispatch(setAutoMode(val));
          }}
          className={`${
            autoMode
              ? "bg-[var(--vscode-button-background)]"
              : "bg-[var(--vscode-widget-border)]"
          } relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none`}
        >
          <span
            className={`${
              autoMode ? "translate-x-4" : "translate-x-1"
            } inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform`}
          />
        </Switch>
      </div>

      {/* Max Mode Toggle */}
      <div className="group flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CpuChipIcon className="h-4 w-4 text-[var(--vscode-charts-orange)]" />
          <div className="flex flex-col">
            <span className="text-vsc-foreground text-xs font-medium">
              MAX Mode
            </span>
            <span className="text-description-muted text-[10px]">
              Extended context
            </span>
          </div>
        </div>
        <Switch
          checked={maxMode}
          onChange={(val) => {
            dispatch(setMaxMode(val));
          }}
          className={`${
            maxMode
              ? "bg-[var(--vscode-button-background)]"
              : "bg-[var(--vscode-widget-border)]"
          } relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none`}
        >
          <span
            className={`${
              maxMode ? "translate-x-4" : "translate-x-1"
            } inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform`}
          />
        </Switch>
      </div>

      {/* Multiple Models Toggle */}
      <div className="group flex items-center justify-between">
        <div className="flex items-center gap-2">
          <UserGroupIcon className="h-4 w-4 text-[var(--vscode-charts-blue)]" />
          <div className="flex flex-col">
            <span className="text-vsc-foreground text-xs font-medium">
              Multi-Model
            </span>
            <span className="text-description-muted text-[10px]">
              Agent swarm
            </span>
          </div>
        </div>
        <Switch
          checked={useMultipleModels}
          onChange={(val) => {
            dispatch(setUseMultipleModels(val));
          }}
          className={`${
            useMultipleModels
              ? "bg-[var(--vscode-button-background)]"
              : "bg-[var(--vscode-widget-border)]"
          } relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none`}
        >
          <span
            className={`${
              useMultipleModels ? "translate-x-4" : "translate-x-1"
            } inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform`}
          />
        </Switch>
      </div>

      {/* Antigravity Mode Toggle */}
      <div className="group flex items-center justify-between">
        <div className="flex items-center gap-2">
          <RocketLaunchIcon className="h-4 w-4 text-[var(--vscode-charts-red)]" />
          <div className="flex flex-col">
            <span className="text-vsc-foreground text-xs font-medium">
              Antigravity
            </span>
            <span className="text-description-muted text-[10px]">
              Full autonomy
            </span>
          </div>
        </div>
        <Switch
          checked={antigravityMode}
          onChange={(val) => {
            dispatch(setAntigravityMode(val));
          }}
          className={`${
            antigravityMode
              ? "bg-[var(--vscode-button-background)]"
              : "bg-[var(--vscode-widget-border)]"
          } relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none`}
        >
          <span
            className={`${
              antigravityMode ? "translate-x-4" : "translate-x-1"
            } inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform`}
          />
        </Switch>
      </div>

      {/* Model Selector (Only visible if Multiple Models checked) */}
      {useMultipleModels && (
        <div className="animate-in fade-in slide-in-from-top-1 mt-2 pl-6">
          <p className="text-description mb-1 text-[10px]">
            Select Active Models:
          </p>
          <div className="flex flex-col gap-1">
            <label className="hover:bg-vsc-input-background flex cursor-pointer items-center gap-2 rounded p-1 text-xs">
              <input
                type="checkbox"
                className="rounded border-gray-600 bg-transparent"
                defaultChecked
              />
              <span>DeepSeek Coder 6.7B (Coding)</span>
            </label>
            <label className="hover:bg-vsc-input-background flex cursor-pointer items-center gap-2 rounded p-1 text-xs">
              <input
                type="checkbox"
                className="rounded border-gray-600 bg-transparent"
                defaultChecked
              />
              <span>Qwen 7B (Planning)</span>
            </label>
            <label className="hover:bg-vsc-input-background flex cursor-pointer items-center gap-2 rounded p-1 text-xs">
              <input
                type="checkbox"
                className="rounded border-gray-600 bg-transparent"
              />
              <span>Llama 3.1 8B (General)</span>
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
