import { ModelRole } from "@continuedev/config-yaml";
import { createAsyncThunk } from "@reduxjs/toolkit";
import { ProfileDescription } from "core/config/ProfileLifecycleManager";
import { updateConfig } from "../slices/configSlice";
import { ThunkApiType } from "../store";

export const updateSelectedModelByRole = createAsyncThunk<
  void,
  {
    role: ModelRole;
    modelTitle: string;
    selectedProfile: ProfileDescription | null;
  },
  ThunkApiType
>(
  "config/updateSelectedModel",
  async (
    { role, modelTitle, selectedProfile },
    { dispatch, extra, getState },
  ) => {
    if (!selectedProfile) {
      return;
    }

    const state = getState();

    const {
      config: { config },
    } = state;

    const model = state.config.config.modelsByRole[role]?.find(
      (m) => m.title === modelTitle,
    );

    if (!model) {
      console.error(
        `Model with title "${modelTitle}" not found for role "${role}"`,
      );
      return;
    }

    dispatch(
      updateConfig({
        ...config,
        selectedModelByRole: {
          ...config.selectedModelByRole,
          [role]: model,
        },
      }),
    );

    // Sync Mode to Model Title (Auto-Mode Switching)
    // If user selects "AGENT", "PLAN", "ASK", switch mode automatically
    if (role === "chat") {
      const title = model.title.toUpperCase();
      const { setMode } = await import("../slices/sessionSlice");

      if (title.includes("AGENT")) {
        dispatch(setMode("agent"));
      } else if (title.includes("PLAN")) {
        dispatch(setMode("plan"));
      } else if (title.includes("ASK") || title.includes("DOCS")) {
        dispatch(setMode("ask"));
      } else {
        // Default models fallback to 'chat' unless they explicitly want a mode
        dispatch(setMode("chat"));
      }
    }

    extra.ideMessenger.post("config/updateSelectedModel", {
      role,
      profileId: selectedProfile.id,
      title: modelTitle,
    });
  },
);
