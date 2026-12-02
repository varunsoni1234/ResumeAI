import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { defaultResumeData, primaryTemplates } from "@/features/resume-builder/data";
import { ResumeThemePreview } from "@/features/resume-builder/ResumeThemePreview";
import { computePageSlices } from "@/features/resume-builder/useResumeExport";

describe("Professional Resume Templates", () => {
  it("renders all 10 primary templates with complete resume content and zero emojis", () => {
    const sample = {
      ...defaultResumeData,
      targetJobTitle: "Principal Platform Engineer",
    };

    for (const tpl of primaryTemplates) {
      const { container, unmount } = render(
        <ResumeThemePreview data={sample} theme={tpl.id} accent={tpl.accent} />,
      );

      const text = container.textContent || "";
      expect(text).toContain(sample.name);
      expect(text).toContain("Principal Platform Engineer");
      expect(text).toContain(sample.email);
      expect(text).toContain(sample.experience[0].role);
      expect(text).toContain(sample.experience[0].company);
      expect(text).toContain(sample.projects[0].name);
      expect(text).toContain(sample.education[0].school);
      expect(text).toContain(sample.certifications![0].name);
      expect(text).toContain(sample.languages![0].language);

      // Ensure no unprofessional emojis appear in any template
      for (const emoji of ["🎓", "💡", "🚀", "💼", "📜", "🌐"]) {
        expect(text).not.toContain(emoji);
      }

      // Ensure pagination block markers exist for clean PDF page breaks
      const blocks = container.querySelectorAll("[data-resume-block]");
      expect(blocks.length).toBeGreaterThan(3);

      unmount();
    }
  });
});

describe("Multi-page PDF pagination (computePageSlices)", () => {
  it("fits short content cleanly on a single A4 page", () => {
    const slices = computePageSlices(
      900,
      [
        { top: 0, bottom: 120 },
        { top: 140, bottom: 880 },
      ],
      1123,
      40,
      40,
    );

    expect(slices).toHaveLength(1);
    expect(slices[0]).toEqual({ startY: 0, endY: 900, topPaddingPx: 0 });
  });

  it("breaks cleanly before a straddling block instead of slicing text in half", () => {
    // Page 1 usable height = 1123 - 40 = 1083px
    // Block 3 starts at 1010 and ends at 1190 (straddles 1083!)
    const blocks = [
      { top: 0, bottom: 140 },
      { top: 160, bottom: 990 },
      { top: 1010, bottom: 1190 },
      { top: 1210, bottom: 1500 },
    ];

    const slices = computePageSlices(1550, blocks, 1123, 40, 40);

    expect(slices).toHaveLength(2);
    // Breaks cleanly before block 3 (1010 - 6 = 1004)
    expect(slices[0]).toEqual({ startY: 0, endY: 1004, topPaddingPx: 0 });
    // Continuation page starts exactly at 1004 with top safety margin 40 and reaches end 1550
    expect(slices[1]).toEqual({ startY: 1004, endY: 1550, topPaddingPx: 40 });
  });

  it("handles 3+ page resumes continuously without gaps or overlaps", () => {
    const blocks = Array.from({ length: 12 }, (_, idx) => ({
      top: idx * 240,
      bottom: idx * 240 + 210,
    }));
    const totalHeight = 2880;
    const slices = computePageSlices(totalHeight, blocks, 1123, 40, 40);

    expect(slices.length).toBeGreaterThanOrEqual(3);
    expect(slices[0].startY).toBe(0);
    expect(slices[slices.length - 1].endY).toBe(totalHeight);

    for (let i = 1; i < slices.length; i++) {
      expect(slices[i].startY).toBe(slices[i - 1].endY);
      expect(slices[i].topPaddingPx).toBe(40);
    }
  });
});
