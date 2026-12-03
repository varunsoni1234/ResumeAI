import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AiResumeGeneratorModal } from "@/features/resume-builder/AiResumeGeneratorModal";
import { defaultResumeData } from "@/features/resume-builder/data";
import { api } from "@/lib/api";

vi.mock("@/lib/api", () => ({
  api: {
    generateResume: vi.fn(),
  },
}));

describe("AiResumeGeneratorModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("generates a tailored resume preview and applies it with recommended template", async () => {
    const onApplyGenerated = vi.fn();
    vi.mocked(api.generateResume).mockResolvedValueOnce({
      generated_resume: {
        ...defaultResumeData,
        summary: "Tailored Backend Engineer summary aligned with FastAPI and AWS.",
      },
      recommended_theme: "software-engineer",
      tailoring_highlights: ["Highlighted FastAPI and AWS achievements."],
      extraction_sources: [],
      ats_evaluation: {
        overall_score: 91,
        readiness_band: "Excellent",
        mode: "jd_matched",
        target_role_used: "Backend Engineer",
        tfidf_cosine_similarity: 0.48,
        categories: [],
        matched_keywords: ["Python", "FastAPI"],
        missing_keywords: [],
        stuffed_keywords: [],
        warnings: [],
        recommendations: [],
        stats: {},
        weights_used: {},
        methodology_note: "TF-IDF",
      },
      source: "gemini",
      model_used: "gemini-3.5-flash-lite",
      warnings: [],
    });

    render(
      <AiResumeGeneratorModal
        open={true}
        onOpenChange={vi.fn()}
        currentData={defaultResumeData}
        onApplyGenerated={onApplyGenerated}
      />
    );

    const generateBtn = screen.getByRole("button", { name: /Generate Tailored Resume/i });
    fireEvent.click(generateBtn);

    await waitFor(() => {
      expect(screen.getByText(/Projected ATS Score: 91\/100/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/Tailored Backend Engineer summary/i)).toBeInTheDocument();

    const applyBtn = screen.getByRole("button", { name: /Apply Resume & Recommended Template/i });
    fireEvent.click(applyBtn);

    expect(onApplyGenerated).toHaveBeenCalledWith(
      expect.objectContaining({
        summary: "Tailored Backend Engineer summary aligned with FastAPI and AWS.",
      }),
      "software-engineer"
    );
  });
});
