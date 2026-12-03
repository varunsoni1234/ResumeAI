import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AiResumeGeneratorModal } from "@/features/resume-builder/AiResumeGeneratorModal";
import { blankResumeData, defaultResumeData } from "@/features/resume-builder/data";
import { api } from "@/lib/api";

vi.mock("@/lib/api", () => ({
  api: {
    generateResume: vi.fn(),
    getCandidateProfile: vi.fn().mockResolvedValue(null),
  },
}));

describe("AiResumeGeneratorModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("scrubs sample John Doe data, shows provenance & missing prompts, and applies generated resume", async () => {
    const onApplyGenerated = vi.fn();
    vi.mocked(api.generateResume).mockResolvedValueOnce({
      generated_resume: {
        ...blankResumeData,
        name: "Priya Sharma",
        headline: "Senior Backend Engineer",
        summary: "Tailored Backend Engineer summary aligned with FastAPI and AWS.",
      },
      headline: "Senior Backend Engineer",
      recommended_theme: "software-engineer",
      tailoring_highlights: ["Highlighted FastAPI and AWS achievements."],
      extraction_sources: [],
      field_provenance: { summary: "ai_refined", skills: "user" },
      missing_info_prompts: ["Phone number missing"],
      ats_evaluation: {
        overall_score: 91,
        general_quality_score: 90,
        parsing_compatibility_score: 98,
        job_match_score: 89,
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

    const roleInput = screen.getByPlaceholderText(/Senior Backend Python Engineer/i) as HTMLInputElement;
    expect(roleInput.value).toBe("");
    fireEvent.change(roleInput, { target: { value: "Backend Engineer" } });

    const generateBtn = screen.getByRole("button", { name: /Generate Tailored Resume/i });
    fireEvent.click(generateBtn);

    await waitFor(() => {
      expect(screen.getByText(/ATS Compatibility: 91\/100/i)).toBeInTheDocument();
    });

    // Ensure John Doe sample data was scrubbed before API submission
    expect(api.generateResume).toHaveBeenCalledWith(
      expect.objectContaining({
        target_role: "Backend Engineer",
        resume_type: "job_specific",
        resume_data: expect.objectContaining({ name: "" }),
      })
    );

    expect(screen.getByText(/Tailored Backend Engineer summary/i)).toBeInTheDocument();
    expect(screen.getByText(/summary: ai_refined/i)).toBeInTheDocument();
    expect(screen.getByText(/Phone number missing/i)).toBeInTheDocument();

    const applyBtn = screen.getByRole("button", { name: /Apply Resume & Recommended Template/i });
    fireEvent.click(applyBtn);

    expect(onApplyGenerated).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Priya Sharma",
        summary: "Tailored Backend Engineer summary aligned with FastAPI and AWS.",
      }),
      "software-engineer"
    );
  });
});
