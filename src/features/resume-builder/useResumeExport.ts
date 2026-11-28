import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { toast } from "sonner";
import type { ResumeData, ResumeTheme } from "./types";

const A4_WIDTH_PX = 595;

export interface FullResumeState {
  data: ResumeData;
  theme?: ResumeTheme;
  customAccent?: string;
  customTextColor?: string;
  customBorderColor?: string;
  customFontSize?: number;
  customFontFamily?: string;
}

export const useResumeExport = () => {
  const getCanvas = async () => {
    const el = document.getElementById("resume-preview");
    if (!el) {
      toast.error("Resume preview not found.");
      return null;
    }

    // Clone the element for off-screen rendering at fixed A4 width
    const clone = el.cloneNode(true) as HTMLElement;
    clone.style.width = `${A4_WIDTH_PX}px`;
    clone.style.maxWidth = `${A4_WIDTH_PX}px`;
    clone.style.position = "absolute";
    clone.style.left = "-9999px";
    clone.style.top = "0";

    // Clean up any interactive or visual-guide elements from export
    clone.querySelectorAll(".no-export, .page-break-overlay, .page-break-guide").forEach((guide) => guide.remove());

    document.body.appendChild(clone);

    const canvas = await html2canvas(clone, {
      scale: 2,
      useCORS: true,
      backgroundColor: null,
      logging: false,
      windowWidth: A4_WIDTH_PX,
      windowHeight: clone.scrollHeight,
    });

    document.body.removeChild(clone);
    return canvas;
  };

  const downloadPDF = async (filename = "resume.pdf") => {
    toast.info("Generating PDF...");
    const canvas = await getCanvas();
    if (!canvas) return;
    const imgData = canvas.toDataURL("image/png");
    const pdf = new jsPDF("p", "mm", "a4");
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();
    const imgRatio = canvas.width / canvas.height;

    const renderWidth = pdfWidth;
    const renderHeight = pdfWidth / imgRatio;

    if (renderHeight > pdfHeight) {
      const totalPages = Math.ceil(renderHeight / pdfHeight);
      for (let page = 0; page < totalPages; page++) {
        if (page > 0) pdf.addPage();
        pdf.addImage(imgData, "PNG", 0, -(page * pdfHeight), renderWidth, renderHeight);
      }
    } else {
      pdf.addImage(imgData, "PNG", 0, 0, renderWidth, renderHeight);
    }

    pdf.save(filename);
    toast.success("PDF downloaded!");
  };

  const downloadPNG = async (filename = "resume.png") => {
    const canvas = await getCanvas();
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = filename;
    link.href = canvas.toDataURL("image/png");
    link.click();
    toast.success("PNG downloaded!");
  };

  const downloadJPEG = async (filename = "resume.jpg") => {
    const canvas = await getCanvas();
    if (!canvas) return;
    const jpegCanvas = document.createElement("canvas");
    jpegCanvas.width = canvas.width;
    jpegCanvas.height = canvas.height;
    const ctx = jpegCanvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, jpegCanvas.width, jpegCanvas.height);
      ctx.drawImage(canvas, 0, 0);
    }
    const link = document.createElement("a");
    link.download = filename;
    link.href = (ctx ? jpegCanvas : canvas).toDataURL("image/jpeg", 0.95);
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
      const contactInfo = [data.email, data.phone, data.location].filter(Boolean).join(" | ");
      if (contactInfo) parts.push(contactInfo);
      const links = [data.linkedin, data.github, data.portfolio, data.website].filter(Boolean).join(" | ");
      if (links) parts.push(links);

      if (data.summary) {
        parts.push(`\nPROFESSIONAL SUMMARY\n${data.summary}`);
      }

      if (data.skills) {
        parts.push(`\nSKILLS\n${data.skills}`);
      }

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

      const text = parts.join("\n");
      navigator.clipboard.writeText(text);
      toast.success("Plain text copied to clipboard!");
    } catch {
      toast.error("Failed to copy plain text.");
    }
  };

  return { downloadPDF, downloadPNG, downloadJPEG, printResume, exportJSON, copyPlainText };
};
