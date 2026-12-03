import { beforeEach, describe, expect, it, vi } from "vitest";
import { enhanceBulletWithAI, generateSummaryOptions } from "@/features/resume-builder/aiHelpers";
import { api } from "@/lib/api";

vi.mock("@/lib/api", () => ({
  api: {
    enhanceBullet: vi.fn(),
    generateSummary: vi.fn(),
  },
}));

describe("Stage 1 AI helpers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses FastAPI Gemini response when enhanceBullet succeeds", async () => {
    vi.mocked(api.enhanceBullet).mockResolvedValueOnce({
      enhanced_text: "• Engineered low-latency FastAPI endpoints for high-volume traffic.",
      improvements_made: ["Stronger action verb"],
      source: "gemini",
      model_used: "gemini-3.5-flash-lite",
      warnings: [],
    });

    const result = await enhanceBulletWithAI("worked on fast api endpoints", "Backend Engineer", {
      targetRole: "Senior Backend Engineer",
    });

    expect(result.source).toBe("gemini");
    expect(result.modelUsed).toBe("gemini-3.5-flash-lite");
    expect(result.enhancedText).toContain("Engineered low-latency FastAPI endpoints");
  });

  it("falls back cleanly when backend bullet request fails", async () => {
    vi.mocked(api.enhanceBullet).mockRejectedValueOnce(new Error("Network error"));

    const result = await enhanceBulletWithAI("worked on payment flow\nfixed cache bug");

    expect(result.source).toBe("fallback");
    expect(result.enhancedText).toContain("• Engineered payment flow.");
    expect(result.enhancedText).toContain("• Diagnosed and resolved cache bug.");
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it("returns Gemini summaries and falls back cleanly on error", async () => {
    vi.mocked(api.generateSummary).mockResolvedValueOnce({
      options: ["Option A summary", "Option B summary", "Option C summary"],
      source: "gemini",
      model_used: "gemini-3.5-flash-lite",
      warnings: [],
    });

    const okResult = await generateSummaryOptions("Data Scientist", "Python, scikit-learn", 4);
    expect(okResult.source).toBe("gemini");
    expect(okResult.options).toHaveLength(3);

    vi.mocked(api.generateSummary).mockRejectedValueOnce(new Error("Offline"));
    const fallbackResult = await generateSummaryOptions("Data Scientist", "Python, scikit-learn", 4);
    expect(fallbackResult.source).toBe("fallback");
    expect(fallbackResult.options).toHaveLength(3);
    expect(fallbackResult.options[0]).toContain("Data Scientist");
  });
});
