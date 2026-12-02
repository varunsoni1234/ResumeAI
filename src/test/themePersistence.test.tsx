import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act, waitFor } from "@testing-library/react";
import { ThemeProvider, useAppTheme, APP_THEMES } from "@/context/ThemeContext";

const mockUseAuth = vi.fn();

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

const ThemeHarness = () => {
  const { themeId, setTheme, themes } = useAppTheme();
  return (
    <div>
      <span data-testid="active-theme">{themeId}</span>
      <span data-testid="theme-count">{themes.length}</span>
      <button onClick={() => void setTheme("emerald-noir")}>Pick Emerald</button>
      <button onClick={() => void setTheme("warm-ivory")}>Pick Ivory</button>
    </div>
  );
};

describe("ThemeContext & account persistence", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute("data-app-theme");
    document.documentElement.classList.remove("dark");
    mockUseAuth.mockReset();
  });

  it("includes Light, Dark, and 4 additional rich color themes", () => {
    expect(APP_THEMES.length).toBeGreaterThanOrEqual(5);
    const ids = APP_THEMES.map((t) => t.id);
    expect(ids).toContain("light");
    expect(ids).toContain("dark");
    expect(ids).toContain("midnight-sapphire");
    expect(ids).toContain("emerald-noir");
    expect(ids).toContain("royal-amethyst");
    expect(ids).toContain("warm-ivory");
  });

  it("applies DOM theme attributes and persists selection to user profile", async () => {
    const updateProfile = vi.fn().mockResolvedValue({ error: null });
    mockUseAuth.mockReturnValue({
      user: { uid: "u1" },
      profile: { app_theme: "light" },
      updateProfile,
    });

    render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>,
    );

    expect(screen.getByTestId("active-theme").textContent).toBe("light");

    await act(async () => {
      screen.getByText("Pick Emerald").click();
    });

    expect(screen.getByTestId("active-theme").textContent).toBe("emerald-noir");
    expect(document.documentElement.getAttribute("data-app-theme")).toBe("emerald-noir");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(localStorage.getItem("resumeai-app-theme")).toBe("emerald-noir");
    expect(updateProfile).toHaveBeenCalledWith({ app_theme: "emerald-noir" });

    await act(async () => {
      screen.getByText("Pick Ivory").click();
    });

    expect(document.documentElement.getAttribute("data-app-theme")).toBe("warm-ivory");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("hydrates theme from user account profile across sessions/devices", async () => {
    mockUseAuth.mockReturnValue({
      user: { uid: "u2" },
      profile: { app_theme: "royal-amethyst" },
      updateProfile: vi.fn(),
    });

    render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("active-theme").textContent).toBe("royal-amethyst");
    });
    expect(document.documentElement.getAttribute("data-app-theme")).toBe("royal-amethyst");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });
});
