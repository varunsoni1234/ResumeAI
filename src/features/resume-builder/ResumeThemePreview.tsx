import type { FC, ReactNode } from "react";
import type { ResumeData, ResumeTheme } from "./types";

type ThemeComponentProps = {
  data: ResumeData;
  accent: string;
  textColor?: string;
  borderColor?: string;
};

export const isSectionVisible = (data: ResumeData, sectionKey: string): boolean => {
  return !(data.hiddenSections || []).includes(sectionKey);
};

export const getOrderedSectionKeys = (data: ResumeData, availableKeys: string[]): string[] => {
  const customOrder = data.sectionOrder && data.sectionOrder.length > 0 ? data.sectionOrder : availableKeys;
  const result: string[] = [];
  const set = new Set<string>();

  for (const k of customOrder) {
    if (availableKeys.includes(k) && isSectionVisible(data, k)) {
      result.push(k);
      set.add(k);
    }
  }

  // Add any available keys not mentioned in customOrder
  for (const k of availableKeys) {
    if (!set.has(k) && isSectionVisible(data, k)) {
      result.push(k);
    }
  }

  return result;
};

const getSkills = (skills: string) =>
  skills.split(",").map((s) => s.trim()).filter(Boolean);

const HeaderLinks = ({ data, color }: { data: ResumeData; color?: string }) => {
  const links = [data.linkedin, data.github, data.portfolio, data.website].filter(Boolean);
  if (links.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-0.5" style={{ fontSize: "8px", color: color || "#666" }}>
      {links.map((link) => (
        <span key={link}>{link.replace(/^https?:\/\//, "")}</span>
      ))}
    </div>
  );
};

/* ─── 1. CLASSIC ─── */
const ClassicResume: FC<ThemeComponentProps> = ({ data, accent, textColor, borderColor }) => {
  const tc = textColor || "#1a1a1a";
  const bc = borderColor || accent;

  const sections: Record<string, ReactNode> = {
    summary: data.summary ? (
      <section style={{ marginTop: "10px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, color: accent, textTransform: "uppercase", letterSpacing: "1.5px", marginBottom: "4px" }}>Professional Summary</h3>
        <p style={{ color: "#444" }}>{data.summary}</p>
      </section>
    ) : null,
    experience: data.experience.length > 0 ? (
      <section style={{ marginTop: "10px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, color: accent, textTransform: "uppercase", letterSpacing: "1.5px", marginBottom: "4px" }}>Experience</h3>
        {data.experience.map((exp, i) => (
          <div key={i} style={{ marginBottom: "8px" }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <div><p style={{ fontWeight: 600, color: tc, margin: 0 }}>{exp.role}</p><p style={{ color: "#666", margin: 0, fontSize: "9px" }}>{exp.company}</p></div>
              <span style={{ color: "#666", fontSize: "9px", whiteSpace: "nowrap" }}>{exp.period}</span>
            </div>
            <p style={{ color: "#555", marginTop: "2px", whiteSpace: "pre-line" }}>{exp.desc}</p>
          </div>
        ))}
      </section>
    ) : null,
    education: data.education.length > 0 ? (
      <section style={{ marginTop: "10px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, color: accent, textTransform: "uppercase", letterSpacing: "1.5px", marginBottom: "4px" }}>Education</h3>
        {data.education.map((edu, i) => (<p key={i} style={{ color: "#555", margin: "2px 0" }}><span style={{ fontWeight: 600, color: tc }}>{edu.degree}</span> — {edu.school} ({edu.year})</p>))}
      </section>
    ) : null,
    skills: data.skills ? (
      <section style={{ marginTop: "10px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, color: accent, textTransform: "uppercase", letterSpacing: "1.5px", marginBottom: "4px" }}>Skills</h3>
        <p style={{ color: "#555" }}>{data.skills}</p>
      </section>
    ) : null,
    projects: data.projects.length > 0 ? (
      <section style={{ marginTop: "10px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, color: accent, textTransform: "uppercase", letterSpacing: "1.5px", marginBottom: "4px" }}>Projects</h3>
        {data.projects.map((p, i) => (<div key={i} style={{ marginBottom: "6px" }}><p style={{ fontWeight: 600, color: tc, margin: 0 }}>{p.name}</p><p style={{ fontSize: "8px", color: "#888", margin: "1px 0" }}>{p.tech}</p><p style={{ color: "#555", margin: 0, whiteSpace: "pre-line" }}>{p.desc}</p></div>))}
      </section>
    ) : null,
    certifications: data.certifications && data.certifications.length > 0 ? (
      <section style={{ marginTop: "10px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, color: accent, textTransform: "uppercase", letterSpacing: "1.5px", marginBottom: "4px" }}>Certifications</h3>
        {data.certifications.map((c, i) => (
          <p key={i} style={{ color: "#555", margin: "2px 0" }}><span style={{ fontWeight: 600, color: tc }}>{c.name}</span> — {c.issuer} {c.year ? `(${c.year})` : ""}</p>
        ))}
      </section>
    ) : null,
    languages: data.languages && data.languages.length > 0 ? (
      <section style={{ marginTop: "10px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, color: accent, textTransform: "uppercase", letterSpacing: "1.5px", marginBottom: "4px" }}>Languages</h3>
        <p style={{ color: "#555", margin: "2px 0" }}>{data.languages.map((l) => `${l.language} (${l.proficiency})`).join(" • ")}</p>
      </section>
    ) : null,
  };

  const orderedKeys = getOrderedSectionKeys(data, ["summary", "experience", "education", "skills", "projects", "certifications", "languages"]);

  return (
    <div style={{ fontFamily: "'Georgia', 'Times New Roman', serif", background: "#fff", color: tc, border: `1px solid ${bc}30`, padding: "24px", fontSize: "10px", lineHeight: "1.4" }}>
      <header style={{ textAlign: "center", paddingBottom: "10px", borderBottom: `2px solid ${bc}` }}>
        <h2 style={{ fontSize: "20px", fontWeight: 700, color: tc, margin: 0, letterSpacing: "0.5px" }}>{data.name || "Your Name"}</h2>
        <p style={{ color: "#666", fontSize: "9px", marginTop: "4px" }}>{[data.email, data.phone, data.location].filter(Boolean).join(" • ")}</p>
        <HeaderLinks data={data} />
      </header>
      {orderedKeys.map((key) => sections[key] ? <div key={key}>{sections[key]}</div> : null)}
    </div>
  );
};

/* ─── 2. MODERN ─── */
const ModernResume: FC<ThemeComponentProps> = ({ data, accent, textColor, borderColor }) => {
  const tc = textColor || "#1a1a1a";
  const bc = borderColor || accent;

  const asideSections: Record<string, ReactNode> = {
    skills: data.skills ? (
      <div style={{ marginTop: "12px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", borderBottom: "1px solid rgba(255,255,255,0.3)", paddingBottom: "4px", marginBottom: "6px" }}>Skills</h3>
        {getSkills(data.skills).map((s) => (<p key={s} style={{ fontSize: "9px", opacity: 0.9, margin: "2px 0" }}>▸ {s}</p>))}
      </div>
    ) : null,
    education: data.education.length > 0 ? (
      <div style={{ marginTop: "12px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", borderBottom: "1px solid rgba(255,255,255,0.3)", paddingBottom: "4px", marginBottom: "6px" }}>Education</h3>
        {data.education.map((edu, i) => (<div key={i} style={{ marginBottom: "6px", fontSize: "8px", opacity: 0.9 }}><p style={{ fontWeight: 600, margin: 0 }}>{edu.degree}</p><p style={{ margin: "1px 0" }}>{edu.school}</p><p style={{ margin: "1px 0" }}>{edu.year}</p></div>))}
      </div>
    ) : null,
    languages: data.languages && data.languages.length > 0 ? (
      <div style={{ marginTop: "12px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", borderBottom: "1px solid rgba(255,255,255,0.3)", paddingBottom: "4px", marginBottom: "6px" }}>Languages</h3>
        {data.languages.map((l, i) => (<p key={i} style={{ fontSize: "8px", opacity: 0.9, margin: "2px 0" }}>• {l.language} ({l.proficiency})</p>))}
      </div>
    ) : null,
  };

  const mainSections: Record<string, ReactNode> = {
    summary: data.summary ? (
      <section style={{ marginBottom: "10px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "4px" }}>Profile</h3>
        <p style={{ color: "#555" }}>{data.summary}</p>
      </section>
    ) : null,
    experience: data.experience.length > 0 ? (
      <section style={{ marginBottom: "10px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "4px" }}>Work Experience</h3>
        {data.experience.map((exp, i) => (<div key={i} style={{ marginBottom: "8px", paddingLeft: "10px", borderLeft: `3px solid ${bc}` }}><p style={{ fontWeight: 600, color: tc, margin: 0 }}>{exp.role} · <span style={{ color: "#888" }}>{exp.company}</span></p><p style={{ fontSize: "8px", color: "#888", margin: "2px 0" }}>{exp.period}</p><p style={{ color: "#555", margin: 0, whiteSpace: "pre-line" }}>{exp.desc}</p></div>))}
      </section>
    ) : null,
    projects: data.projects.length > 0 ? (
      <section style={{ marginBottom: "10px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "4px" }}>Projects</h3>
        {data.projects.map((p, i) => (<div key={i} style={{ marginBottom: "6px" }}><p style={{ fontWeight: 600, color: tc, margin: 0 }}>{p.name}</p><p style={{ fontSize: "8px", color: "#888", margin: "1px 0" }}>{p.tech}</p><p style={{ color: "#555", margin: 0, whiteSpace: "pre-line" }}>{p.desc}</p></div>))}
      </section>
    ) : null,
    certifications: data.certifications && data.certifications.length > 0 ? (
      <section>
        <h3 style={{ fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "4px" }}>Certifications</h3>
        {data.certifications.map((c, i) => (<p key={i} style={{ fontSize: "9px", color: "#555", margin: "2px 0" }}><strong>{c.name}</strong> — {c.issuer} ({c.year})</p>))}
      </section>
    ) : null,
  };

  const orderedAside = getOrderedSectionKeys(data, ["skills", "education", "languages"]);
  const orderedMain = getOrderedSectionKeys(data, ["summary", "experience", "projects", "certifications"]);

  return (
    <div style={{ background: "#fff", border: `1px solid ${bc}30`, fontSize: "10px", lineHeight: "1.4", overflow: "hidden" }}>
      <div style={{ display: "grid", gridTemplateColumns: "35% 65%" }}>
        <aside style={{ backgroundColor: accent, padding: "20px", color: "#fff" }}>
          <h2 style={{ fontSize: "18px", fontWeight: 700, color: "#fff", margin: 0, lineHeight: "1.2" }}>{data.name || "Your Name"}</h2>
          <div style={{ marginTop: "8px", fontSize: "8px", opacity: 0.9 }}><p style={{ margin: "2px 0" }}>{data.email}</p><p style={{ margin: "2px 0" }}>{data.phone}</p><p style={{ margin: "2px 0" }}>{data.location}</p></div>
          {orderedAside.map((key) => asideSections[key] ? <div key={key}>{asideSections[key]}</div> : null)}
          <HeaderLinks data={data} color="rgba(255,255,255,0.7)" />
        </aside>
        <main style={{ padding: "20px", color: tc }}>
          {orderedMain.map((key) => mainSections[key] ? <div key={key}>{mainSections[key]}</div> : null)}
        </main>
      </div>
    </div>
  );
};

/* ─── 3. FRESHER ─── */
const FresherResume: FC<ThemeComponentProps> = ({ data, accent, textColor, borderColor }) => {
  const tc = textColor || "#1a1a1a";
  const bc = borderColor || accent;

  const leftSections: Record<string, ReactNode> = {
    education: data.education.length > 0 ? (
      <section style={{ marginBottom: "10px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "6px" }}>🎓 Education</h3>
        {data.education.map((edu, i) => (<div key={i} style={{ marginBottom: "8px", padding: "8px", borderRadius: "4px", background: "#f5f5f5" }}><p style={{ fontWeight: 600, color: tc, margin: 0 }}>{edu.degree}</p><p style={{ color: "#666", margin: "2px 0" }}>{edu.school}</p><p style={{ fontSize: "8px", color: "#888", margin: 0 }}>{edu.year}</p></div>))}
      </section>
    ) : null,
    skills: data.skills ? (
      <section style={{ marginBottom: "10px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "6px" }}>💡 Skills</h3>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>{getSkills(data.skills).map((s) => (<span key={s} style={{ fontSize: "8px", padding: "2px 6px", borderRadius: "10px", color: "#fff", backgroundColor: accent }}>{s}</span>))}</div>
      </section>
    ) : null,
    languages: data.languages && data.languages.length > 0 ? (
      <section style={{ marginBottom: "10px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "6px" }}>🌐 Languages</h3>
        {data.languages.map((l, i) => (<p key={i} style={{ fontSize: "8.5px", color: "#555", margin: "2px 0" }}>• {l.language} ({l.proficiency})</p>))}
      </section>
    ) : null,
  };

  const rightSections: Record<string, ReactNode> = {
    projects: data.projects.length > 0 ? (
      <section style={{ marginBottom: "10px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "6px" }}>🚀 Projects</h3>
        {data.projects.map((p, i) => (<div key={i} style={{ marginBottom: "8px", padding: "8px", borderRadius: "4px", border: `1px solid ${bc}40` }}><p style={{ fontWeight: 600, color: tc, margin: 0 }}>{p.name}</p><p style={{ fontSize: "8px", color: "#888", margin: "1px 0" }}>{p.tech}</p><p style={{ color: "#555", marginTop: "3px", whiteSpace: "pre-line" }}>{p.desc}</p></div>))}
      </section>
    ) : null,
    experience: data.experience.length > 0 ? (
      <section style={{ marginBottom: "10px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "6px" }}>💼 Experience</h3>
        {data.experience.map((exp, i) => (<div key={i} style={{ marginBottom: "6px" }}><p style={{ fontWeight: 500, color: tc, margin: 0 }}>{exp.role}</p><p style={{ fontSize: "8px", color: "#888", margin: "1px 0" }}>{exp.company} • {exp.period}</p></div>))}
      </section>
    ) : null,
    certifications: data.certifications && data.certifications.length > 0 ? (
      <section style={{ marginBottom: "10px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "6px" }}>📜 Certifications</h3>
        {data.certifications.map((c, i) => (<p key={i} style={{ fontSize: "8.5px", color: "#555", margin: "2px 0" }}>• {c.name} ({c.issuer})</p>))}
      </section>
    ) : null,
  };

  const orderedLeft = getOrderedSectionKeys(data, ["education", "skills", "languages"]);
  const orderedRight = getOrderedSectionKeys(data, ["projects", "experience", "certifications"]);

  return (
    <div style={{ background: "#fff", border: `1px solid ${bc}30`, fontSize: "10px", lineHeight: "1.4", overflow: "hidden" }}>
      <header style={{ backgroundColor: accent, padding: "20px", color: "#fff" }}>
        <h2 style={{ fontSize: "20px", fontWeight: 700, color: "#fff", margin: 0 }}>{data.name || "Your Name"}</h2>
        {isSectionVisible(data, "summary") && data.summary && <p style={{ fontSize: "9px", opacity: 0.9, marginTop: "4px" }}>{data.summary}</p>}
        <div style={{ display: "flex", gap: "12px", marginTop: "6px", fontSize: "8px", opacity: 0.8 }}><span>{data.email}</span><span>{data.phone}</span><span>{data.location}</span></div>
      </header>
      <div style={{ padding: "20px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", color: tc }}>
        <div>{orderedLeft.map((k) => leftSections[k] ? <div key={k}>{leftSections[k]}</div> : null)}</div>
        <div>{orderedRight.map((k) => rightSections[k] ? <div key={k}>{rightSections[k]}</div> : null)}</div>
      </div>
    </div>
  );
};

/* ─── 4. EXPERIENCED / EXECUTIVE ─── */
const ExperiencedResume: FC<ThemeComponentProps> = ({ data, accent, textColor, borderColor }) => {
  const tc = textColor || "#1a1a1a";
  const bc = borderColor || accent;

  const sections: Record<string, ReactNode> = {
    summary: data.summary ? <p style={{ color: "#555", marginTop: "4px" }}>{data.summary}</p> : null,
    experience: data.experience.length > 0 ? (
      <section style={{ marginTop: "12px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "2px", color: accent, marginBottom: "8px" }}>Career Timeline</h3>
        <div style={{ paddingLeft: "14px", borderLeft: `2px solid ${bc}50` }}>
          {data.experience.map((exp, i) => (<div key={i} style={{ position: "relative", marginBottom: "10px" }}><span style={{ position: "absolute", left: "-19px", top: "4px", height: "8px", width: "8px", borderRadius: "50%", backgroundColor: accent }} /><p style={{ fontWeight: 700, color: tc, margin: 0 }}>{exp.role}</p><p style={{ fontSize: "8px", color: "#888", margin: "2px 0" }}>{exp.company} • {exp.period}</p><p style={{ color: "#555", marginTop: "2px", whiteSpace: "pre-line" }}>{exp.desc}</p></div>))}
        </div>
      </section>
    ) : null,
    skills: data.skills ? (
      <section style={{ marginTop: "12px" }}><h3 style={{ fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "2px", color: accent, marginBottom: "6px" }}>Core Competencies</h3>{getSkills(data.skills).map((s) => (<p key={s} style={{ color: "#555", margin: "2px 0" }}>● {s}</p>))}</section>
    ) : null,
    education: data.education.length > 0 ? (
      <section style={{ marginTop: "12px" }}><h3 style={{ fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "2px", color: accent, marginBottom: "6px" }}>Education</h3>{data.education.map((edu, i) => (<p key={i} style={{ color: "#555", marginBottom: "6px" }}><span style={{ fontWeight: 600, color: tc }}>{edu.degree}</span><br />{edu.school} · {edu.year}</p>))}</section>
    ) : null,
    projects: data.projects.length > 0 ? (
      <section style={{ marginTop: "12px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "2px", color: accent, marginBottom: "6px" }}>Projects</h3>
        {data.projects.map((p, i) => (<div key={i} style={{ marginBottom: "6px" }}><p style={{ fontWeight: 600, color: tc, margin: 0 }}>{p.name} <span style={{ fontSize: "8px", fontWeight: 400, color: "#888" }}>({p.tech})</span></p><p style={{ color: "#555", margin: "2px 0", whiteSpace: "pre-line" }}>{p.desc}</p></div>))}
      </section>
    ) : null,
    certifications: data.certifications && data.certifications.length > 0 ? (
      <section style={{ marginTop: "12px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "2px", color: accent, marginBottom: "6px" }}>Certifications</h3>
        {data.certifications.map((c, i) => (<p key={i} style={{ color: "#555", margin: "2px 0" }}>• {c.name} — {c.issuer}</p>))}
      </section>
    ) : null,
    languages: data.languages && data.languages.length > 0 ? (
      <section style={{ marginTop: "12px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "2px", color: accent, marginBottom: "6px" }}>Languages</h3>
        <p style={{ color: "#555", margin: "2px 0" }}>{data.languages.map((l) => `${l.language} (${l.proficiency})`).join(" • ")}</p>
      </section>
    ) : null,
  };

  const orderedKeys = getOrderedSectionKeys(data, ["summary", "experience", "skills", "projects", "education", "certifications", "languages"]);

  return (
    <div style={{ background: "#fff", color: tc, border: `1px solid ${bc}30`, padding: "24px", fontSize: "10px", lineHeight: "1.4" }}>
      <header style={{ paddingBottom: "10px", borderBottom: `3px solid ${bc}` }}>
        <h2 style={{ fontSize: "22px", fontWeight: 700, color: accent, margin: 0 }}>{data.name || "Your Name"}</h2>
        {isSectionVisible(data, "summary") && sections.summary}
        <p style={{ fontSize: "8px", color: "#888", marginTop: "4px" }}>{[data.email, data.phone, data.location].filter(Boolean).join(" • ")}</p>
      </header>
      {orderedKeys.filter((k) => k !== "summary").map((key) => sections[key] ? <div key={key}>{sections[key]}</div> : null)}
    </div>
  );
};

/* ─── 5. SOFTWARE ENGINEER ─── */
const SoftwareEngineerResume: FC<ThemeComponentProps> = ({ data, accent, textColor, borderColor }) => {
  const tc = textColor || "#1a1a1a";
  const bc = borderColor || accent;

  const leftSections: Record<string, ReactNode> = {
    skills: data.skills ? (
      <div style={{ marginBottom: "12px" }}>
        <h3 style={{ fontSize: "8px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "6px" }}>Tech Stack</h3>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "3px" }}>{getSkills(data.skills).map((s) => (<span key={s} style={{ fontSize: "8px", padding: "2px 5px", borderRadius: "3px", background: `${accent}15`, color: accent, border: `1px solid ${accent}30` }}>{s}</span>))}</div>
      </div>
    ) : null,
    education: data.education.length > 0 ? (
      <div style={{ marginBottom: "12px" }}>
        <h3 style={{ fontSize: "8px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "6px" }}>Education</h3>
        {data.education.map((edu, i) => (<div key={i} style={{ marginBottom: "6px", fontSize: "8px" }}><p style={{ fontWeight: 600, color: tc, margin: 0 }}>{edu.degree}</p><p style={{ color: "#888", margin: "1px 0" }}>{edu.school} · {edu.year}</p></div>))}
      </div>
    ) : null,
    certifications: data.certifications && data.certifications.length > 0 ? (
      <div style={{ marginBottom: "12px" }}>
        <h3 style={{ fontSize: "8px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "6px" }}>Certifications</h3>
        {data.certifications.map((c, i) => (<p key={i} style={{ fontSize: "8px", color: "#666", margin: "2px 0" }}>{c.name}</p>))}
      </div>
    ) : null,
    languages: data.languages && data.languages.length > 0 ? (
      <div>
        <h3 style={{ fontSize: "8px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "6px" }}>Languages</h3>
        {data.languages.map((l, i) => (<p key={i} style={{ fontSize: "8px", color: "#666", margin: "2px 0" }}>{l.language} ({l.proficiency})</p>))}
      </div>
    ) : null,
  };

  const rightSections: Record<string, ReactNode> = {
    summary: data.summary ? (
      <section style={{ marginBottom: "10px" }}><h3 style={{ fontSize: "8px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "4px" }}>About</h3><p style={{ color: "#555" }}>{data.summary}</p></section>
    ) : null,
    experience: data.experience.length > 0 ? (
      <section style={{ marginBottom: "10px" }}><h3 style={{ fontSize: "8px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "4px" }}>Experience</h3>
        {data.experience.map((exp, i) => (<div key={i} style={{ marginBottom: "8px" }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}><p style={{ fontWeight: 700, color: tc, margin: 0 }}>{exp.role}</p><span style={{ fontSize: "8px", color: "#888", whiteSpace: "nowrap" }}>{exp.period}</span></div><p style={{ fontSize: "8px", color: accent, margin: "1px 0" }}>{exp.company}</p><p style={{ color: "#555", marginTop: "2px", whiteSpace: "pre-line" }}>{exp.desc}</p></div>))}
      </section>
    ) : null,
    projects: data.projects.length > 0 ? (
      <section><h3 style={{ fontSize: "8px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "4px" }}>Projects</h3>
        {data.projects.map((p, i) => (<div key={i} style={{ marginBottom: "6px", padding: "6px", borderRadius: "3px", background: "#f8f9fa" }}><p style={{ fontWeight: 600, color: tc, margin: 0 }}>{p.name}</p><p style={{ fontSize: "8px", color: accent, margin: "1px 0" }}>{p.tech}</p><p style={{ color: "#555", margin: 0, whiteSpace: "pre-line" }}>{p.desc}</p></div>))}
      </section>
    ) : null,
  };

  const orderedLeft = getOrderedSectionKeys(data, ["skills", "education", "certifications", "languages"]);
  const orderedRight = getOrderedSectionKeys(data, ["summary", "experience", "projects"]);

  return (
    <div style={{ background: "#fff", border: `1px solid ${bc}30`, fontSize: "10px", lineHeight: "1.4", overflow: "hidden" }}>
      <div style={{ padding: "20px", background: `linear-gradient(135deg, ${accent}, ${accent}dd)`, color: "#fff" }}>
        <h2 style={{ fontSize: "20px", fontWeight: 700, color: "#fff", margin: 0, textShadow: "0 1px 2px rgba(0,0,0,0.3)" }}>{data.name || "Your Name"}</h2>
        <p style={{ fontSize: "9px", opacity: 0.9, marginTop: "2px" }}>Software Engineer</p>
        <div style={{ display: "flex", gap: "12px", marginTop: "6px", fontSize: "8px", opacity: 0.8 }}><span>{data.email}</span><span>{data.phone}</span><span>{data.location}</span></div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "35% 65%", color: tc }}>
        <div style={{ padding: "16px", background: "#f8f9fa" }}>
          {orderedLeft.map((k) => leftSections[k] ? <div key={k}>{leftSections[k]}</div> : null)}
          <HeaderLinks data={data} />
        </div>
        <div style={{ padding: "16px" }}>
          {orderedRight.map((k) => rightSections[k] ? <div key={k}>{rightSections[k]}</div> : null)}
        </div>
      </div>
    </div>
  );
};

/* ─── 6. DATA SCIENTIST ─── */
const DataScientistResume: FC<ThemeComponentProps> = ({ data, accent, textColor, borderColor }) => {
  const tc = textColor || "#1a1a1a";
  const bc = borderColor || accent;

  const sections: Record<string, ReactNode> = {
    summary: data.summary ? (
      <section style={{ marginBottom: "10px" }}><p style={{ color: "#555" }}>{data.summary}</p></section>
    ) : null,
    skills: data.skills ? (
      <section style={{ marginBottom: "10px" }}><h3 style={{ fontSize: "8px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "6px", display: "flex", alignItems: "center", gap: "6px" }}><span style={{ height: "3px", width: "12px", borderRadius: "2px", background: accent, display: "inline-block" }} />Analytical Skills</h3>
        {getSkills(data.skills).map((s, i) => {
          const pct = 60 + (i % 4) * 10;
          return (<div key={s} style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "3px" }}><span style={{ width: "70px", fontSize: "8px", color: "#555" }}>{s}</span><div style={{ flex: 1, height: "5px", borderRadius: "3px", background: "#eee", overflow: "hidden" }}><div style={{ height: "100%", borderRadius: "3px", width: `${pct}%`, background: accent }} /></div><span style={{ fontSize: "7px", width: "24px", textAlign: "right", color: "#888" }}>{pct}%</span></div>);
        })}
      </section>
    ) : null,
    experience: data.experience.length > 0 ? (
      <section style={{ marginBottom: "10px" }}><h3 style={{ fontSize: "8px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "6px", display: "flex", alignItems: "center", gap: "6px" }}><span style={{ height: "3px", width: "12px", borderRadius: "2px", background: accent, display: "inline-block" }} />Experience</h3>
        {data.experience.map((exp, i) => (<div key={i} style={{ marginBottom: "8px", display: "flex", gap: "8px" }}><div style={{ width: "3px", borderRadius: "2px", background: accent }} /><div><p style={{ fontWeight: 700, color: tc, margin: 0 }}>{exp.role} <span style={{ color: "#888" }}>@ {exp.company}</span></p><p style={{ fontSize: "8px", color: "#888", margin: "2px 0" }}>{exp.period}</p><p style={{ color: "#555", margin: 0, whiteSpace: "pre-line" }}>{exp.desc}</p></div></div>))}
      </section>
    ) : null,
    education: data.education.length > 0 ? (
      <section style={{ marginBottom: "10px" }}><h3 style={{ fontSize: "8px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "6px" }}>Education</h3>{data.education.map((edu, i) => (<p key={i} style={{ color: "#555", margin: "2px 0" }}><span style={{ fontWeight: 600, color: tc }}>{edu.degree}</span><br />{edu.school} · {edu.year}</p>))}</section>
    ) : null,
    projects: data.projects.length > 0 ? (
      <section style={{ marginBottom: "10px" }}><h3 style={{ fontSize: "8px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "6px" }}>Projects</h3>{data.projects.map((p, i) => (<div key={i} style={{ marginBottom: "4px" }}><p style={{ fontWeight: 600, color: tc, margin: 0 }}>{p.name}</p><p style={{ fontSize: "8px", color: "#888", margin: "1px 0" }}>{p.tech}</p></div>))}</section>
    ) : null,
    certifications: data.certifications && data.certifications.length > 0 ? (
      <section style={{ marginBottom: "10px" }}><h3 style={{ fontSize: "8px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "6px" }}>Certifications</h3>{data.certifications.map((c, i) => (<p key={i} style={{ fontSize: "8px", color: "#666", margin: "1px 0" }}>• {c.name}</p>))}</section>
    ) : null,
    languages: data.languages && data.languages.length > 0 ? (
      <section><h3 style={{ fontSize: "8px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "6px" }}>Languages</h3><p style={{ fontSize: "8px", color: "#666" }}>{data.languages.map((l) => `${l.language} (${l.proficiency})`).join(" • ")}</p></section>
    ) : null,
  };

  const orderedKeys = getOrderedSectionKeys(data, ["summary", "skills", "experience", "education", "projects", "certifications", "languages"]);

  return (
    <div style={{ background: "#fff", border: `1px solid ${bc}30`, fontSize: "10px", lineHeight: "1.4", overflow: "hidden" }}>
      <div style={{ display: "flex" }}>
        <div style={{ width: "6px", background: `linear-gradient(180deg, ${accent}, ${accent}60)` }} />
        <div style={{ flex: 1 }}>
          <header style={{ padding: "16px 20px 10px", borderBottom: `1px solid ${bc}30` }}>
            <h2 style={{ fontSize: "18px", fontWeight: 700, color: tc, margin: 0 }}>{data.name || "Your Name"}</h2>
            <p style={{ fontSize: "9px", fontWeight: 500, color: accent, margin: "2px 0" }}>Data Scientist</p>
            <div style={{ display: "flex", gap: "12px", fontSize: "8px", color: "#888", marginTop: "2px" }}><span>{data.email}</span><span>{data.phone}</span><span>{data.location}</span></div>
          </header>
          <div style={{ padding: "16px 20px", color: tc }}>
            {orderedKeys.map((key) => sections[key] ? <div key={key}>{sections[key]}</div> : null)}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ─── 7. MARKETING & SALES ─── */
const MarketingSalesResume: FC<ThemeComponentProps> = ({ data, accent, textColor, borderColor }) => {
  const tc = textColor || "#1e1e24";
  const bc = borderColor || accent;

  const sections: Record<string, ReactNode> = {
    skills: data.skills ? (
      <section style={{ marginBottom: "12px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "6px" }}>Core Competencies & Growth Toolkit</h3>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
          {getSkills(data.skills).map((s) => (
            <span key={s} style={{ fontSize: "8px", fontWeight: 600, padding: "3px 8px", borderRadius: "12px", background: `${accent}15`, color: accent, border: `1px solid ${accent}40` }}>{s}</span>
          ))}
        </div>
      </section>
    ) : null,
    experience: data.experience.length > 0 ? (
      <section style={{ marginBottom: "12px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "6px" }}>Professional Experience & Campaign Impact</h3>
        {data.experience.map((exp, i) => (
          <div key={i} style={{ marginBottom: "10px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
              <p style={{ fontWeight: 700, fontSize: "10.5px", color: tc, margin: 0 }}>{exp.role}</p>
              <span style={{ fontSize: "8.5px", color: "#666", fontWeight: 500 }}>{exp.period}</span>
            </div>
            <p style={{ fontSize: "9px", fontWeight: 600, color: accent, margin: "1px 0" }}>{exp.company}</p>
            <p style={{ color: "#444", fontSize: "9.5px", marginTop: "2px", whiteSpace: "pre-line" }}>{exp.desc}</p>
          </div>
        ))}
      </section>
    ) : null,
    projects: data.projects.length > 0 ? (
      <section style={{ marginBottom: "12px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "6px" }}>Key Campaigns & Strategic Initiatives</h3>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
          {data.projects.map((p, i) => (
            <div key={i} style={{ padding: "8px", borderRadius: "6px", background: "#f9fafb", border: `1px solid ${bc}25` }}>
              <p style={{ fontWeight: 700, fontSize: "9.5px", color: tc, margin: 0 }}>{p.name}</p>
              <p style={{ fontSize: "8px", color: accent, fontWeight: 500, margin: "2px 0" }}>{p.tech}</p>
              <p style={{ fontSize: "8.5px", color: "#555", margin: 0 }}>{p.desc}</p>
            </div>
          ))}
        </div>
      </section>
    ) : null,
    education: data.education.length > 0 ? (
      <section style={{ marginBottom: "12px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "4px" }}>Education</h3>
        {data.education.map((edu, i) => (<div key={i} style={{ marginBottom: "4px", fontSize: "9px" }}><p style={{ fontWeight: 600, color: tc, margin: 0 }}>{edu.degree}</p><p style={{ color: "#666", margin: "1px 0", fontSize: "8.5px" }}>{edu.school} · {edu.year}</p></div>))}
      </section>
    ) : null,
    certifications: data.certifications && data.certifications.length > 0 ? (
      <section style={{ marginBottom: "12px" }}>
        <h3 style={{ fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "4px" }}>Certifications</h3>
        {data.certifications.map((c, i) => (<p key={i} style={{ fontSize: "8.5px", color: "#555", margin: "2px 0" }}><strong>{c.name}</strong> — {c.issuer}</p>))}
      </section>
    ) : null,
    languages: data.languages && data.languages.length > 0 ? (
      <section>
        <h3 style={{ fontSize: "9px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, marginBottom: "4px" }}>Languages</h3>
        <p style={{ fontSize: "8.5px", color: "#555" }}>{data.languages.map((l) => `${l.language} (${l.proficiency})`).join(" • ")}</p>
      </section>
    ) : null,
  };

  const orderedKeys = getOrderedSectionKeys(data, ["skills", "experience", "projects", "education", "certifications", "languages"]);

  return (
    <div style={{ background: "#ffffff", border: `1px solid ${bc}30`, fontSize: "10px", lineHeight: "1.45" }}>
      <header style={{ background: `linear-gradient(135deg, ${accent}12, #ffffff)`, borderBottom: `2px solid ${accent}`, padding: "20px 24px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "8px" }}>
          <div>
            <h2 style={{ fontSize: "22px", fontWeight: 800, color: accent, margin: 0, letterSpacing: "-0.5px" }}>{data.name || "Your Name"}</h2>
            <p style={{ fontSize: "11px", fontWeight: 600, color: tc, marginTop: "2px" }}>Marketing & Revenue Growth Specialist</p>
          </div>
          <div style={{ textAlign: "right", fontSize: "9px", color: "#555" }}>
            <p style={{ margin: "1px 0" }}>{[data.email, data.phone].filter(Boolean).join(" • ")}</p>
            <p style={{ margin: "1px 0" }}>{data.location}</p>
            <HeaderLinks data={data} color={accent} />
          </div>
        </div>
        {isSectionVisible(data, "summary") && data.summary && (
          <p style={{ marginTop: "10px", fontSize: "9.5px", color: "#444", borderLeft: `3px solid ${accent}`, paddingLeft: "10px", fontStyle: "italic" }}>
            {data.summary}
          </p>
        )}
      </header>
      <div style={{ padding: "18px 24px", color: tc }}>
        {orderedKeys.map((key) => sections[key] ? <div key={key}>{sections[key]}</div> : null)}
      </div>
    </div>
  );
};

/* ─── 8. FINANCE & ACCOUNTING ─── */
const FinanceAccountingResume: FC<ThemeComponentProps> = ({ data, accent, textColor, borderColor }) => {
  const tc = textColor || "#0f172a";
  const bc = borderColor || "#334155";

  const sections: Record<string, ReactNode> = {
    summary: data.summary ? (
      <section style={{ marginBottom: "10px" }}>
        <h3 style={{ fontSize: "9.5px", fontWeight: 700, textTransform: "uppercase", borderBottom: `1px solid ${bc}`, paddingBottom: "2px", marginBottom: "4px", color: bc }}>Executive Profile</h3>
        <p style={{ color: "#1f2937", textAlign: "justify" }}>{data.summary}</p>
      </section>
    ) : null,
    skills: data.skills ? (
      <section style={{ marginBottom: "10px" }}>
        <h3 style={{ fontSize: "9.5px", fontWeight: 700, textTransform: "uppercase", borderBottom: `1px solid ${bc}`, paddingBottom: "2px", marginBottom: "4px", color: bc }}>Areas of Financial Expertise</h3>
        <p style={{ color: "#1f2937" }}>{data.skills}</p>
      </section>
    ) : null,
    experience: data.experience.length > 0 ? (
      <section style={{ marginBottom: "10px" }}>
        <h3 style={{ fontSize: "9.5px", fontWeight: 700, textTransform: "uppercase", borderBottom: `1px solid ${bc}`, paddingBottom: "2px", marginBottom: "4px", color: bc }}>Professional Financial Experience</h3>
        {data.experience.map((exp, i) => (
          <div key={i} style={{ marginBottom: "8px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, color: tc }}>
              <span>{exp.company}</span>
              <span style={{ fontStyle: "italic", fontWeight: 400 }}>{exp.period}</span>
            </div>
            <div style={{ fontStyle: "italic", color: "#334155", marginBottom: "2px" }}>{exp.role}</div>
            <p style={{ color: "#374151", margin: 0, whiteSpace: "pre-line" }}>{exp.desc}</p>
          </div>
        ))}
      </section>
    ) : null,
    education: data.education.length > 0 ? (
      <section style={{ marginBottom: "10px" }}>
        <h3 style={{ fontSize: "9.5px", fontWeight: 700, textTransform: "uppercase", borderBottom: `1px solid ${bc}`, paddingBottom: "2px", marginBottom: "4px", color: bc }}>Education & Credentials</h3>
        {data.education.map((edu, i) => (
          <div key={i} style={{ display: "flex", justifyContent: "space-between", margin: "2px 0" }}>
            <span style={{ fontWeight: 600 }}>{edu.school} — {edu.degree}</span>
            <span>{edu.year}</span>
          </div>
        ))}
      </section>
    ) : null,
    projects: data.projects.length > 0 ? (
      <section style={{ marginBottom: "10px" }}>
        <h3 style={{ fontSize: "9.5px", fontWeight: 700, textTransform: "uppercase", borderBottom: `1px solid ${bc}`, paddingBottom: "2px", marginBottom: "4px", color: bc }}>Financial Audits & Projects</h3>
        {data.projects.map((p, i) => (<p key={i} style={{ margin: "2px 0" }}><strong>{p.name}:</strong> {p.desc}</p>))}
      </section>
    ) : null,
    certifications: data.certifications && data.certifications.length > 0 ? (
      <section style={{ marginBottom: "10px" }}>
        <h3 style={{ fontSize: "9.5px", fontWeight: 700, textTransform: "uppercase", borderBottom: `1px solid ${bc}`, paddingBottom: "2px", marginBottom: "4px", color: bc }}>Professional Certifications & Licenses</h3>
        {data.certifications.map((c, i) => (
          <p key={i} style={{ margin: "2px 0", color: "#1f2937" }}>
            <strong>{c.name}</strong> — {c.issuer} {c.year ? `(${c.year})` : ""}
          </p>
        ))}
      </section>
    ) : null,
    languages: data.languages && data.languages.length > 0 ? (
      <section>
        <h3 style={{ fontSize: "9.5px", fontWeight: 700, textTransform: "uppercase", borderBottom: `1px solid ${bc}`, paddingBottom: "2px", marginBottom: "4px", color: bc }}>Languages</h3>
        <p style={{ margin: "2px 0", color: "#1f2937" }}>{data.languages.map((l) => `${l.language} (${l.proficiency})`).join(" • ")}</p>
      </section>
    ) : null,
  };

  const orderedKeys = getOrderedSectionKeys(data, ["summary", "skills", "experience", "education", "projects", "certifications", "languages"]);

  return (
    <div style={{ background: "#ffffff", border: `2px solid ${bc}`, padding: "24px", fontSize: "9.5px", lineHeight: "1.4", fontFamily: "'Times New Roman', Georgia, serif" }}>
      <header style={{ textAlign: "center", borderBottom: `2px solid ${bc}`, paddingBottom: "12px", marginBottom: "12px" }}>
        <h2 style={{ fontSize: "20px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: tc, margin: 0 }}>{data.name || "Your Name"}</h2>
        <p style={{ fontSize: "9px", color: "#333", marginTop: "4px" }}>{[data.email, data.phone, data.location].filter(Boolean).join("  |  ")}</p>
        <HeaderLinks data={data} color="#475569" />
      </header>
      {orderedKeys.map((key) => sections[key] ? <div key={key}>{sections[key]}</div> : null)}
    </div>
  );
};

/* ─── 9. CREATIVE & DESIGN ─── */
const CreativeDesignResume: FC<ThemeComponentProps> = ({ data, accent, textColor, borderColor }) => {
  const tc = textColor || "#18181b";
  const bc = borderColor || accent;

  const leftSections: Record<string, ReactNode> = {
    skills: data.skills ? (
      <section style={{ marginBottom: "14px" }}>
        <h3 style={{ fontSize: "8px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "1.5px", color: accent, marginBottom: "6px" }}>Skills & Tools</h3>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "3px" }}>
          {getSkills(data.skills).map((s) => (
            <span key={s} style={{ fontSize: "8px", padding: "3px 6px", borderRadius: "4px", background: "#ffffff", border: `1px solid ${bc}40`, color: tc, fontWeight: 500 }}>{s}</span>
          ))}
        </div>
      </section>
    ) : null,
    education: data.education.length > 0 ? (
      <section style={{ marginBottom: "14px" }}>
        <h3 style={{ fontSize: "8px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "1.5px", color: accent, marginBottom: "6px" }}>Studies</h3>
        {data.education.map((edu, i) => (
          <div key={i} style={{ marginBottom: "6px", fontSize: "8.5px" }}>
            <p style={{ fontWeight: 700, color: tc, margin: 0 }}>{edu.degree}</p>
            <p style={{ color: "#71717a", margin: "1px 0" }}>{edu.school} · {edu.year}</p>
          </div>
        ))}
      </section>
    ) : null,
    languages: data.languages && data.languages.length > 0 ? (
      <section style={{ marginBottom: "14px" }}>
        <h3 style={{ fontSize: "8px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "1.5px", color: accent, marginBottom: "6px" }}>Languages</h3>
        {data.languages.map((l, i) => (<p key={i} style={{ fontSize: "8.5px", color: "#52525b", margin: "2px 0" }}><strong>{l.language}</strong> — {l.proficiency}</p>))}
      </section>
    ) : null,
  };

  const rightSections: Record<string, ReactNode> = {
    summary: data.summary ? (
      <section style={{ marginBottom: "14px", background: "#ffffff", padding: "10px 12px", borderRadius: "6px", border: "1px solid #e4e4e7" }}>
        <p style={{ color: "#3f3f46", fontSize: "9.5px", margin: 0 }}>{data.summary}</p>
      </section>
    ) : null,
    experience: data.experience.length > 0 ? (
      <section style={{ marginBottom: "14px" }}>
        <h3 style={{ fontSize: "8px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "1.5px", color: accent, marginBottom: "8px" }}>Selected Experience</h3>
        {data.experience.map((exp, i) => (
          <div key={i} style={{ marginBottom: "10px", paddingLeft: "10px", borderLeft: `2px solid ${accent}` }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <p style={{ fontWeight: 700, color: tc, margin: 0 }}>{exp.role}</p>
              <span style={{ fontSize: "8px", color: "#a1a1aa" }}>{exp.period}</span>
            </div>
            <p style={{ fontSize: "8.5px", color: accent, fontWeight: 600, margin: "1px 0" }}>{exp.company}</p>
            <p style={{ color: "#52525b", fontSize: "9px", marginTop: "2px", whiteSpace: "pre-line" }}>{exp.desc}</p>
          </div>
        ))}
      </section>
    ) : null,
    projects: data.projects.length > 0 ? (
      <section style={{ marginBottom: "14px" }}>
        <h3 style={{ fontSize: "8px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "1.5px", color: accent, marginBottom: "8px" }}>Creative Portfolio Works</h3>
        {data.projects.map((p, i) => (
          <div key={i} style={{ marginBottom: "6px", background: "#ffffff", padding: "8px", borderRadius: "6px", border: "1px solid #e4e4e7" }}>
            <p style={{ fontWeight: 700, color: tc, margin: 0 }}>{p.name}</p>
            <p style={{ fontSize: "8px", color: accent, margin: "1px 0" }}>{p.tech}</p>
            <p style={{ color: "#52525b", fontSize: "8.5px", margin: 0 }}>{p.desc}</p>
          </div>
        ))}
      </section>
    ) : null,
    certifications: data.certifications && data.certifications.length > 0 ? (
      <section>
        <h3 style={{ fontSize: "8px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "1.5px", color: accent, marginBottom: "8px" }}>Certifications</h3>
        {data.certifications.map((c, i) => (<p key={i} style={{ fontSize: "8.5px", color: "#52525b", margin: "2px 0" }}>• {c.name} ({c.issuer})</p>))}
      </section>
    ) : null,
  };

  const orderedLeft = getOrderedSectionKeys(data, ["skills", "education", "languages"]);
  const orderedRight = getOrderedSectionKeys(data, ["summary", "experience", "projects", "certifications"]);

  return (
    <div style={{ background: "#fafafa", border: `1px solid ${bc}40`, fontSize: "10px", lineHeight: "1.4" }}>
      <div style={{ padding: "24px", background: "#ffffff", borderBottom: `4px solid ${accent}` }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap" }}>
          <div>
            <span style={{ fontSize: "8px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "2px", color: accent }}>PORTFOLIO RESUME</span>
            <h2 style={{ fontSize: "24px", fontWeight: 900, color: tc, margin: "2px 0 0", letterSpacing: "-0.5px" }}>{data.name || "Your Name"}</h2>
          </div>
          <div style={{ textAlign: "right", fontSize: "8.5px", color: "#71717a" }}>
            <p style={{ margin: "1px 0" }}>{[data.email, data.phone].filter(Boolean).join(" · ")}</p>
            <p style={{ margin: "1px 0" }}>{data.location}</p>
            <HeaderLinks data={data} color={accent} />
          </div>
        </div>
      </div>
      <div style={{ padding: "20px", display: "grid", gridTemplateColumns: "32% 68%", gap: "16px" }}>
        <div>{orderedLeft.map((k) => leftSections[k] ? <div key={k}>{leftSections[k]}</div> : null)}</div>
        <div>{orderedRight.map((k) => rightSections[k] ? <div key={k}>{rightSections[k]}</div> : null)}</div>
      </div>
    </div>
  );
};

/* ─── 10. ACADEMIC & RESEARCH ─── */
const AcademicResearchResume: FC<ThemeComponentProps> = ({ data, accent, textColor, borderColor }) => {
  const tc = textColor || "#111827";
  const bc = borderColor || accent;

  const sections: Record<string, ReactNode> = {
    summary: data.summary ? (
      <section style={{ marginBottom: "10px" }}>
        <h3 style={{ fontSize: "9.5px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, borderBottom: `1px solid ${bc}40`, paddingBottom: "2px", marginBottom: "4px" }}>Research Interests & Academic Summary</h3>
        <p style={{ color: "#374151", textAlign: "justify" }}>{data.summary}</p>
      </section>
    ) : null,
    education: data.education.length > 0 ? (
      <section style={{ marginBottom: "10px" }}>
        <h3 style={{ fontSize: "9.5px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, borderBottom: `1px solid ${bc}40`, paddingBottom: "2px", marginBottom: "4px" }}>Education & Academic Qualifications</h3>
        {data.education.map((edu, i) => (
          <div key={i} style={{ marginBottom: "4px" }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ fontWeight: 700, color: tc }}>{edu.degree}</span><span style={{ color: "#6b7280" }}>{edu.year}</span></div>
            <p style={{ color: "#4b5563", margin: "1px 0" }}>{edu.school}</p>
          </div>
        ))}
      </section>
    ) : null,
    experience: data.experience.length > 0 ? (
      <section style={{ marginBottom: "10px" }}>
        <h3 style={{ fontSize: "9.5px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, borderBottom: `1px solid ${bc}40`, paddingBottom: "2px", marginBottom: "4px" }}>Research Appointments & Academic Experience</h3>
        {data.experience.map((exp, i) => (
          <div key={i} style={{ marginBottom: "8px" }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ fontWeight: 700, color: tc }}>{exp.role}</span><span style={{ color: "#6b7280" }}>{exp.period}</span></div>
            <p style={{ fontStyle: "italic", color: accent, margin: "1px 0" }}>{exp.company}</p>
            <p style={{ color: "#374151", margin: 0, whiteSpace: "pre-line" }}>{exp.desc}</p>
          </div>
        ))}
      </section>
    ) : null,
    projects: data.projects.length > 0 ? (
      <section style={{ marginBottom: "10px" }}>
        <h3 style={{ fontSize: "9.5px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, borderBottom: `1px solid ${bc}40`, paddingBottom: "2px", marginBottom: "4px" }}>Publications & Funded Research Projects</h3>
        {data.projects.map((p, i) => (
          <div key={i} style={{ marginBottom: "6px" }}><p style={{ fontWeight: 700, color: tc, margin: 0 }}>{p.name} {p.tech ? `[${p.tech}]` : ""}</p><p style={{ color: "#4b5563", margin: "1px 0" }}>{p.desc}</p></div>
        ))}
      </section>
    ) : null,
    skills: data.skills ? (
      <section style={{ marginBottom: "10px" }}>
        <h3 style={{ fontSize: "9.5px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, borderBottom: `1px solid ${bc}40`, paddingBottom: "2px", marginBottom: "4px" }}>Methodologies, Instruments & Technical Skills</h3>
        <p style={{ color: "#374151" }}>{data.skills}</p>
      </section>
    ) : null,
    certifications: data.certifications && data.certifications.length > 0 ? (
      <section style={{ marginBottom: "10px" }}>
        <h3 style={{ fontSize: "9.5px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, borderBottom: `1px solid ${bc}40`, paddingBottom: "2px", marginBottom: "4px" }}>Honors, Fellowships & Certifications</h3>
        {data.certifications.map((c, i) => (<p key={i} style={{ margin: "2px 0", color: "#374151" }}>{c.name} — {c.issuer} {c.year ? `(${c.year})` : ""}</p>))}
      </section>
    ) : null,
    languages: data.languages && data.languages.length > 0 ? (
      <section>
        <h3 style={{ fontSize: "9.5px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: accent, borderBottom: `1px solid ${bc}40`, paddingBottom: "2px", marginBottom: "4px" }}>Languages</h3>
        <p style={{ margin: "2px 0", color: "#374151" }}>{data.languages.map((l) => `${l.language} (${l.proficiency})`).join(" • ")}</p>
      </section>
    ) : null,
  };

  const orderedKeys = getOrderedSectionKeys(data, ["summary", "education", "experience", "projects", "skills", "certifications", "languages"]);

  return (
    <div style={{ background: "#ffffff", border: `1px solid ${bc}30`, padding: "26px", fontSize: "9.5px", lineHeight: "1.5", fontFamily: "'Times New Roman', Times, serif" }}>
      <header style={{ textAlign: "center", borderBottom: `1.5px solid ${bc}`, paddingBottom: "10px", marginBottom: "12px" }}>
        <h2 style={{ fontSize: "20px", fontWeight: 700, color: tc, margin: 0 }}>{data.name || "Your Name"}</h2>
        <p style={{ fontSize: "9px", color: "#4b5563", marginTop: "3px" }}>{[data.email, data.phone, data.location].filter(Boolean).join("  •  ")}</p>
        <HeaderLinks data={data} color="#4b5563" />
      </header>
      {orderedKeys.map((key) => sections[key] ? <div key={key}>{sections[key]}</div> : null)}
    </div>
  );
};

/* ─── Compact and Technical aliases ─── */
const CompactResume: FC<ThemeComponentProps> = (props) => <FinanceAccountingResume {...props} />;
const TechnicalResume: FC<ThemeComponentProps> = (props) => <CreativeDesignResume {...props} />;
const MLEngineerResume: FC<ThemeComponentProps> = (props) => <DataScientistResume {...props} />;
const DevOpsResume: FC<ThemeComponentProps> = (props) => <SoftwareEngineerResume {...props} />;

const themeMap: Record<ResumeTheme, FC<ThemeComponentProps>> = {
  classic: ClassicResume,
  modern: ModernResume,
  "software-engineer": SoftwareEngineerResume,
  "data-scientist": DataScientistResume,
  "marketing-sales": MarketingSalesResume,
  "finance-accounting": FinanceAccountingResume,
  fresher: FresherResume,
  "creative-design": CreativeDesignResume,
  "management-executive": ExperiencedResume,
  "academic-research": AcademicResearchResume,
  // Backwards-compatible aliases
  experienced: ExperiencedResume,
  compact: CompactResume,
  technical: TechnicalResume,
  "ml-engineer": MLEngineerResume,
  devops: DevOpsResume,
};

export const ResumeThemePreview = ({
  data,
  theme,
  accent,
  textColor,
  borderColor,
  fontSize,
  fontFamily,
}: {
  data: ResumeData;
  theme: ResumeTheme;
  accent: string;
  textColor?: string;
  borderColor?: string;
  fontSize?: number;
  fontFamily?: string;
}) => {
  const SelectedTheme = themeMap[theme] ?? ClassicResume;
  const wrapperStyle: React.CSSProperties = {};
  if (fontSize) wrapperStyle.zoom = fontSize / 10;
  if (fontFamily) wrapperStyle.fontFamily = fontFamily;
  return (
    <div style={wrapperStyle}>
      <SelectedTheme data={data} accent={accent} textColor={textColor} borderColor={borderColor} />
    </div>
  );
};
