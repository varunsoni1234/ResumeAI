import html2canvas from "html2canvas";
import { toCanvas } from "html-to-image";
import { jsPDF } from "jspdf";
import { toast } from "sonner";
import { api, type ResumeExportPayload } from "@/lib/api";
import { isSampleResumeData } from "./data";
import type { ResumeData, ResumeTheme } from "./types";

// 72 DPI A4 dimensions matching the 595x842 live preview 1:1
const A4_WIDTH_PX = 595;
const A4_HEIGHT_PX = 842;
const PAGE_TOP_MARGIN_PX = 28; // ~10mm continuation page top breathing room
const PAGE_BOTTOM_MARGIN_PX = 28; // ~10mm bottom safety margin on multi-page splits

export interface FullResumeState {
  data: ResumeData;
  theme?: ResumeTheme;
  customAccent?: string;
  customTextColor?: string;
  customBorderColor?: string;
  customFontSize?: number;
  customFontFamily?: string;
}

export interface ResumeBlockRect {
  top: number;
  bottom: number;
}

export interface PageSlice {
  startY: number;
  endY: number;
  topPaddingPx: number;
}

/**
 * Compute clean, non-overlapping A4 page slices using atomic `[data-resume-block]` rects
 * so headings, job entries, and paragraphs are never sliced mid-line across PDF pages.
 */
export function computePageSlices(
  totalHeightPx: number,
  blocks: ResumeBlockRect[],
  pageHeightPx: number = A4_HEIGHT_PX,
  topMarginPx: number = PAGE_TOP_MARGIN_PX,
  bottomMarginPx: number = PAGE_BOTTOM_MARGIN_PX,
): PageSlice[] {
  if (totalHeightPx <= 0) {
    return [{ startY: 0, endY: pageHeightPx, topPaddingPx: 0 }];
  }

  // Fits cleanly on a single A4 page with no bottom truncation
  if (totalHeightPx <= pageHeightPx) {
    return [{ startY: 0, endY: pageHeightPx, topPaddingPx: 0 }];
  }

  const sorted = [...blocks]
    .filter((b) => b.bottom > b.top)
    .sort((a, b) => a.top - b.top);

  const slices: PageSlice[] = [];
  let cursor = 0;
  let pageIndex = 0;

  while (cursor < totalHeightPx - 1) {
    const topPad = pageIndex === 0 ? 0 : topMarginPx;
    const usableHeight = Math.max(180, pageHeightPx - topPad - bottomMarginPx);
    const maxEnd = cursor + usableHeight;

    if (totalHeightPx <= maxEnd) {
      slices.push({
        startY: cursor,
        endY: totalHeightPx,
        topPaddingPx: topPad,
      });
      break;
    }

    const straddling = sorted.find(
      (b) => b.top > cursor + 36 && b.top < maxEnd && b.bottom > maxEnd,
    );

    let breakY = maxEnd;
    if (straddling) {
      const candidate = Math.floor(straddling.top) - 4;
      if (candidate > cursor + 80) {
        breakY = candidate;
      }
    }

    slices.push({
      startY: cursor,
      endY: breakY,
      topPaddingPx: topPad,
    });

    cursor = breakY;
    pageIndex += 1;

    if (pageIndex > 20) break;
  }

  return slices;
}

export const useResumeExport = () => {
  const renderCloneForExport = async (widthPx = A4_WIDTH_PX) => {
    const el = document.getElementById("resume-preview");
    if (!el) {
      toast.error("Resume preview not found.");
      return null;
    }

    if (typeof document !== "undefined" && "fonts" in document) {
      try {
        await (document as Document & { fonts: FontFaceSet }).fonts.ready;
      } catch {
        // Ignore font readiness failures
      }
    }

    const host = document.createElement("div");
    host.style.position = "fixed";
    host.style.left = "-12000px";
    host.style.top = "0";
    host.style.width = `${widthPx}px`;
    host.style.background = "#ffffff";
    host.style.pointerEvents = "none";
    host.style.zIndex = "-1";

    const clone = el.cloneNode(true) as HTMLElement;
    clone.removeAttribute("id");
    clone.style.position = "relative";
    clone.style.left = "0";
    clone.style.top = "0";
    clone.style.width = `${widthPx}px`;
    clone.style.maxWidth = `${widthPx}px`;
    clone.style.minWidth = `${widthPx}px`;
    clone.style.minHeight = `${A4_HEIGHT_PX}px`;
    clone.style.transform = "none";
    clone.style.background = "#ffffff";
    clone.style.boxShadow = "none";
    clone.style.borderRadius = "0";
    clone.style.margin = "0";
    clone.style.wordSpacing = "normal";
    clone.style.fontVariantLigatures = "none";
    clone.style.fontKerning = "normal";

    // Prevent Tailwind's global h1-h6 font-display rule from overriding resume template fonts
    clone.querySelectorAll("h1, h2, h3, h4, h5, h6").forEach((heading) => {
      const hEl = heading as HTMLElement;
      if (!hEl.style.fontFamily) {
        hEl.style.fontFamily = "inherit";
      }
    });

    clone
      .querySelectorAll(".no-export, .page-break-overlay, .page-break-guide")
      .forEach((guide) => guide.remove());

    host.appendChild(clone);
    document.body.appendChild(host);

    try {
      let naturalHeight = Math.ceil(clone.scrollHeight);

      // Avoid spilling 1-3 orphan lines onto an almost-empty Page 2
      if (naturalHeight > A4_HEIGHT_PX && naturalHeight <= A4_HEIGHT_PX + 48) {
        const innerThemeEl = clone.firstElementChild?.firstElementChild as HTMLElement | null;
        if (innerThemeEl) {
          innerThemeEl.style.lineHeight = "1.38";
          naturalHeight = Math.ceil(clone.scrollHeight);
        }
      }

      const targetPages = Math.max(1, Math.ceil(naturalHeight / A4_HEIGHT_PX));
      const fullA4Height = targetPages * A4_HEIGHT_PX;

      // Extend inner root flex container to exact full page height so sidebars/borders never cut off early
      const innerRoot = clone.firstElementChild as HTMLElement | null;
      if (innerRoot && innerRoot.firstElementChild instanceof HTMLElement) {
        innerRoot.firstElementChild.style.minHeight = `${fullA4Height}px`;
      }

      const cloneRect = clone.getBoundingClientRect();
      const blocks: ResumeBlockRect[] = Array.from(
        clone.querySelectorAll("[data-resume-block]"),
      ).map((node) => {
        const r = node.getBoundingClientRect();
        return {
          top: Math.max(0, r.top - cloneRect.top),
          bottom: Math.max(0, r.bottom - cloneRect.top),
        };
      });

      const totalHeightPx = Math.max(A4_HEIGHT_PX, Math.ceil(clone.scrollHeight));
      const requestedScale = 3; // Crisp 216 DPI native browser compositor rendering

      let canvas: HTMLCanvasElement;
      try {
        canvas = await toCanvas(clone, {
          width: widthPx,
          height: totalHeightPx,
          pixelRatio: requestedScale,
          backgroundColor: "#ffffff",
          cacheBust: false,
          skipAutoScale: true,
        });
      } catch {
        try {
          canvas = await toCanvas(clone, {
            width: widthPx,
            height: totalHeightPx,
            pixelRatio: requestedScale,
            backgroundColor: "#ffffff",
            skipFonts: true,
            skipAutoScale: true,
          });
        } catch {
          canvas = await html2canvas(clone, {
            scale: requestedScale,
            useCORS: true,
            backgroundColor: "#ffffff",
            logging: false,
            width: widthPx,
            height: totalHeightPx,
            windowWidth: widthPx,
            windowHeight: totalHeightPx,
          });
        }
      }

      const scaleFactor = canvas.width > 0 ? canvas.width / widthPx : requestedScale;
      return { canvas, blocks, naturalHeight, totalHeightPx, scaleFactor };
    } finally {
      if (host.parentNode) {
        host.parentNode.removeChild(host);
      }
    }
  };

  const downloadPDF = async (filename = "resume.pdf") => {
    toast.info("Generating high-resolution A4 PDF...");
    const rendered = await renderCloneForExport(A4_WIDTH_PX);
    if (!rendered) return;

    const { canvas, blocks, naturalHeight, scaleFactor } = rendered;
    const slices = computePageSlices(naturalHeight, blocks);

    const pdf = new jsPDF("p", "mm", "a4");
    const pdfWidthMm = pdf.internal.pageSize.getWidth();
    const pdfHeightMm = pdf.internal.pageSize.getHeight();
    const pageCanvasHeightPx = Math.round(A4_HEIGHT_PX * scaleFactor);

    slices.forEach((slice, index) => {
      if (index > 0) pdf.addPage();

      const srcY = Math.max(0, Math.round(slice.startY * scaleFactor));
      const destY = Math.round(slice.topPaddingPx * scaleFactor);
      const isLast = index === slices.length - 1;
      const srcEnd = isLast
        ? Math.min(canvas.height, srcY + (pageCanvasHeightPx - destY))
        : Math.min(canvas.height, Math.round(slice.endY * scaleFactor));
      const srcHeight = Math.max(1, srcEnd - srcY);

      const pageCanvas = document.createElement("canvas");
      pageCanvas.width = canvas.width;
      pageCanvas.height = pageCanvasHeightPx;

      const ctx = pageCanvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
        const drawHeight = Math.min(srcHeight, pageCanvas.height - destY);
        ctx.drawImage(
          canvas,
          0,
          srcY,
          canvas.width,
          drawHeight,
          0,
          destY,
          canvas.width,
          drawHeight,
        );
      }

      const pageImgData = pageCanvas.toDataURL("image/png");
      pdf.addImage(pageImgData, "PNG", 0, 0, pdfWidthMm, pdfHeightMm, undefined, "FAST");
    });

    pdf.save(filename);
    toast.success(`PDF downloaded (${slices.length} ${slices.length === 1 ? "page" : "pages"})!`);
  };

  const downloadPNG = async (filename = "resume.png") => {
    const rendered = await renderCloneForExport(A4_WIDTH_PX);
    if (!rendered) return;
    const link = document.createElement("a");
    link.download = filename;
    link.href = rendered.canvas.toDataURL("image/png");
    link.click();
    toast.success("PNG downloaded!");
  };

  const downloadJPEG = async (filename = "resume.jpg") => {
    const rendered = await renderCloneForExport(A4_WIDTH_PX);
    if (!rendered) return;
    const { canvas } = rendered;
    const jpegCanvas = document.createElement("canvas");
    jpegCanvas.width = canvas.width;
    jpegCanvas.height = canvas.height;
    const ctx = jpegCanvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, jpegCanvas.width, jpegCanvas.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(canvas, 0, 0);
    }
    const link = document.createElement("a");
    link.download = filename;
    link.href = (ctx ? jpegCanvas : canvas).toDataURL("image/jpeg", 0.98);
    link.click();
    toast.success("JPEG downloaded!");
  };

  const printResume = () => {
    window.print();
  };

  const exportJSON = (state: FullResumeState, filename = "resume-backup.json") => {
    try {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
      toast.success("JSON backup file exported!");
    } catch {
      toast.error("Failed to export JSON file.");
    }
  };

  const copyPlainText = (data: ResumeData) => {
    try {
      const parts: string[] = [];

      parts.push(data.name.toUpperCase());
      const titleLine = data.headline || data.targetJobTitle;
      if (titleLine) parts.push(titleLine);
      const contactInfo = [data.email, data.phone, data.location].filter(Boolean).join(" | ");
      if (contactInfo) parts.push(contactInfo);
      const links = [data.linkedin, data.github, data.portfolio, data.website].filter(Boolean).join(" | ");
      if (links) parts.push(links);

      if (data.summary) parts.push(`\nPROFESSIONAL SUMMARY\n${data.summary}`);
      if (data.skills) parts.push(`\nSKILLS\n${data.skills}`);

      if (data.experience.length > 0) {
        parts.push("\nWORK EXPERIENCE");
        data.experience.forEach((exp) => {
          parts.push(`${exp.role} — ${exp.company} (${exp.period})\n${exp.desc}`);
        });
      }

      if (data.education.length > 0) {
        parts.push("\nEDUCATION");
        data.education.forEach((edu) => {
          parts.push(`${edu.degree} — ${edu.school} (${edu.year})`);
        });
      }

      if (data.projects.length > 0) {
        parts.push("\nPROJECTS");
        data.projects.forEach((proj) => {
          parts.push(`${proj.name} [${proj.tech}]\n${proj.desc}`);
        });
      }

      if (data.certifications && data.certifications.length > 0) {
        parts.push("\nCERTIFICATIONS");
        data.certifications.forEach((c) => {
          parts.push(`${c.name} — ${c.issuer} (${c.year})`);
        });
      }

      if (data.achievements && data.achievements.length > 0) {
        parts.push("\nACHIEVEMENTS & AWARDS");
        data.achievements.forEach((a) => {
          parts.push(
            `${a.title}${a.issuer ? ` — ${a.issuer}` : ""}${a.year ? ` (${a.year})` : ""}${a.desc ? `\n${a.desc}` : ""}`,
          );
        });
      }

      if (data.languages && data.languages.length > 0) {
        parts.push("\nLANGUAGES");
        parts.push(data.languages.map((l) => `${l.language} (${l.proficiency})`).join(" • "));
      }

      if (data.publications?.trim()) parts.push(`\nPUBLICATIONS\n${data.publications.trim()}`);
      if (data.relevantCoursework?.trim()) parts.push(`\nRELEVANT COURSEWORK\n${data.relevantCoursework.trim()}`);
      if (data.leadership?.trim()) parts.push(`\nLEADERSHIP & EXTRACURRICULAR ACTIVITIES\n${data.leadership.trim()}`);

      if (data.customSections && data.customSections.length > 0) {
        data.customSections.forEach((cs) => {
          if (!cs.title?.trim() && !cs.content?.trim()) return;
          parts.push(`\n${(cs.title || "Additional Section").toUpperCase()}`);
          if (cs.content?.trim()) parts.push(cs.content.trim());
        });
      }

      const text = parts.join("\n");
      navigator.clipboard.writeText(text);
      toast.success("Plain text copied to clipboard!");
    } catch {
      toast.error("Failed to copy plain text.");
    }
  };

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const downloadVectorPdf = async (payload: ResumeExportPayload, filename = "resume-ats.pdf") => {
    if (isSampleResumeData(payload.data as Partial<ResumeData>)) {
      toast.warning("Sample placeholder profile detected. Replace sample details with your own before applying.");
    }
    const toastId = toast.loading("Generating selectable vector PDF...");
    try {
      const blob = await api.exportPdfBlob(payload);
      triggerBlobDownload(blob, filename);
      toast.success("Selectable ATS vector PDF downloaded!", { id: toastId });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate vector PDF.", { id: toastId });
    }
  };

  const downloadDocx = async (payload: ResumeExportPayload, filename = "resume.docx") => {
    if (isSampleResumeData(payload.data as Partial<ResumeData>)) {
      toast.warning("Sample placeholder profile detected. Replace sample details with your own before applying.");
    }
    const toastId = toast.loading("Generating editable Word (.docx)...");
    try {
      const blob = await api.exportDocxBlob(payload);
      triggerBlobDownload(blob, filename);
      toast.success("Editable DOCX downloaded!", { id: toastId });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate DOCX file.", { id: toastId });
    }
  };

  return {
    downloadPDF,
    downloadVectorPdf,
    downloadDocx,
    downloadPNG,
    downloadJPEG,
    printResume,
    exportJSON,
    copyPlainText,
  };
};
