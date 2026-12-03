"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: "default" | "success" | "error";
}

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface AppState {
  activeWorkspaceId: string | null;
  theme: "light" | "dark";
  toasts: ToastMessage[];
  deferredInstallPrompt: BeforeInstallPromptEvent | null;
  isPwaInstalled: boolean;
  setActiveWorkspaceId: (id: string | null) => void;
  toggleTheme: () => void;
  setTheme: (theme: "light" | "dark") => void;
  setDeferredInstallPrompt: (event: BeforeInstallPromptEvent | null) => void;
  setIsPwaInstalled: (installed: boolean) => void;
  pushToast: (toast: Omit<ToastMessage, "id">) => void;
  dismissToast: (id: string) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      activeWorkspaceId: null,
      theme: "dark",
      toasts: [],
      deferredInstallPrompt: null,
      isPwaInstalled: false,
      setActiveWorkspaceId: (id) => set({ activeWorkspaceId: id }),
      toggleTheme: () =>
        set((s) => ({ theme: s.theme === "dark" ? "light" : "dark" })),
      setTheme: (theme) => set({ theme }),
      setDeferredInstallPrompt: (deferredInstallPrompt) =>
        set({ deferredInstallPrompt }),
      setIsPwaInstalled: (isPwaInstalled) => set({ isPwaInstalled }),
      pushToast: (toast) => {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        set((s) => ({ toasts: [...s.toasts.slice(-3), { ...toast, id }] }));
        setTimeout(() => {
          set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
        }, 4000);
      },
      dismissToast: (id) =>
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
    }),
    {
      name: "spendwise-ui-prefs",
      partialize: (state) => ({
        activeWorkspaceId: state.activeWorkspaceId,
        theme: state.theme,
      }),
    }
  )
);
