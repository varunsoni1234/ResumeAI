import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import {
  createCleanUserResumeData,
  defaultResumeData,
  demoProfiles,
  isSampleResumeData,
  primaryTemplates,
} from "@/features/resume-builder/data";
import { ResumeThemePreview } from "@/features/resume-builder/ResumeThemePreview";
import { computePageSlices } from "@/features/resume-builder/useResumeExport";

describe("Professional Resume Templates", () => {
  it("renders all 11 primary templates including Classic Academic with complete content and zero emojis", () => {
    expect(primaryTemplates.length).toBeGreaterThanOrEqual(11);
    expect(primaryTemplates.some((t) => t.id === "classic-academic")).toBe(true);
    const sample = {
      ...defaultResumeData,
      headline: "Principal Platform Engineer",
      targetJobTitle: "Staff Infrastructure Architect",
      achievements: [
        {
          title: "Open Source CNCF Award",
          issuer: "Linux Foundation",
          year: "2024",
          desc: "Recognized for Kubernetes scheduling contributions.",
        },
      ],
      customSections: [
        {
          id: "pub-1",
          title: "Publications",
          content: "• High-Throughput Distributed Consensus Systems (2024)",
        },
      ],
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
      expect(text).toContain(sample.achievements[0].title);
      expect(text).toContain("Publications");
      expect(text).toContain(sample.languages![0].language);

      // Ensure no unprofessional emojis appear in any template
      for (const emoji of ["🎓", "💡", "🚀", "💼", "📜", "🌐"]) {
        expect(text).not.toContain(emoji);
      }

      // Ensure pagination block markers exist for clean PDF page breaks
      const blocks = container.querySelectorAll("[data-resume-block]");
      expect(blocks.length).toBeGreaterThan(3);

      // Ensure every template spans full A4 sheet height (842px) so sidebars/borders never cut off early
      const themeRoot = container.firstElementChild?.firstElementChild as HTMLElement | null;
      expect(themeRoot?.style.minHeight).toBe("842px");
      expect(themeRoot?.style.display).toBe("flex");

      unmount();
    }
  });

  it("detects sample John Doe data cleanly while keeping clean candidate data untouched", () => {
    expect(isSampleResumeData(defaultResumeData)).toBe(true);
    expect(isSampleResumeData({ github: "https://github.com/johndoe" })).toBe(true);

    const clean = createCleanUserResumeData("Priya Sharma", "priya@company.org");
    expect(clean.name).toBe("Priya Sharma");
    expect(clean.email).toBe("priya@company.org");
    expect(clean.experience).toEqual([]);
    expect(isSampleResumeData(clean)).toBe(false);
    expect(isSampleResumeData(demoProfiles.classicAcademic.data)).toBe(true);
  });

  it("renders Classic Academic template with all 10 academic sections and hides blank sections", () => {
    const fullAcademic = demoProfiles.classicAcademic.data;
    const { container, unmount } = render(
      <ResumeThemePreview data={fullAcademic} theme="classic-academic" accent="#111827" />,
    );
    const fullText = container.textContent || "";
    expect(fullText).toContain("Professional Summary");
    expect(fullText).toContain("Education");
    expect(fullText).toContain("Experience");
    expect(fullText).toContain("Projects");
    expect(fullText).toContain("Technical Skills");
    expect(fullText).toContain("Achievements");
    expect(fullText).toContain("Certifications");
    expect(fullText).toContain("Publications");
    expect(fullText).toContain("Relevant Coursework");
    expect(fullText).toContain("Leadership & Extracurricular Activities");
    expect(fullText).toContain("Boston, MA");
    expect(fullText).toContain("May 2025 – Aug 2025");
    unmount();

    const sparse = {
      ...createCleanUserResumeData("Maya Lin", "maya@edu.org"),
      summary: "Research assistant focusing on NLP evaluation.",
      skills: "Python, SQL",
    };
    const { container: sparseContainer, unmount: unmountSparse } = render(
      <ResumeThemePreview data={sparse} theme="classic-academic" accent="#111827" />,
    );
    const sparseText = sparseContainer.textContent || "";
    expect(sparseText).toContain("Maya Lin");
    expect(sparseText).toContain("Professional Summary");
    expect(sparseText).toContain("Technical Skills");
    expect(sparseText).not.toContain("Publications");
    expect(sparseText).not.toContain("Relevant Coursework");
    expect(sparseText).not.toContain("Leadership & Extracurricular Activities");
    unmountSparse();
  });

  it("keeps non-collapsing main column spacing in Modern two-column preview with long summaries", () => {
    const longSummaryResume = {
      ...defaultResumeData,
      summary:
        "Versatile Software Engineer with deep architecture experience across distributed microservices, TypeScript, FastAPI, Python, PostgreSQL, cloud infrastructure, CI/CD, and system design challenges.".repeat(2),
    };
    const { container, unmount } = render(
      <ResumeThemePreview data={longSummaryResume} theme="modern" accent="#2563eb" />,
    );
    const mainEl = container.querySelector("main") as HTMLElement | null;
    const asideEl = container.querySelector("aside") as HTMLElement | null;
    expect(mainEl?.style.display).toBe("flex");
    expect(mainEl?.style.flexDirection).toBe("column");
    expect(mainEl?.style.minWidth).toMatch(/^0(px)?$/);
    expect(asideEl?.style.minWidth).toMatch(/^0(px)?$/);
    unmount();
  });
});

describe("Multi-page PDF pagination (computePageSlices)", () => {
  it("fits short content cleanly on a full single A4 page", () => {
    const slices = computePageSlices(
      780,
      [
        { top: 0, bottom: 120 },
        { top: 140, bottom: 760 },
      ],
      842,
      28,
      28,
    );

    expect(slices).toHaveLength(1);
    expect(slices[0]).toEqual({ startY: 0, endY: 842, topPaddingPx: 0 });
  });

  it("breaks cleanly before a straddling block instead of slicing text in half", () => {
    // Page 1 usable height = 842 - 28 = 814px
    // Block 3 starts at 750 and ends at 920 (straddles 814!)
    const blocks = [
      { top: 0, bottom: 120 },
      { top: 140, bottom: 730 },
      { top: 750, bottom: 920 },
      { top: 940, bottom: 1180 },
    ];

    const slices = computePageSlices(1220, blocks, 842, 28, 28);

    expect(slices).toHaveLength(2);
    // Breaks cleanly before block 3 (750 - 4 = 746)
    expect(slices[0]).toEqual({ startY: 0, endY: 746, topPaddingPx: 0 });
    // Continuation page starts exactly at 746 with top safety margin 28 and reaches end 1220
    expect(slices[1]).toEqual({ startY: 746, endY: 1220, topPaddingPx: 28 });
  });

  it("handles 3+ page resumes continuously without gaps or overlaps", () => {
    const blocks = Array.from({ length: 12 }, (_, idx) => ({
      top: idx * 200,
      bottom: idx * 200 + 180,
    }));
    const totalHeight = 2400;
    const slices = computePageSlices(totalHeight, blocks, 842, 28, 28);

    expect(slices.length).toBeGreaterThanOrEqual(3);
    expect(slices[0].startY).toBe(0);
    expect(slices[slices.length - 1].endY).toBe(totalHeight);

    for (let i = 1; i < slices.length; i++) {
      expect(slices[i].startY).toBe(slices[i - 1].endY);
      expect(slices[i].topPaddingPx).toBe(28);
    }
  });
});
