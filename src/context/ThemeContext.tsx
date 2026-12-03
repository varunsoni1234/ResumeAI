import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useAuth } from "@/context/AuthContext";
import type { AppThemeId } from "@/lib/api";

export interface AppThemeOption {
  id: AppThemeId;
  name: string;
  description: string;
  mode: "light" | "dark";
  swatches: [string, string, string];
}

export const APP_THEMES: AppThemeOption[] = [
  {
    id: "light",
    name: "Daylight Cobalt",
    description: "Crisp slate & cobalt SaaS light",
    mode: "light",
    swatches: ["#f8fafc", "#2563eb", "#0f172a"],
  },
  {
    id: "warm-ivory",
    name: "Warm Alabaster",
    description: "Editorial ivory & terracotta",
    mode: "light",
    swatches: ["#faf7f2", "#c2410c", "#292524"],
  },
  {
    id: "dark",
    name: "Obsidian Slate",
    description: "Deep charcoal & electric blue",
    mode: "dark",
    swatches: ["#0a0f1d", "#3b82f6", "#e2e8f0"],
  },
  {
    id: "midnight-sapphire",
    name: "Midnight Sapphire",
    description: "Oceanic navy & cyan-indigo glow",
    mode: "dark",
    swatches: ["#071226", "#0ea5e9", "#6366f1"],
  },
  {
    id: "emerald-noir",
    name: "Emerald Noir",
    description: "Deep forest glass & jade accent",
    mode: "dark",
    swatches: ["#061612", "#10b981", "#14b8a6"],
  },
  {
    id: "royal-amethyst",
    name: "Royal Amethyst",
    description: "Velvet plum & vibrant violet",
    mode: "dark",
    swatches: ["#130d24", "#8b5cf6", "#ec4899"],
  },
];

const STORAGE_KEY = "resumeai-app-theme";
const VALID_THEME_IDS = new Set<AppThemeId>(APP_THEMES.map((t) => t.id));

function normalizeThemeId(value: string | null | undefined): AppThemeId {
  if (value && VALID_THEME_IDS.has(value as AppThemeId)) {
    return value as AppThemeId;
  }
  return "light";
}

function applyThemeToDom(themeId: AppThemeId) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const option = APP_THEMES.find((t) => t.id === themeId) ?? APP_THEMES[0];

  root.setAttribute("data-app-theme", option.id);
  if (option.mode === "dark") {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }
}

interface ThemeContextValue {
  themeId: AppThemeId;
  currentTheme: AppThemeOption;
  themes: AppThemeOption[];
  savingTheme: boolean;
  setTheme: (nextTheme: AppThemeId) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
  const { user, profile, updateProfile } = useAuth();
  const [themeId, setThemeId] = useState<AppThemeId>(() => {
    if (typeof window === "undefined") return "light";
    const stored =
      localStorage.getItem(STORAGE_KEY) || localStorage.getItem("theme");
    return normalizeThemeId(stored);
  });
  const [savingTheme, setSavingTheme] = useState(false);

  // Apply DOM attributes whenever themeId changes
  useEffect(() => {
    applyThemeToDom(themeId);
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY, themeId);
    }
  }, [themeId]);

  // Sync theme from user's database account across sessions/devices
  useEffect(() => {
    if (profile?.app_theme) {
      const serverTheme = normalizeThemeId(profile.app_theme);
      setThemeId(serverTheme);
    }
  }, [profile?.app_theme]);

  const setTheme = useCallback(
    async (nextTheme: AppThemeId) => {
      const valid = normalizeThemeId(nextTheme);
      setThemeId(valid);
      if (typeof window !== "undefined") {
        localStorage.setItem(STORAGE_KEY, valid);
      }

      if (user && profile?.is_active !== false) {
        setSavingTheme(true);
        await updateProfile({ app_theme: valid });
        setSavingTheme(false);
      }
    },
    [user, profile?.is_active, updateProfile],
  );

  const currentTheme = APP_THEMES.find((t) => t.id === themeId) ?? APP_THEMES[0];

  return (
    <ThemeContext.Provider
      value={{
        themeId,
        currentTheme,
        themes: APP_THEMES,
        savingTheme,
        setTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useAppTheme = () => {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useAppTheme must be used within a ThemeProvider");
  }
  return ctx;
};
