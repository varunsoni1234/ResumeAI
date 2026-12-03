import { describe, expect, it, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useResumeExport } from "@/features/resume-builder/useResumeExport";
import { defaultResumeData } from "@/features/resume-builder/data";
import { api } from "@/lib/api";

vi.mock("@/lib/api", () => ({
  api: {
    exportPdfBlob: vi.fn(),
    exportDocxBlob: vi.fn(),
  },
}));

describe("useResumeExport backend PDF/DOCX hooks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(URL, "createObjectURL", {
      value: vi.fn().mockReturnValue("blob:mock-url"),
      writable: true,
      configurable: true,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      value: vi.fn(),
      writable: true,
      configurable: true,
    });
  });

  it("requests ReportLab vector PDF and editable DOCX blobs cleanly", async () => {
    vi.mocked(api.exportPdfBlob).mockResolvedValueOnce(new Blob(["%PDF-1.4"], { type: "application/pdf" }));
    vi.mocked(api.exportDocxBlob).mockResolvedValueOnce(
      new Blob(["PK"], {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      })
    );

    const { result } = renderHook(() => useResumeExport());

    await act(async () => {
      await result.current.downloadVectorPdf(
        { title: "Test Resume", theme: "classic", data: defaultResumeData },
        "test-vector.pdf"
      );
      await result.current.downloadDocx(
        { title: "Test Resume", theme: "software-engineer", data: defaultResumeData },
        "test.docx"
      );
    });

    expect(api.exportPdfBlob).toHaveBeenCalledTimes(1);
    expect(api.exportDocxBlob).toHaveBeenCalledTimes(1);
  });
});
