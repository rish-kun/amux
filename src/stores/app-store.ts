import { create } from 'zustand';
import { invoke } from '@tauri-apps/api/core';
import type { ThemeMode, PanelMode, NavPage, AppSetting } from '@/lib/types';

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

interface AppState {
  theme: ThemeMode;
  panelMode: PanelMode;
  sidebarCollapsed: boolean;
  currentPage: NavPage;
  setupComplete: boolean;
  isLoading: boolean;
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

interface AppActions {
  setTheme: (theme: ThemeMode) => void;
  togglePanelMode: () => void;
  toggleSidebar: () => void;
  setCurrentPage: (page: NavPage) => void;
  setSetupComplete: (complete: boolean) => void;
  setIsLoading: (loading: boolean) => void;
  initializeApp: () => Promise<void>;
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export type AppStore = AppState & AppActions;

export const useAppStore = create<AppStore>()((set) => ({
  // --- defaults ---
  theme: 'system',
  panelMode: 'two-panel',
  sidebarCollapsed: false,
  currentPage: 'chat',
  setupComplete: false,
  isLoading: true,

  // --- actions ---
  setTheme: (theme) => set({ theme }),

  togglePanelMode: () =>
    set((state) => ({
      panelMode: state.panelMode === 'two-panel' ? 'three-panel' : 'two-panel',
    })),

  toggleSidebar: () =>
    set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),

  setCurrentPage: (page) => set({ currentPage: page }),

  setSetupComplete: (complete) => set({ setupComplete: complete }),

  setIsLoading: (loading) => set({ isLoading: loading }),

  initializeApp: async () => {
    try {
      const result = await invoke<AppSetting | null>('get_setting', {
        key: 'setup_complete',
      });
      set({
        setupComplete: result?.value === 'true',
        isLoading: false,
      });

      try {
        const { isPermissionGranted, requestPermission } = await import('@tauri-apps/plugin-notification');
        const granted = await isPermissionGranted();
        if (!granted) {
          await requestPermission();
        }
      } catch (e) {
        console.warn('Failed to request notification permission:', e);
      }
    } catch (error) {
      console.error('Failed to initialize app:', error);
      set({ setupComplete: false, isLoading: false });
    }
  },
}));
