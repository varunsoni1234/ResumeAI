import type { FC, ReactNode } from "react";
import type { ResumeData, ResumeTheme } from "./types";

type ThemeComponentProps = {
  data: ResumeData;
  accent: string;
  textColor?: string;
  borderColor?: string;
  scale: number;
  fontFamily?: string;
};

const SANS_STACK = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif";
const SERIF_STACK = "'Georgia', 'Times New Roman', serif";
const A4_MIN_HEIGHT_PX = 842; // 72 DPI A4 height matching 595px width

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

  for (const k of availableKeys) {
    if (!set.has(k) && isSectionVisible(data, k)) {
      result.push(k);
    }
  }

  return result;
};

const getSkills = (skills: string) =>
  skills.split(",").map((s) => s.trim()).filter(Boolean);

const sz = (px: number, scale: number) => {
  const readable = px < 12 ? Math.max(9.5, px * 1.08) : px;
  return `${(readable * scale).toFixed(2)}px`;
};

const appendExtraSections = (
  data: ResumeData,
  sectionsMap: Record<string, React.ReactNode>,
  baseKeys: string[],
  renderHeading: (title: string) => React.ReactNode,
  tc: string,
  scale: number,
  spacingBottom = "12px",
): string[] => {
  const keys = [...baseKeys];
  if (data.achievements && data.achievements.length > 0 && !sectionsMap.achievements) {
    sectionsMap.achievements = (
      <section data-resume-block style={{ marginBottom: spacingBottom }}>
        {renderHeading("Achievements & Awards")}
        {data.achievements.map((item, i) => (
          <div key={i} style={{ marginBottom: "5px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "8px" }}>
              <strong style={{ color: tc }}>{item.title}</strong>
              {item.year ? (
                <span style={{ color: "#64748b", fontSize: sz(8.8, scale), whiteSpace: "nowrap" }}>{item.year}</span>
              ) : null}
            </div>
            {item.issuer ? (
              <div style={{ color: "#475569", fontSize: sz(9, scale), fontStyle: "italic" }}>{item.issuer}</div>
            ) : null}
            {item.desc ? (
              <div style={{ marginTop: "2px" }}>
                <BulletLines text={item.desc} fontSize={sz(9.4, scale)} color={tc} />
              </div>
            ) : null}
          </div>
        ))}
      </section>
    );
    keys.push("achievements");
  }

  for (const cs of data.customSections || []) {
    if (!cs.title?.trim() && !cs.content?.trim()) continue;
    const key = `custom:${cs.id}`;
    sectionsMap[key] = (
      <section data-resume-block style={{ marginBottom: spacingBottom }}>
        {renderHeading(cs.title || "Additional Section")}
        {cs.content ? (
          <BulletLines text={cs.content} fontSize={sz(9.4, scale)} color={tc} />
        ) : null}
      </section>
    );
    keys.push(key);
  }

  return getOrderedSectionKeys(data, keys);
};

const BulletLines = ({
  text,
  color = "#334155",
  fontSize,
}: {
  text?: string;
  color?: string;
  fontSize: string;
}) => {
  if (!text?.trim()) return null;
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  return (
    <div style={{ marginTop: "4px" }}>
      {lines.map((line, idx) => {
        const hasBullet = /^[•\-*▸]/.test(line);
        const clean = line.replace(/^[•\-*▸]\s*/, "");
        return (
          <p
            key={idx}
            style={{
              margin: "3px 0 0",
              color,
              fontSize,
              lineHeight: 1.5,
              paddingLeft: hasBullet || lines.length > 1 ? "11px" : "0px",
              textIndent: hasBullet || lines.length > 1 ? "-11px" : "0px",
              wordSpacing: "normal",
              letterSpacing: "normal",
            }}
          >
            {hasBullet || lines.length > 1 ? `• ${clean}` : clean}
          </p>
        );
      })}
    </div>
  );
};

const HeaderLinks = ({
  data,
  color,
  align = "left",
  fontSize = "9px",
}: {
  data: ResumeData;
  color?: string;
  align?: "left" | "center" | "right";
  fontSize?: string;
}) => {
  const links = [data.linkedin, data.github, data.portfolio, data.website].filter(Boolean);
  if (links.length === 0) return null;
  const justify =
    align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start";
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        justifyContent: justify,
        gap: "4px 12px",
        marginTop: "4px",
        fontSize,
        color: color || "#475569",
      }}
    >
      {links.map((link) => (
        <span key={link} style={{ overflowWrap: "anywhere", wordBreak: "break-word" }}>
          {link.replace(/^https?:\/\/(www\.)?/, "")}
        </span>
      ))}
    </div>
  );
};

/* ─── 1. CLASSIC (Executive Classic) ─── */
const ClassicResume: FC<ThemeComponentProps> = ({ data, accent, textColor, borderColor, scale, fontFamily }) => {
  const tc = textColor || "#111827";
  const bc = borderColor || accent;

  const headingStyle: React.CSSProperties = {
    fontSize: sz(10, scale),
    fontWeight: 700,
    color: accent,
    textTransform: "uppercase",
    letterSpacing: "1.2px",
    borderBottom: `1px solid ${bc}45`,
    paddingBottom: "3px",
    marginBottom: "7px",
  };

  const sections: Record<string, ReactNode> = {
    summary: data.summary ? (
      <section data-resume-block style={{ marginTop: "13px" }}>
        <h3 style={headingStyle}>Professional Summary</h3>
        <p style={{ color: "#374151", margin: 0, lineHeight: 1.55 }}>{data.summary}</p>
      </section>
    ) : null,
    experience: data.experience.length > 0 ? (
      <section style={{ marginTop: "13px" }}>
        <h3 data-resume-block style={headingStyle}>Work Experience</h3>
        {data.experience.map((exp, i) => (
          <div key={i} data-resume-block style={{ marginBottom: "10px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "8px" }}>
              <div>
                <span style={{ fontWeight: 700, color: tc, fontSize: sz(11, scale) }}>{exp.role}</span>
                {exp.company && (
                  <span style={{ color: "#4b5563", fontSize: sz(10, scale) }}> — {exp.company}</span>
                )}
              </div>
              <span style={{ color: "#6b7280", fontSize: sz(9, scale), whiteSpace: "nowrap" }}>{exp.period}</span>
            </div>
            <BulletLines text={exp.desc} color="#374151" fontSize={sz(9.8, scale)} />
          </div>
        ))}
      </section>
    ) : null,
    education: data.education.length > 0 ? (
      <section data-resume-block style={{ marginTop: "13px" }}>
        <h3 style={headingStyle}>Education</h3>
        {data.education.map((edu, i) => (
          <div key={i} style={{ display: "flex", justifyContent: "space-between", marginBottom: "5px" }}>
            <span style={{ color: "#374151" }}>
              <strong style={{ color: tc }}>{edu.degree}</strong>
              {edu.school ? ` — ${edu.school}` : ""}
            </span>
            <span style={{ color: "#6b7280", fontSize: sz(9, scale), whiteSpace: "nowrap" }}>{edu.year}</span>
          </div>
        ))}
      </section>
    ) : null,
    skills: data.skills ? (
      <section data-resume-block style={{ marginTop: "13px" }}>
        <h3 style={headingStyle}>Core Skills</h3>
        <p style={{ color: "#374151", margin: 0, lineHeight: 1.55 }}>{data.skills}</p>
      </section>
    ) : null,
    projects: data.projects.length > 0 ? (
      <section style={{ marginTop: "13px" }}>
        <h3 data-resume-block style={headingStyle}>Projects</h3>
        {data.projects.map((p, i) => (
          <div key={i} data-resume-block style={{ marginBottom: "9px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
              <span style={{ fontWeight: 700, color: tc, fontSize: sz(10.5, scale) }}>{p.name}</span>
              {p.tech && <span style={{ fontSize: sz(8.8, scale), color: "#6b7280" }}>{p.tech}</span>}
            </div>
            <BulletLines text={p.desc} color="#374151" fontSize={sz(9.7, scale)} />
          </div>
        ))}
      </section>
    ) : null,
    certifications: data.certifications && data.certifications.length > 0 ? (
      <section data-resume-block style={{ marginTop: "13px" }}>
        <h3 style={headingStyle}>Certifications</h3>
        {data.certifications.map((c, i) => (
          <p key={i} style={{ color: "#374151", margin: "4px 0" }}>
            <strong style={{ color: tc }}>{c.name}</strong>
            {c.issuer ? ` — ${c.issuer}` : ""} {c.year ? `(${c.year})` : ""}
          </p>
        ))}
      </section>
    ) : null,
    languages: data.languages && data.languages.length > 0 ? (
      <section data-resume-block style={{ marginTop: "13px" }}>
        <h3 style={headingStyle}>Languages</h3>
        <p style={{ color: "#374151", margin: 0 }}>
          {data.languages.map((l) => `${l.language} (${l.proficiency})`).join(" • ")}
        </p>
      </section>
    ) : null,
  };

  const orderedKeys = appendExtraSections(
    data,
    sections,
    [
      "summary",
      "experience",
      "skills",
      "projects",
      "education",
      "certifications",
      "languages",
    ],
    (title) => <h3 style={headingStyle}>{title}</h3>,
    tc,
    scale,
  );

  return (
    <div
      style={{
        fontFamily: fontFamily || SERIF_STACK,
        background: "#ffffff",
        color: tc,
        padding: "30px 34px",
        fontSize: sz(10.3, scale),
        lineHeight: 1.5,
        minHeight: `${A4_MIN_HEIGHT_PX}px`,
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <header data-resume-block style={{ textAlign: "center", paddingBottom: "12px", borderBottom: `2px solid ${bc}` }}>
        <h2 style={{ fontSize: sz(22, scale), fontWeight: 700, color: tc, margin: 0, letterSpacing: "0.4px" }}>
          {data.name || "Your Name"}
        </h2>
        {data.targetJobTitle && (
          <p style={{ fontSize: sz(10.5, scale), fontWeight: 600, color: accent, margin: "3px 0 0" }}>
            {data.targetJobTitle}
          </p>
        )}
        <p style={{ color: "#4b5563", fontSize: sz(9.5, scale), margin: "5px 0 0" }}>
          {[data.email, data.phone, data.location].filter(Boolean).join("  •  ")}
        </p>
        <HeaderLinks data={data} align="center" fontSize={sz(9, scale)} />
      </header>
      <div style={{ flex: 1 }}>
        {orderedKeys.map((key) => (sections[key] ? <div key={key}>{sections[key]}</div> : null))}
      </div>
    </div>
  );
};

/* ─── 2. MODERN CORPORATE ─── */
const ModernResume: FC<ThemeComponentProps> = ({ data, accent, textColor, borderColor, scale, fontFamily }) => {
  const tc = textColor || "#0f172a";
  const bc = borderColor || accent;

  const asideHeading: React.CSSProperties = {
    fontSize: sz(9.2, scale),
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "1.1px",
    borderBottom: "1px solid rgba(255,255,255,0.3)",
    paddingBottom: "4px",
    margin: "0 0 8px 0",
    lineHeight: 1.3,
  };

  const mainHeading: React.CSSProperties = {
    fontSize: sz(10, scale),
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "1.1px",
    color: accent,
    borderBottom: `1.5px solid ${bc}35`,
    paddingBottom: "4px",
    margin: "0 0 8px 0",
    lineHeight: 1.35,
    display: "block",
  };

  const asideSections: Record<string, ReactNode> = {
    skills: data.skills ? (
      <div data-resume-block style={{ marginTop: "16px" }}>
        <h3 style={asideHeading}>Core Competencies</h3>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "5px" }}>
          {getSkills(data.skills).map((s) => (
            <span
              key={s}
              style={{
                fontSize: sz(8.6, scale),
                padding: "3px 7px",
                borderRadius: "4px",
                background: "rgba(255,255,255,0.16)",
                color: "#ffffff",
              }}
            >
              {s}
            </span>
          ))}
        </div>
      </div>
    ) : null,
    education: data.education.length > 0 ? (
      <div data-resume-block style={{ marginTop: "16px" }}>
        <h3 style={asideHeading}>Education</h3>
        {data.education.map((edu, i) => (
          <div key={i} style={{ marginBottom: "9px", fontSize: sz(9, scale), opacity: 0.96 }}>
            <p style={{ fontWeight: 700, margin: 0 }}>{edu.degree}</p>
            <p style={{ margin: "2px 0", opacity: 0.9 }}>{edu.school}</p>
            <p style={{ margin: 0, opacity: 0.8, fontSize: sz(8.4, scale) }}>{edu.year}</p>
          </div>
        ))}
      </div>
    ) : null,
    certifications: data.certifications && data.certifications.length > 0 ? (
      <div data-resume-block style={{ marginTop: "16px" }}>
        <h3 style={asideHeading}>Certifications</h3>
        {data.certifications.map((c, i) => (
          <p key={i} style={{ fontSize: sz(8.8, scale), opacity: 0.94, margin: "4px 0" }}>
            <strong>{c.name}</strong>
            {c.issuer ? ` — ${c.issuer}` : ""}
          </p>
        ))}
      </div>
    ) : null,
    languages: data.languages && data.languages.length > 0 ? (
      <div data-resume-block style={{ marginTop: "16px" }}>
        <h3 style={asideHeading}>Languages</h3>
        {data.languages.map((l, i) => (
          <p key={i} style={{ fontSize: sz(8.8, scale), opacity: 0.94, margin: "3px 0" }}>
            {l.language} — {l.proficiency}
          </p>
        ))}
      </div>
    ) : null,
  };

  const mainSections: Record<string, ReactNode> = {
    summary: data.summary ? (
      <section data-resume-block style={{ marginBottom: "2px" }}>
        <h3 style={mainHeading}>Executive Profile</h3>
        <p
          style={{
            color: "#334155",
            fontSize: sz(9.8, scale),
            margin: 0,
            lineHeight: 1.58,
            whiteSpace: "pre-line",
            overflowWrap: "break-word",
          }}
        >
          {data.summary}
        </p>
      </section>
    ) : null,
    experience: data.experience.length > 0 ? (
      <section style={{ marginBottom: "2px" }}>
        <h3 data-resume-block style={mainHeading}>Professional Experience</h3>
        {data.experience.map((exp, i) => (
          <div key={i} data-resume-block style={{ marginBottom: "11px", paddingLeft: "10px", borderLeft: `2.5px solid ${bc}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "8px" }}>
              <p style={{ fontWeight: 700, color: tc, margin: 0, fontSize: sz(10.8, scale) }}>{exp.role}</p>
              <span style={{ fontSize: sz(8.6, scale), color: "#64748b", whiteSpace: "nowrap" }}>{exp.period}</span>
            </div>
            <p style={{ fontSize: sz(9.4, scale), fontWeight: 600, color: accent, margin: "2px 0" }}>{exp.company}</p>
            <BulletLines text={exp.desc} color="#334155" fontSize={sz(9.6, scale)} />
          </div>
        ))}
      </section>
    ) : null,
    projects: data.projects.length > 0 ? (
      <section style={{ marginBottom: "2px" }}>
        <h3 data-resume-block style={mainHeading}>Key Initiatives & Projects</h3>
        {data.projects.map((p, i) => (
          <div key={i} data-resume-block style={{ marginBottom: "9px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
              <span style={{ fontWeight: 700, color: tc, fontSize: sz(10.3, scale) }}>{p.name}</span>
              {p.tech && <span style={{ fontSize: sz(8.4, scale), color: "#64748b", textAlign: "right", flexShrink: 0 }}>{p.tech}</span>}
            </div>
            <BulletLines text={p.desc} color="#334155" fontSize={sz(9.5, scale)} />
          </div>
        ))}
      </section>
    ) : null,
  };

  const orderedAside = getOrderedSectionKeys(data, ["skills", "education", "certifications", "languages"]);
  const orderedMain = appendExtraSections(
    data,
    mainSections,
    ["summary", "experience", "projects"],
    (title) => <h3 data-resume-block style={mainHeading}>{title}</h3>,
    tc,
    scale,
    "2px",
  );

  return (
    <div
      style={{
        background: "#ffffff",
        fontSize: sz(10.2, scale),
        lineHeight: 1.5,
        fontFamily: fontFamily || SANS_STACK,
        minHeight: `${A4_MIN_HEIGHT_PX}px`,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div style={{ display: "grid", gridTemplateColumns: "35% 65%", flex: 1, alignItems: "stretch" }}>
        <aside
          style={{
            backgroundColor: accent,
            padding: "26px 20px",
            color: "#ffffff",
            minWidth: 0,
            overflowWrap: "break-word",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div data-resume-block>
            <h2 style={{ fontSize: sz(20, scale), fontWeight: 700, color: "#ffffff", margin: 0, lineHeight: 1.2 }}>
              {data.name || "Your Name"}
            </h2>
            {data.targetJobTitle && (
              <p style={{ fontSize: sz(10, scale), color: "rgba(255,255,255,0.9)", margin: "4px 0 0", fontWeight: 500 }}>
                {data.targetJobTitle}
              </p>
            )}
            <div style={{ marginTop: "11px", fontSize: sz(8.8, scale), opacity: 0.94, lineHeight: 1.55 }}>
              {data.email && <p style={{ margin: "2px 0", wordBreak: "break-word" }}>{data.email}</p>}
              {data.phone && <p style={{ margin: "2px 0" }}>{data.phone}</p>}
              {data.location && <p style={{ margin: "2px 0" }}>{data.location}</p>}
            </div>
            <HeaderLinks data={data} color="rgba(255,255,255,0.88)" fontSize={sz(8.4, scale)} />
          </div>
          {orderedAside.map((key) => (asideSections[key] ? <div key={key}>{asideSections[key]}</div> : null))}
        </aside>
        <main
          style={{
            padding: "26px 26px",
            color: tc,
            minWidth: 0,
            overflowWrap: "break-word",
            display: "flex",
            flexDirection: "column",
            gap: "16px",
          }}
        >
          {orderedMain.map((key) => (mainSections[key] ? <div key={key} style={{ minWidth: 0 }}>{mainSections[key]}</div> : null))}
        </main>
      </div>
    </div>
  );
};

/* ─── 3. FRESHER / ENTRY-LEVEL ─── */
const FresherResume: FC<ThemeComponentProps> = ({ data, accent, textColor, borderColor, scale, fontFamily }) => {
  const tc = textColor || "#0f172a";
  const bc = borderColor || accent;

  const heading: React.CSSProperties = {
    fontSize: sz(9.8, scale),
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "1.1px",
    color: accent,
    borderBottom: `1.5px solid ${bc}35`,
    paddingBottom: "3px",
    marginBottom: "7px",
  };

  const sections: Record<string, ReactNode> = {
    summary: data.summary ? (
      <section data-resume-block style={{ marginBottom: "13px" }}>
        <h3 style={heading}>Career Objective</h3>
        <p style={{ color: "#334155", margin: 0, lineHeight: 1.55 }}>{data.summary}</p>
      </section>
    ) : null,
    education: data.education.length > 0 ? (
      <section data-resume-block style={{ marginBottom: "13px" }}>
        <h3 style={heading}>Education</h3>
        {data.education.map((edu, i) => (
          <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "6px" }}>
            <div>
              <p style={{ fontWeight: 700, color: tc, margin: 0 }}>{edu.degree}</p>
              <p style={{ color: "#475569", margin: "2px 0", fontSize: sz(9.4, scale) }}>{edu.school}</p>
            </div>
            <span style={{ fontSize: sz(8.8, scale), color: "#64748b", whiteSpace: "nowrap" }}>{edu.year}</span>
          </div>
        ))}
      </section>
    ) : null,
    skills: data.skills ? (
      <section data-resume-block style={{ marginBottom: "13px" }}>
        <h3 style={heading}>Technical Skills</h3>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "5px" }}>
          {getSkills(data.skills).map((s) => (
            <span
              key={s}
              style={{
                fontSize: sz(8.8, scale),
                padding: "3px 8px",
                borderRadius: "4px",
                background: `${accent}12`,
                color: tc,
                border: `1px solid ${accent}35`,
                fontWeight: 500,
              }}
            >
              {s}
            </span>
          ))}
        </div>
      </section>
    ) : null,
    projects: data.projects.length > 0 ? (
      <section style={{ marginBottom: "13px" }}>
        <h3 data-resume-block style={heading}>Academic & Personal Projects</h3>
        {data.projects.map((p, i) => (
          <div key={i} data-resume-block style={{ marginBottom: "9px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
              <span style={{ fontWeight: 700, color: tc, fontSize: sz(10.3, scale) }}>{p.name}</span>
              {p.tech && <span style={{ fontSize: sz(8.6, scale), color: accent, fontWeight: 500 }}>{p.tech}</span>}
            </div>
            <BulletLines text={p.desc} color="#334155" fontSize={sz(9.6, scale)} />
          </div>
        ))}
      </section>
    ) : null,
    experience: data.experience.length > 0 ? (
      <section style={{ marginBottom: "13px" }}>
        <h3 data-resume-block style={heading}>Internships & Experience</h3>
        {data.experience.map((exp, i) => (
          <div key={i} data-resume-block style={{ marginBottom: "9px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
              <span style={{ fontWeight: 700, color: tc, fontSize: sz(10.3, scale) }}>
                {exp.role} {exp.company ? `— ${exp.company}` : ""}
              </span>
              <span style={{ fontSize: sz(8.8, scale), color: "#64748b", whiteSpace: "nowrap" }}>{exp.period}</span>
            </div>
            <BulletLines text={exp.desc} color="#334155" fontSize={sz(9.6, scale)} />
          </div>
        ))}
      </section>
    ) : null,
    certifications: data.certifications && data.certifications.length > 0 ? (
      <section data-resume-block style={{ marginBottom: "13px" }}>
        <h3 style={heading}>Certifications</h3>
        {data.certifications.map((c, i) => (
          <p key={i} style={{ margin: "4px 0", color: "#334155" }}>
            <strong style={{ color: tc }}>{c.name}</strong>
            {c.issuer ? ` — ${c.issuer}` : ""} {c.year ? `(${c.year})` : ""}
          </p>
        ))}
      </section>
    ) : null,
    languages: data.languages && data.languages.length > 0 ? (
      <section data-resume-block>
        <h3 style={heading}>Languages</h3>
        <p style={{ margin: 0, color: "#334155" }}>
          {data.languages.map((l) => `${l.language} (${l.proficiency})`).join(" • ")}
        </p>
      </section>
    ) : null,
  };

  const orderedKeys = appendExtraSections(
    data,
    sections,
    [
      "summary",
      "education",
      "skills",
      "projects",
      "experience",
      "certifications",
      "languages",
    ],
    (title) => <h3 style={heading}>{title}</h3>,
    tc,
    scale,
    "13px",
  );

  return (
    <div
      style={{
        background: "#ffffff",
        fontSize: sz(10.2, scale),
        lineHeight: 1.5,
        fontFamily: fontFamily || SANS_STACK,
        minHeight: `${A4_MIN_HEIGHT_PX}px`,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <header data-resume-block style={{ backgroundColor: accent, padding: "24px 28px", color: "#ffffff" }}>
        <h2 style={{ fontSize: sz(22, scale), fontWeight: 700, color: "#ffffff", margin: 0 }}>
          {data.name || "Your Name"}
        </h2>
        {data.targetJobTitle && (
          <p style={{ fontSize: sz(10.4, scale), opacity: 0.94, margin: "3px 0 0", fontWeight: 500 }}>
            {data.targetJobTitle}
          </p>
        )}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px", marginTop: "7px", fontSize: sz(9.2, scale), opacity: 0.92 }}>
          {data.email && <span>{data.email}</span>}
          {data.phone && <span>{data.phone}</span>}
          {data.location && <span>{data.location}</span>}
        </div>
        <HeaderLinks data={data} color="rgba(255,255,255,0.9)" fontSize={sz(8.6, scale)} />
      </header>
      <div style={{ padding: "24px 28px", color: tc, flex: 1 }}>
        {orderedKeys.map((k) => (sections[k] ? <div key={k}>{sections[k]}</div> : null))}
      </div>
    </div>
  );
};

/* ─── 4. MANAGEMENT & EXECUTIVE ─── */
const ExperiencedResume: FC<ThemeComponentProps> = ({ data, accent, textColor, borderColor, scale, fontFamily }) => {
  const tc = textColor || "#0f172a";
  const bc = borderColor || accent;

  const heading: React.CSSProperties = {
    fontSize: sz(9.8, scale),
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "1.6px",
    color: accent,
    marginBottom: "8px",
    borderBottom: `1px solid ${bc}35`,
    paddingBottom: "3px",
  };

  const sections: Record<string, ReactNode> = {
    summary: data.summary ? (
      <section data-resume-block style={{ marginTop: "14px" }}>
        <h3 style={heading}>Executive Summary</h3>
        <p style={{ color: "#334155", margin: 0, lineHeight: 1.55 }}>{data.summary}</p>
      </section>
    ) : null,
    experience: data.experience.length > 0 ? (
      <section style={{ marginTop: "14px" }}>
        <h3 data-resume-block style={heading}>Leadership & Career History</h3>
        <div style={{ paddingLeft: "14px", borderLeft: `2px solid ${bc}45` }}>
          {data.experience.map((exp, i) => (
            <div key={i} data-resume-block style={{ position: "relative", marginBottom: "11px" }}>
              <span
                style={{
                  position: "absolute",
                  left: "-19px",
                  top: "5px",
                  height: "8px",
                  width: "8px",
                  borderRadius: "50%",
                  backgroundColor: accent,
                }}
              />
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "8px" }}>
                <p style={{ fontWeight: 700, color: tc, margin: 0, fontSize: sz(10.8, scale) }}>{exp.role}</p>
                <span style={{ fontSize: sz(8.8, scale), color: "#64748b", whiteSpace: "nowrap" }}>{exp.period}</span>
              </div>
              <p style={{ fontSize: sz(9.4, scale), color: accent, fontWeight: 600, margin: "2px 0" }}>{exp.company}</p>
              <BulletLines text={exp.desc} color="#334155" fontSize={sz(9.6, scale)} />
            </div>
          ))}
        </div>
      </section>
    ) : null,
    skills: data.skills ? (
      <section data-resume-block style={{ marginTop: "14px" }}>
        <h3 style={heading}>Core Competencies</h3>
        <p style={{ color: "#334155", margin: 0, lineHeight: 1.55 }}>{data.skills}</p>
      </section>
    ) : null,
    education: data.education.length > 0 ? (
      <section data-resume-block style={{ marginTop: "14px" }}>
        <h3 style={heading}>Education</h3>
        {data.education.map((edu, i) => (
          <div key={i} style={{ display: "flex", justifyContent: "space-between", marginBottom: "5px" }}>
            <span style={{ color: "#334155" }}>
              <strong style={{ color: tc }}>{edu.degree}</strong> — {edu.school}
            </span>
            <span style={{ fontSize: sz(8.8, scale), color: "#64748b" }}>{edu.year}</span>
          </div>
        ))}
      </section>
    ) : null,
    projects: data.projects.length > 0 ? (
      <section style={{ marginTop: "14px" }}>
        <h3 data-resume-block style={heading}>Strategic Initiatives</h3>
        {data.projects.map((p, i) => (
          <div key={i} data-resume-block style={{ marginBottom: "8px" }}>
            <p style={{ fontWeight: 700, color: tc, margin: 0 }}>
              {p.name} {p.tech ? <span style={{ fontSize: sz(8.6, scale), fontWeight: 400, color: "#64748b" }}>({p.tech})</span> : null}
            </p>
            <BulletLines text={p.desc} color="#334155" fontSize={sz(9.5, scale)} />
          </div>
        ))}
      </section>
    ) : null,
    certifications: data.certifications && data.certifications.length > 0 ? (
      <section data-resume-block style={{ marginTop: "14px" }}>
        <h3 style={heading}>Board & Professional Credentials</h3>
        {data.certifications.map((c, i) => (
          <p key={i} style={{ color: "#334155", margin: "3px 0" }}>
            <strong>{c.name}</strong> — {c.issuer} {c.year ? `(${c.year})` : ""}
          </p>
        ))}
      </section>
    ) : null,
    languages: data.languages && data.languages.length > 0 ? (
      <section data-resume-block style={{ marginTop: "14px" }}>
        <h3 style={heading}>Languages</h3>
        <p style={{ color: "#334155", margin: 0 }}>
          {data.languages.map((l) => `${l.language} (${l.proficiency})`).join(" • ")}
        </p>
      </section>
    ) : null,
  };

  const orderedKeys = appendExtraSections(
    data,
    sections,
    [
      "summary",
      "experience",
      "skills",
      "projects",
      "education",
      "certifications",
      "languages",
    ],
    (title) => <h3 style={heading}>{title}</h3>,
    tc,
    scale,
    "14px",
  );

  return (
    <div
      style={{
        background: "#ffffff",
        color: tc,
        padding: "28px 32px",
        fontSize: sz(10.2, scale),
        lineHeight: 1.5,
        fontFamily: fontFamily || SANS_STACK,
        minHeight: `${A4_MIN_HEIGHT_PX}px`,
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <header data-resume-block style={{ paddingBottom: "13px", borderBottom: `3px solid ${bc}` }}>
        <h2 style={{ fontSize: sz(23, scale), fontWeight: 700, color: accent, margin: 0 }}>{data.name || "Your Name"}</h2>
        {data.targetJobTitle && (
          <p style={{ fontSize: sz(10.8, scale), fontWeight: 600, color: tc, margin: "3px 0 0" }}>
            {data.targetJobTitle}
          </p>
        )}
        <p style={{ fontSize: sz(9.2, scale), color: "#475569", margin: "5px 0 0" }}>
          {[data.email, data.phone, data.location].filter(Boolean).join("  •  ")}
        </p>
        <HeaderLinks data={data} color="#475569" fontSize={sz(8.8, scale)} />
      </header>
      <div style={{ flex: 1 }}>
        {orderedKeys.map((key) => (sections[key] ? <div key={key}>{sections[key]}</div> : null))}
      </div>
    </div>
  );
};

/* ─── 5. SOFTWARE ENGINEER / IT ─── */
const SoftwareEngineerResume: FC<ThemeComponentProps> = ({ data, accent, textColor, borderColor, scale, fontFamily }) => {
  const tc = textColor || "#0f172a";
  const bc = borderColor || accent;

  const sideHeading: React.CSSProperties = {
    fontSize: sz(9, scale),
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "1.1px",
    color: accent,
    borderBottom: `1px solid ${bc}30`,
    paddingBottom: "3px",
    marginBottom: "8px",
  };

  const mainHeading: React.CSSProperties = {
    fontSize: sz(9.8, scale),
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "1.1px",
    color: accent,
    borderBottom: `1.5px solid ${bc}30`,
    paddingBottom: "3px",
    marginBottom: "8px",
  };

  const leftSections: Record<string, ReactNode> = {
    skills: data.skills ? (
      <div data-resume-block style={{ marginBottom: "16px" }}>
        <h3 style={sideHeading}>Tech Stack</h3>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "5px" }}>
          {getSkills(data.skills).map((s) => (
            <span
              key={s}
              style={{
                fontSize: sz(8.5, scale),
                padding: "3px 7px",
                borderRadius: "4px",
                background: `${accent}12`,
                color: accent,
                border: `1px solid ${accent}30`,
                fontWeight: 500,
              }}
            >
              {s}
            </span>
          ))}
        </div>
      </div>
    ) : null,
    education: data.education.length > 0 ? (
      <div data-resume-block style={{ marginBottom: "16px" }}>
        <h3 style={sideHeading}>Education</h3>
        {data.education.map((edu, i) => (
          <div key={i} style={{ marginBottom: "9px", fontSize: sz(9, scale) }}>
            <p style={{ fontWeight: 700, color: tc, margin: 0 }}>{edu.degree}</p>
            <p style={{ color: "#475569", margin: "2px 0" }}>{edu.school}</p>
            <p style={{ color: "#64748b", margin: 0, fontSize: sz(8.3, scale) }}>{edu.year}</p>
          </div>
        ))}
      </div>
    ) : null,
    certifications: data.certifications && data.certifications.length > 0 ? (
      <div data-resume-block style={{ marginBottom: "16px" }}>
        <h3 style={sideHeading}>Certifications</h3>
        {data.certifications.map((c, i) => (
          <div key={i} style={{ fontSize: sz(8.8, scale), color: "#475569", marginBottom: "6px" }}>
            <p style={{ fontWeight: 700, color: tc, margin: 0 }}>{c.name}</p>
            {(c.issuer || c.year) && (
              <p style={{ margin: "1px 0 0", fontSize: sz(8.2, scale) }}>
                {[c.issuer, c.year].filter(Boolean).join(" • ")}
              </p>
            )}
          </div>
        ))}
      </div>
    ) : null,
    languages: data.languages && data.languages.length > 0 ? (
      <div data-resume-block>
        <h3 style={sideHeading}>Languages</h3>
        {data.languages.map((l, i) => (
          <p key={i} style={{ fontSize: sz(8.8, scale), color: "#475569", margin: "3px 0" }}>
            <strong style={{ color: tc }}>{l.language}</strong> — {l.proficiency}
          </p>
        ))}
      </div>
    ) : null,
  };

  const rightSections: Record<string, ReactNode> = {
    summary: data.summary ? (
      <section data-resume-block style={{ marginBottom: "14px" }}>
        <h3 style={mainHeading}>Engineering Profile</h3>
        <p style={{ color: "#334155", margin: 0, lineHeight: 1.55 }}>{data.summary}</p>
      </section>
    ) : null,
    experience: data.experience.length > 0 ? (
      <section style={{ marginBottom: "14px" }}>
        <h3 data-resume-block style={mainHeading}>Experience</h3>
        {data.experience.map((exp, i) => (
          <div key={i} data-resume-block style={{ marginBottom: "11px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "8px" }}>
              <p style={{ fontWeight: 700, color: tc, margin: 0, fontSize: sz(10.6, scale) }}>{exp.role}</p>
              <span style={{ fontSize: sz(8.6, scale), color: "#64748b", whiteSpace: "nowrap" }}>{exp.period}</span>
            </div>
            <p style={{ fontSize: sz(9.3, scale), color: accent, fontWeight: 600, margin: "2px 0" }}>{exp.company}</p>
            <BulletLines text={exp.desc} color="#334155" fontSize={sz(9.6, scale)} />
          </div>
        ))}
      </section>
    ) : null,
    projects: data.projects.length > 0 ? (
      <section>
        <h3 data-resume-block style={mainHeading}>Technical Projects</h3>
        {data.projects.map((p, i) => (
          <div
            key={i}
            data-resume-block
            style={{
              marginBottom: "9px",
              padding: "9px 11px",
              borderRadius: "5px",
              background: "#f8fafc",
              border: "1px solid #e2e8f0",
            }}
          >
            <p style={{ fontWeight: 700, color: tc, margin: 0, fontSize: sz(10.2, scale) }}>{p.name}</p>
            {p.tech && <p style={{ fontSize: sz(8.5, scale), color: accent, margin: "2px 0", fontWeight: 500 }}>{p.tech}</p>}
            <BulletLines text={p.desc} color="#334155" fontSize={sz(9.4, scale)} />
          </div>
        ))}
      </section>
    ) : null,
  };

  const orderedLeft = getOrderedSectionKeys(data, ["skills", "education", "certifications", "languages"]);
  const orderedRight = appendExtraSections(
    data,
    rightSections,
    ["summary", "experience", "projects"],
    (title) => <h3 data-resume-block style={mainHeading}>{title}</h3>,
    tc,
    scale,
    "13px",
  );

  return (
    <div
      style={{
        background: "#ffffff",
        fontSize: sz(10, scale),
        lineHeight: 1.5,
        fontFamily: fontFamily || SANS_STACK,
        minHeight: `${A4_MIN_HEIGHT_PX}px`,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <header data-resume-block style={{ padding: "22px 26px", background: `linear-gradient(135deg, ${accent}, ${accent}dd)`, color: "#ffffff" }}>
        <h2 style={{ fontSize: sz(21.5, scale), fontWeight: 700, color: "#ffffff", margin: 0 }}>
          {data.name || "Your Name"}
        </h2>
        {data.targetJobTitle && (
          <p style={{ fontSize: sz(10.2, scale), opacity: 0.94, margin: "3px 0 0", fontWeight: 500 }}>
            {data.targetJobTitle}
          </p>
        )}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px", marginTop: "7px", fontSize: sz(9, scale), opacity: 0.92 }}>
          {data.email && <span>{data.email}</span>}
          {data.phone && <span>{data.phone}</span>}
          {data.location && <span>{data.location}</span>}
        </div>
        <HeaderLinks data={data} color="rgba(255,255,255,0.9)" fontSize={sz(8.5, scale)} />
      </header>
      <div style={{ display: "grid", gridTemplateColumns: "34% 66%", color: tc, flex: 1, alignItems: "stretch" }}>
        <div style={{ padding: "20px 18px", background: "#f8fafc", borderRight: "1px solid #e2e8f0", minWidth: 0, overflowWrap: "break-word" }}>
          {orderedLeft.map((k) => (leftSections[k] ? <div key={k}>{leftSections[k]}</div> : null))}
        </div>
        <div style={{ padding: "20px 24px", minWidth: 0, overflowWrap: "break-word", display: "flex", flexDirection: "column", gap: "14px" }}>
          {orderedRight.map((k) => (rightSections[k] ? <div key={k} style={{ minWidth: 0 }}>{rightSections[k]}</div> : null))}
        </div>
      </div>
    </div>
  );
};

/* ─── 6. DATA SCIENCE / AI / ML ─── */
const DataScientistResume: FC<ThemeComponentProps> = ({ data, accent, textColor, borderColor, scale, fontFamily }) => {
  const tc = textColor || "#0f172a";
  const bc = borderColor || accent;

  const heading = (title: string) => (
    <h3
      data-resume-block
      style={{
        fontSize: sz(9.6, scale),
        fontWeight: 700,
        textTransform: "uppercase",
        letterSpacing: "1.1px",
        color: accent,
        marginBottom: "7px",
        display: "flex",
        alignItems: "center",
        gap: "7px",
      }}
    >
      <span style={{ height: "3px", width: "14px", borderRadius: "2px", background: accent, display: "inline-block" }} />
      {title}
    </h3>
  );

  const sections: Record<string, ReactNode> = {
    summary: data.summary ? (
      <section data-resume-block style={{ marginBottom: "13px" }}>
        {heading("Research & Technical Summary")}
        <p style={{ color: "#334155", margin: 0, lineHeight: 1.55 }}>{data.summary}</p>
      </section>
    ) : null,
    skills: data.skills ? (
      <section data-resume-block style={{ marginBottom: "13px" }}>
        {heading("Technical & Modeling Stack")}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "5px" }}>
          {getSkills(data.skills).map((s) => (
            <span
              key={s}
              style={{
                fontSize: sz(8.7, scale),
                padding: "3px 8px",
                borderRadius: "4px",
                background: `${accent}10`,
                border: `1px solid ${accent}30`,
                color: tc,
                fontWeight: 500,
              }}
            >
              {s}
            </span>
          ))}
        </div>
      </section>
    ) : null,
    experience: data.experience.length > 0 ? (
      <section style={{ marginBottom: "13px" }}>
        {heading("Experience")}
        {data.experience.map((exp, i) => (
          <div key={i} data-resume-block style={{ marginBottom: "11px", display: "flex", gap: "9px" }}>
            <div style={{ width: "3px", borderRadius: "2px", background: accent, flexShrink: 0 }} />
            <div style={{ flex: 1 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "8px" }}>
                <p style={{ fontWeight: 700, color: tc, margin: 0, fontSize: sz(10.5, scale) }}>
                  {exp.role} <span style={{ color: "#64748b", fontWeight: 500 }}>· {exp.company}</span>
                </p>
                <span style={{ fontSize: sz(8.6, scale), color: "#64748b", whiteSpace: "nowrap" }}>{exp.period}</span>
              </div>
              <BulletLines text={exp.desc} color="#334155" fontSize={sz(9.6, scale)} />
            </div>
          </div>
        ))}
      </section>
    ) : null,
    projects: data.projects.length > 0 ? (
      <section style={{ marginBottom: "13px" }}>
        {heading("ML Systems & Publications")}
        {data.projects.map((p, i) => (
          <div key={i} data-resume-block style={{ marginBottom: "8px" }}>
            <p style={{ fontWeight: 700, color: tc, margin: 0 }}>
              {p.name} {p.tech ? <span style={{ fontSize: sz(8.6, scale), color: accent, fontWeight: 500 }}>({p.tech})</span> : null}
            </p>
            <BulletLines text={p.desc} color="#334155" fontSize={sz(9.5, scale)} />
          </div>
        ))}
      </section>
    ) : null,
    education: data.education.length > 0 ? (
      <section data-resume-block style={{ marginBottom: "13px" }}>
        {heading("Education")}
        {data.education.map((edu, i) => (
          <div key={i} style={{ display: "flex", justifyContent: "space-between", margin: "4px 0" }}>
            <span style={{ color: "#334155" }}>
              <strong style={{ color: tc }}>{edu.degree}</strong> — {edu.school}
            </span>
            <span style={{ fontSize: sz(8.8, scale), color: "#64748b" }}>{edu.year}</span>
          </div>
        ))}
      </section>
    ) : null,
    certifications: data.certifications && data.certifications.length > 0 ? (
      <section data-resume-block style={{ marginBottom: "13px" }}>
        {heading("Certifications")}
        {data.certifications.map((c, i) => (
          <p key={i} style={{ fontSize: sz(9.2, scale), color: "#334155", margin: "3px 0" }}>
            <strong style={{ color: tc }}>{c.name}</strong> — {c.issuer} {c.year ? `(${c.year})` : ""}
          </p>
        ))}
      </section>
    ) : null,
    languages: data.languages && data.languages.length > 0 ? (
      <section data-resume-block>
        {heading("Languages")}
        <p style={{ fontSize: sz(9.2, scale), color: "#334155", margin: 0 }}>
          {data.languages.map((l) => `${l.language} (${l.proficiency})`).join(" • ")}
        </p>
      </section>
    ) : null,
  };

  const orderedKeys = appendExtraSections(
    data,
    sections,
    [
      "summary",
      "skills",
      "experience",
      "projects",
      "education",
      "certifications",
      "languages",
    ],
    heading,
    tc,
    scale,
    "13px",
  );

  return (
    <div
      style={{
        background: "#ffffff",
        fontSize: sz(10.1, scale),
        lineHeight: 1.5,
        fontFamily: fontFamily || SANS_STACK,
        minHeight: `${A4_MIN_HEIGHT_PX}px`,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div style={{ display: "flex", flex: 1, alignItems: "stretch" }}>
        <div style={{ width: "7px", background: `linear-gradient(180deg, ${accent}, ${accent}70)`, flexShrink: 0 }} />
        <div style={{ flex: 1 }}>
          <header data-resume-block style={{ padding: "22px 26px 14px", borderBottom: `1px solid ${bc}30` }}>
            <h2 style={{ fontSize: sz(21.5, scale), fontWeight: 700, color: tc, margin: 0 }}>{data.name || "Your Name"}</h2>
            {data.targetJobTitle && (
              <p style={{ fontSize: sz(10.4, scale), fontWeight: 600, color: accent, margin: "3px 0 0" }}>
                {data.targetJobTitle}
              </p>
            )}
            <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px", fontSize: sz(9, scale), color: "#475569", marginTop: "5px" }}>
              {data.email && <span>{data.email}</span>}
              {data.phone && <span>{data.phone}</span>}
              {data.location && <span>{data.location}</span>}
            </div>
            <HeaderLinks data={data} color="#475569" fontSize={sz(8.6, scale)} />
          </header>
          <div style={{ padding: "20px 26px", color: tc }}>
            {orderedKeys.map((key) => (sections[key] ? <div key={key}>{sections[key]}</div> : null))}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ─── 7. MARKETING & GROWTH ─── */
const MarketingSalesResume: FC<ThemeComponentProps> = ({ data, accent, textColor, borderColor, scale, fontFamily }) => {
  const tc = textColor || "#18181b";
  const bc = borderColor || accent;

  const heading: React.CSSProperties = {
    fontSize: sz(9.8, scale),
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "1.1px",
    color: accent,
    marginBottom: "7px",
  };

  const sections: Record<string, ReactNode> = {
    skills: data.skills ? (
      <section data-resume-block style={{ marginBottom: "13px" }}>
        <h3 style={heading}>Core Competencies & Growth Stack</h3>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "5px" }}>
          {getSkills(data.skills).map((s) => (
            <span
              key={s}
              style={{
                fontSize: sz(8.6, scale),
                fontWeight: 600,
                padding: "3px 9px",
                borderRadius: "10px",
                background: `${accent}12`,
                color: accent,
                border: `1px solid ${accent}35`,
              }}
            >
              {s}
            </span>
          ))}
        </div>
      </section>
    ) : null,
    experience: data.experience.length > 0 ? (
      <section style={{ marginBottom: "13px" }}>
        <h3 data-resume-block style={heading}>Professional Experience & Revenue Impact</h3>
        {data.experience.map((exp, i) => (
          <div key={i} data-resume-block style={{ marginBottom: "10px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "8px" }}>
              <p style={{ fontWeight: 700, fontSize: sz(10.8, scale), color: tc, margin: 0 }}>{exp.role}</p>
              <span style={{ fontSize: sz(8.8, scale), color: "#64748b", fontWeight: 500, whiteSpace: "nowrap" }}>{exp.period}</span>
            </div>
            <p style={{ fontSize: sz(9.4, scale), fontWeight: 600, color: accent, margin: "2px 0" }}>{exp.company}</p>
            <BulletLines text={exp.desc} color="#334155" fontSize={sz(9.6, scale)} />
          </div>
        ))}
      </section>
    ) : null,
    projects: data.projects.length > 0 ? (
      <section style={{ marginBottom: "13px" }}>
        <h3 data-resume-block style={heading}>Key Campaigns & Strategic Initiatives</h3>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "9px" }}>
          {data.projects.map((p, i) => (
            <div key={i} data-resume-block style={{ padding: "9px 10px", borderRadius: "6px", background: "#f8fafc", border: `1px solid ${bc}25` }}>
              <p style={{ fontWeight: 700, fontSize: sz(9.8, scale), color: tc, margin: 0 }}>{p.name}</p>
              {p.tech && <p style={{ fontSize: sz(8.4, scale), color: accent, fontWeight: 500, margin: "2px 0" }}>{p.tech}</p>}
              <BulletLines text={p.desc} color="#475569" fontSize={sz(9, scale)} />
            </div>
          ))}
        </div>
      </section>
    ) : null,
    education: data.education.length > 0 ? (
      <section data-resume-block style={{ marginBottom: "13px" }}>
        <h3 style={heading}>Education</h3>
        {data.education.map((edu, i) => (
          <div key={i} style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px", fontSize: sz(9.6, scale) }}>
            <span>
              <strong style={{ color: tc }}>{edu.degree}</strong> — {edu.school}
            </span>
            <span style={{ color: "#64748b", fontSize: sz(8.8, scale) }}>{edu.year}</span>
          </div>
        ))}
      </section>
    ) : null,
    certifications: data.certifications && data.certifications.length > 0 ? (
      <section data-resume-block style={{ marginBottom: "13px" }}>
        <h3 style={heading}>Certifications</h3>
        {data.certifications.map((c, i) => (
          <p key={i} style={{ fontSize: sz(9.2, scale), color: "#334155", margin: "3px 0" }}>
            <strong>{c.name}</strong> — {c.issuer} {c.year ? `(${c.year})` : ""}
          </p>
        ))}
      </section>
    ) : null,
    languages: data.languages && data.languages.length > 0 ? (
      <section data-resume-block>
        <h3 style={heading}>Languages</h3>
        <p style={{ fontSize: sz(9.2, scale), color: "#334155", margin: 0 }}>
          {data.languages.map((l) => `${l.language} (${l.proficiency})`).join(" • ")}
        </p>
      </section>
    ) : null,
  };

  const orderedKeys = appendExtraSections(
    data,
    sections,
    ["skills", "experience", "projects", "education", "certifications", "languages"],
    (title) => <h3 style={heading}>{title}</h3>,
    tc,
    scale,
    "13px",
  );

  return (
    <div
      style={{
        background: "#ffffff",
        fontSize: sz(10.1, scale),
        lineHeight: 1.5,
        fontFamily: fontFamily || SANS_STACK,
        minHeight: `${A4_MIN_HEIGHT_PX}px`,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <header data-resume-block style={{ background: `linear-gradient(135deg, ${accent}12, #ffffff)`, borderBottom: `2.5px solid ${accent}`, padding: "22px 26px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "8px" }}>
          <div>
            <h2 style={{ fontSize: sz(22, scale), fontWeight: 800, color: accent, margin: 0, letterSpacing: "-0.3px" }}>
              {data.name || "Your Name"}
            </h2>
            {data.targetJobTitle && (
              <p style={{ fontSize: sz(10.5, scale), fontWeight: 600, color: tc, marginTop: "2px" }}>{data.targetJobTitle}</p>
            )}
          </div>
          <div style={{ textAlign: "right", fontSize: sz(9, scale), color: "#475569" }}>
            <p style={{ margin: "1px 0" }}>{[data.email, data.phone].filter(Boolean).join(" • ")}</p>
            <p style={{ margin: "1px 0" }}>{data.location}</p>
            <HeaderLinks data={data} color={accent} align="right" fontSize={sz(8.5, scale)} />
          </div>
        </div>
        {isSectionVisible(data, "summary") && data.summary && (
          <p style={{ marginTop: "11px", fontSize: sz(9.8, scale), color: "#334155", borderLeft: `3px solid ${accent}`, paddingLeft: "11px", lineHeight: 1.5 }}>
            {data.summary}
          </p>
        )}
      </header>
      <div style={{ padding: "20px 26px", color: tc, flex: 1 }}>
        {orderedKeys.map((key) => (sections[key] ? <div key={key}>{sections[key]}</div> : null))}
      </div>
    </div>
  );
};

/* ─── 8. WALL STREET TRADITIONAL ─── */
const FinanceAccountingResume: FC<ThemeComponentProps> = ({ data, accent, textColor, borderColor, scale, fontFamily }) => {
  const tc = textColor || "#0f172a";
  const bc = borderColor || "#334155";

  const heading: React.CSSProperties = {
    fontSize: sz(9.8, scale),
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.9px",
    borderBottom: `1px solid ${bc}`,
    paddingBottom: "2px",
    marginBottom: "6px",
    color: bc,
  };

  const sections: Record<string, ReactNode> = {
    summary: data.summary ? (
      <section data-resume-block style={{ marginBottom: "12px" }}>
        <h3 style={heading}>Executive Profile</h3>
        <p style={{ color: "#1f2937", margin: 0, lineHeight: 1.52 }}>{data.summary}</p>
      </section>
    ) : null,
    skills: data.skills ? (
      <section data-resume-block style={{ marginBottom: "12px" }}>
        <h3 style={heading}>Core Competencies</h3>
        <p style={{ color: "#1f2937", margin: 0, lineHeight: 1.52 }}>{data.skills}</p>
      </section>
    ) : null,
    experience: data.experience.length > 0 ? (
      <section style={{ marginBottom: "12px" }}>
        <h3 data-resume-block style={heading}>Professional Experience</h3>
        {data.experience.map((exp, i) => (
          <div key={i} data-resume-block style={{ marginBottom: "10px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, color: tc }}>
              <span>{exp.company}</span>
              <span style={{ fontStyle: "italic", fontWeight: 400, fontSize: sz(9, scale) }}>{exp.period}</span>
            </div>
            <div style={{ fontStyle: "italic", color: accent, fontWeight: 600, marginBottom: "2px" }}>{exp.role}</div>
            <BulletLines text={exp.desc} color="#374151" fontSize={sz(9.6, scale)} />
          </div>
        ))}
      </section>
    ) : null,
    education: data.education.length > 0 ? (
      <section data-resume-block style={{ marginBottom: "12px" }}>
        <h3 style={heading}>Education & Credentials</h3>
        {data.education.map((edu, i) => (
          <div key={i} style={{ display: "flex", justifyContent: "space-between", margin: "3px 0" }}>
            <span>
              <strong style={{ color: tc }}>{edu.school}</strong> — {edu.degree}
            </span>
            <span>{edu.year}</span>
          </div>
        ))}
      </section>
    ) : null,
    projects: data.projects.length > 0 ? (
      <section style={{ marginBottom: "12px" }}>
        <h3 data-resume-block style={heading}>Selected Audits & Projects</h3>
        {data.projects.map((p, i) => (
          <div key={i} data-resume-block style={{ marginBottom: "7px" }}>
            <p style={{ margin: 0, fontWeight: 700, color: tc }}>
              {p.name} {p.tech ? <span style={{ fontWeight: 400, color: "#4b5563" }}>({p.tech})</span> : null}
            </p>
            <BulletLines text={p.desc} color="#374151" fontSize={sz(9.5, scale)} />
          </div>
        ))}
      </section>
    ) : null,
    certifications: data.certifications && data.certifications.length > 0 ? (
      <section data-resume-block style={{ marginBottom: "12px" }}>
        <h3 style={heading}>Certifications & Licenses</h3>
        {data.certifications.map((c, i) => (
          <p key={i} style={{ margin: "3px 0", color: "#1f2937" }}>
            <strong>{c.name}</strong> — {c.issuer} {c.year ? `(${c.year})` : ""}
          </p>
        ))}
      </section>
    ) : null,
    languages: data.languages && data.languages.length > 0 ? (
      <section data-resume-block>
        <h3 style={heading}>Languages</h3>
        <p style={{ margin: "3px 0", color: "#1f2937" }}>
          {data.languages.map((l) => `${l.language} (${l.proficiency})`).join(" • ")}
        </p>
      </section>
    ) : null,
  };

  const orderedKeys = appendExtraSections(
    data,
    sections,
    ["summary", "skills", "experience", "education", "projects", "certifications", "languages"],
    (title) => <h3 style={heading}>{title}</h3>,
    tc,
    scale,
  );

  return (
    <div
      style={{
        background: "#ffffff",
        padding: "28px 32px",
        fontSize: sz(10, scale),
        lineHeight: 1.48,
        fontFamily: fontFamily || SERIF_STACK,
        minHeight: `${A4_MIN_HEIGHT_PX}px`,
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <header data-resume-block style={{ textAlign: "center", borderBottom: `2px solid ${bc}`, paddingBottom: "11px", marginBottom: "14px" }}>
        <h2 style={{ fontSize: sz(21, scale), fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: tc, margin: 0 }}>
          {data.name || "Your Name"}
        </h2>
        {data.targetJobTitle && (
          <p style={{ fontSize: sz(10.2, scale), fontWeight: 600, color: accent, margin: "3px 0 0" }}>
            {data.targetJobTitle}
          </p>
        )}
        <p style={{ fontSize: sz(9.4, scale), color: "#334155", margin: "5px 0 0" }}>
          {[data.email, data.phone, data.location].filter(Boolean).join("  |  ")}
        </p>
        <HeaderLinks data={data} color="#475569" align="center" fontSize={sz(8.8, scale)} />
      </header>
      <div style={{ flex: 1 }}>
        {orderedKeys.map((key) => (sections[key] ? <div key={key}>{sections[key]}</div> : null))}
      </div>
    </div>
  );
};

/* ─── 9. EDITORIAL PRODUCT & DESIGN ─── */
const CreativeDesignResume: FC<ThemeComponentProps> = ({ data, accent, textColor, borderColor, scale, fontFamily }) => {
  const tc = textColor || "#18181b";
  const bc = borderColor || accent;

  const heading: React.CSSProperties = {
    fontSize: sz(9, scale),
    fontWeight: 800,
    textTransform: "uppercase",
    letterSpacing: "1.3px",
    color: accent,
    marginBottom: "7px",
  };

  const leftSections: Record<string, ReactNode> = {
    skills: data.skills ? (
      <section data-resume-block style={{ marginBottom: "16px" }}>
        <h3 style={heading}>Skills & Tools</h3>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "5px" }}>
          {getSkills(data.skills).map((s) => (
            <span
              key={s}
              style={{
                fontSize: sz(8.5, scale),
                padding: "3px 7px",
                borderRadius: "4px",
                background: "#ffffff",
                border: `1px solid ${bc}35`,
                color: tc,
                fontWeight: 500,
              }}
            >
              {s}
            </span>
          ))}
        </div>
      </section>
    ) : null,
    education: data.education.length > 0 ? (
      <section data-resume-block style={{ marginBottom: "16px" }}>
        <h3 style={heading}>Education</h3>
        {data.education.map((edu, i) => (
          <div key={i} style={{ marginBottom: "8px", fontSize: sz(9, scale) }}>
            <p style={{ fontWeight: 700, color: tc, margin: 0 }}>{edu.degree}</p>
            <p style={{ color: "#52525b", margin: "2px 0" }}>
              {edu.school} · {edu.year}
            </p>
          </div>
        ))}
      </section>
    ) : null,
    certifications: data.certifications && data.certifications.length > 0 ? (
      <section data-resume-block style={{ marginBottom: "16px" }}>
        <h3 style={heading}>Certifications</h3>
        {data.certifications.map((c, i) => (
          <p key={i} style={{ fontSize: sz(8.8, scale), color: "#52525b", margin: "3px 0" }}>
            <strong style={{ color: tc }}>{c.name}</strong> ({c.issuer})
          </p>
        ))}
      </section>
    ) : null,
    languages: data.languages && data.languages.length > 0 ? (
      <section data-resume-block style={{ marginBottom: "16px" }}>
        <h3 style={heading}>Languages</h3>
        {data.languages.map((l, i) => (
          <p key={i} style={{ fontSize: sz(8.8, scale), color: "#52525b", margin: "3px 0" }}>
            <strong style={{ color: tc }}>{l.language}</strong> — {l.proficiency}
          </p>
        ))}
      </section>
    ) : null,
  };

  const rightSections: Record<string, ReactNode> = {
    summary: data.summary ? (
      <section data-resume-block style={{ marginBottom: "14px", background: "#ffffff", padding: "11px 13px", borderRadius: "6px", border: "1px solid #e4e4e7" }}>
        <p style={{ color: "#3f3f46", fontSize: sz(9.8, scale), margin: 0, lineHeight: 1.55 }}>{data.summary}</p>
      </section>
    ) : null,
    experience: data.experience.length > 0 ? (
      <section style={{ marginBottom: "14px" }}>
        <h3 data-resume-block style={heading}>Experience</h3>
        {data.experience.map((exp, i) => (
          <div key={i} data-resume-block style={{ marginBottom: "11px", paddingLeft: "11px", borderLeft: `2px solid ${accent}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
              <p style={{ fontWeight: 700, color: tc, margin: 0, fontSize: sz(10.5, scale) }}>{exp.role}</p>
              <span style={{ fontSize: sz(8.5, scale), color: "#71717a", whiteSpace: "nowrap" }}>{exp.period}</span>
            </div>
            <p style={{ fontSize: sz(9.2, scale), color: accent, fontWeight: 600, margin: "2px 0" }}>{exp.company}</p>
            <BulletLines text={exp.desc} color="#3f3f46" fontSize={sz(9.4, scale)} />
          </div>
        ))}
      </section>
    ) : null,
    projects: data.projects.length > 0 ? (
      <section>
        <h3 data-resume-block style={heading}>Selected Projects</h3>
        {data.projects.map((p, i) => (
          <div key={i} data-resume-block style={{ marginBottom: "9px", background: "#ffffff", padding: "9px 11px", borderRadius: "6px", border: "1px solid #e4e4e7" }}>
            <p style={{ fontWeight: 700, color: tc, margin: 0, fontSize: sz(10.2, scale) }}>{p.name}</p>
            {p.tech && <p style={{ fontSize: sz(8.4, scale), color: accent, margin: "2px 0" }}>{p.tech}</p>}
            <BulletLines text={p.desc} color="#3f3f46" fontSize={sz(9.2, scale)} />
          </div>
        ))}
      </section>
    ) : null,
  };

  const orderedLeft = getOrderedSectionKeys(data, ["skills", "education", "certifications", "languages"]);
  const orderedRight = appendExtraSections(
    data,
    rightSections,
    ["summary", "experience", "projects"],
    (title) => <h3 data-resume-block style={heading}>{title}</h3>,
    tc,
    scale,
    "14px",
  );

  return (
    <div
      style={{
        background: "#fafafa",
        fontSize: sz(10, scale),
        lineHeight: 1.5,
        fontFamily: fontFamily || SANS_STACK,
        minHeight: `${A4_MIN_HEIGHT_PX}px`,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <header data-resume-block style={{ padding: "24px 26px", background: "#ffffff", borderBottom: `4px solid ${accent}` }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: "8px" }}>
          <div>
            {data.targetJobTitle && (
              <span style={{ fontSize: sz(8.6, scale), fontWeight: 800, textTransform: "uppercase", letterSpacing: "1.6px", color: accent }}>
                {data.targetJobTitle}
              </span>
            )}
            <h2 style={{ fontSize: sz(23, scale), fontWeight: 800, color: tc, margin: "2px 0 0", letterSpacing: "-0.3px" }}>
              {data.name || "Your Name"}
            </h2>
          </div>
          <div style={{ textAlign: "right", fontSize: sz(9, scale), color: "#52525b" }}>
            <p style={{ margin: "1px 0" }}>{[data.email, data.phone].filter(Boolean).join(" · ")}</p>
            <p style={{ margin: "1px 0" }}>{data.location}</p>
            <HeaderLinks data={data} color={accent} align="right" fontSize={sz(8.5, scale)} />
          </div>
        </div>
      </header>
      <div style={{ padding: "22px 24px", display: "grid", gridTemplateColumns: "33% 67%", gap: "18px", flex: 1 }}>
        <div style={{ minWidth: 0, overflowWrap: "break-word" }}>{orderedLeft.map((k) => (leftSections[k] ? <div key={k}>{leftSections[k]}</div> : null))}</div>
        <div style={{ minWidth: 0, overflowWrap: "break-word", display: "flex", flexDirection: "column", gap: "14px" }}>{orderedRight.map((k) => (rightSections[k] ? <div key={k} style={{ minWidth: 0 }}>{rightSections[k]}</div> : null))}</div>
      </div>
    </div>
  );
};

/* ─── 10. ACADEMIC & RESEARCH CV ─── */
const AcademicResearchResume: FC<ThemeComponentProps> = ({ data, accent, textColor, borderColor, scale, fontFamily }) => {
  const tc = textColor || "#111827";
  const bc = borderColor || accent;

  const heading: React.CSSProperties = {
    fontSize: sz(9.8, scale),
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "1px",
    color: accent,
    borderBottom: `1px solid ${bc}40`,
    paddingBottom: "3px",
    marginBottom: "6px",
  };

  const sections: Record<string, ReactNode> = {
    summary: data.summary ? (
      <section data-resume-block style={{ marginBottom: "13px" }}>
        <h3 style={heading}>Research Interests & Academic Summary</h3>
        <p style={{ color: "#374151", margin: 0, lineHeight: 1.55 }}>{data.summary}</p>
      </section>
    ) : null,
    education: data.education.length > 0 ? (
      <section data-resume-block style={{ marginBottom: "13px" }}>
        <h3 style={heading}>Education & Academic Qualifications</h3>
        {data.education.map((edu, i) => (
          <div key={i} style={{ marginBottom: "6px" }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontWeight: 700, color: tc }}>{edu.degree}</span>
              <span style={{ color: "#6b7280", fontSize: sz(9, scale) }}>{edu.year}</span>
            </div>
            <p style={{ color: "#4b5563", margin: "1px 0" }}>{edu.school}</p>
          </div>
        ))}
      </section>
    ) : null,
    experience: data.experience.length > 0 ? (
      <section style={{ marginBottom: "13px" }}>
        <h3 data-resume-block style={heading}>Research Appointments & Academic Experience</h3>
        {data.experience.map((exp, i) => (
          <div key={i} data-resume-block style={{ marginBottom: "10px" }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontWeight: 700, color: tc }}>{exp.role}</span>
              <span style={{ color: "#6b7280", fontSize: sz(9, scale) }}>{exp.period}</span>
            </div>
            <p style={{ fontStyle: "italic", color: accent, margin: "2px 0" }}>{exp.company}</p>
            <BulletLines text={exp.desc} color="#374151" fontSize={sz(9.6, scale)} />
          </div>
        ))}
      </section>
    ) : null,
    projects: data.projects.length > 0 ? (
      <section style={{ marginBottom: "13px" }}>
        <h3 data-resume-block style={heading}>Publications & Funded Research</h3>
        {data.projects.map((p, i) => (
          <div key={i} data-resume-block style={{ marginBottom: "7px" }}>
            <p style={{ fontWeight: 700, color: tc, margin: 0 }}>
              {p.name} {p.tech ? <span style={{ fontWeight: 400, color: "#4b5563" }}>[{p.tech}]</span> : ""}
            </p>
            <BulletLines text={p.desc} color="#4b5563" fontSize={sz(9.5, scale)} />
          </div>
        ))}
      </section>
    ) : null,
    skills: data.skills ? (
      <section data-resume-block style={{ marginBottom: "13px" }}>
        <h3 style={heading}>Methodologies & Technical Competencies</h3>
        <p style={{ color: "#374151", margin: 0, lineHeight: 1.55 }}>{data.skills}</p>
      </section>
    ) : null,
    certifications: data.certifications && data.certifications.length > 0 ? (
      <section data-resume-block style={{ marginBottom: "13px" }}>
        <h3 style={heading}>Honors, Fellowships & Certifications</h3>
        {data.certifications.map((c, i) => (
          <p key={i} style={{ margin: "3px 0", color: "#374151" }}>
            <strong>{c.name}</strong> — {c.issuer} {c.year ? `(${c.year})` : ""}
          </p>
        ))}
      </section>
    ) : null,
    languages: data.languages && data.languages.length > 0 ? (
      <section data-resume-block>
        <h3 style={heading}>Languages</h3>
        <p style={{ margin: "3px 0", color: "#374151" }}>
          {data.languages.map((l) => `${l.language} (${l.proficiency})`).join(" • ")}
        </p>
      </section>
    ) : null,
  };

  const orderedKeys = appendExtraSections(
    data,
    sections,
    ["summary", "education", "experience", "projects", "skills", "certifications", "languages"],
    (title) => <h3 style={heading}>{title}</h3>,
    tc,
    scale,
    "13px",
  );

  return (
    <div
      style={{
        background: "#ffffff",
        padding: "28px 32px",
        fontSize: sz(10, scale),
        lineHeight: 1.5,
        fontFamily: fontFamily || SERIF_STACK,
        minHeight: `${A4_MIN_HEIGHT_PX}px`,
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <header data-resume-block style={{ textAlign: "center", borderBottom: `1.5px solid ${bc}`, paddingBottom: "11px", marginBottom: "14px" }}>
        <h2 style={{ fontSize: sz(21, scale), fontWeight: 700, color: tc, margin: 0 }}>{data.name || "Your Name"}</h2>
        {data.targetJobTitle && (
          <p style={{ fontSize: sz(10.2, scale), color: accent, fontWeight: 600, margin: "3px 0 0" }}>{data.targetJobTitle}</p>
        )}
        <p style={{ fontSize: sz(9.4, scale), color: "#4b5563", margin: "4px 0 0" }}>
          {[data.email, data.phone, data.location].filter(Boolean).join("  •  ")}
        </p>
        <HeaderLinks data={data} color="#4b5563" align="center" fontSize={sz(8.8, scale)} />
      </header>
      <div style={{ flex: 1 }}>
        {orderedKeys.map((key) => (sections[key] ? <div key={key}>{sections[key]}</div> : null))}
      </div>
    </div>
  );
};

/* ─── 11. CLASSIC ACADEMIC (Monochrome Scholarly CV) ─── */
const formatClassicDateLocation = (dateStr?: string, locationStr?: string): string =>
  [dateStr?.trim(), locationStr?.trim()].filter(Boolean).join(" • ");

const normalizeCustomAcademicKey = (title: string): "publications" | "relevantCoursework" | "leadership" | null => {
  const lower = title.trim().toLowerCase();
  if (lower.includes("publication")) return "publications";
  if (lower.includes("coursework") || lower.includes("courses")) return "relevantCoursework";
  if (lower.includes("leadership") || lower.includes("extracurricular")) return "leadership";
  return null;
};

const ClassicAcademicResume: FC<ThemeComponentProps> = ({ data, scale, fontFamily }) => {
  const primaryInk = "#111827";
  const bodyInk = "#1f2937";
  const mutedInk = "#374151";

  const heading: React.CSSProperties = {
    fontSize: sz(10, scale),
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.9px",
    color: primaryInk,
    borderBottom: `1px solid ${primaryInk}`,
    paddingBottom: "2.5px",
    margin: "0 0 6px 0",
    lineHeight: 1.3,
  };

  const splitRightStyle: React.CSSProperties = {
    color: mutedInk,
    fontSize: sz(8.9, scale),
    textAlign: "right",
    whiteSpace: "nowrap",
    flexShrink: 0,
  };

  const extraCustomAcademic: Record<"publications" | "relevantCoursework" | "leadership", string[]> = {
    publications: [],
    relevantCoursework: [],
    leadership: [],
  };
  const consumedCustomIds = new Set<string>();

  for (const cs of data.customSections || []) {
    if (!cs.content?.trim()) continue;
    const mappedKey = normalizeCustomAcademicKey(cs.title || "");
    if (mappedKey) {
      extraCustomAcademic[mappedKey].push(cs.content.trim());
      consumedCustomIds.add(cs.id);
    }
  }

  const publicationsText = [data.publications?.trim(), ...extraCustomAcademic.publications].filter(Boolean).join("\n");
  const courseworkText = [data.relevantCoursework?.trim(), ...extraCustomAcademic.relevantCoursework].filter(Boolean).join("\n");
  const leadershipText = [data.leadership?.trim(), ...extraCustomAcademic.leadership].filter(Boolean).join("\n");

  const skillLines = (data.skills || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const hasCategorizedSkills = skillLines.length > 1 && skillLines.some((line) => line.includes(":"));

  const sections: Record<string, ReactNode> = {
    summary: data.summary?.trim() ? (
      <section data-resume-block>
        <h3 style={heading}>Professional Summary</h3>
        <p style={{ color: bodyInk, fontSize: sz(9.6, scale), margin: 0, lineHeight: 1.5, whiteSpace: "pre-line" }}>
          {data.summary}
        </p>
      </section>
    ) : null,
    education: data.education.length > 0 ? (
      <section>
        <h3 data-resume-block style={heading}>Education</h3>
        {data.education.map((edu, i) => (
          <div key={i} data-resume-block style={{ marginBottom: i < data.education.length - 1 ? "7px" : 0 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "12px" }}>
              <span style={{ fontWeight: 700, color: primaryInk, fontSize: sz(10, scale) }}>
                {edu.school || edu.degree}
              </span>
              {(edu.location || edu.year) && (
                <span style={splitRightStyle}>
                  {edu.location ? edu.location : edu.year}
                </span>
              )}
            </div>
            {(edu.degree || (edu.location && edu.year)) && (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "12px", marginTop: "1px" }}>
                <span style={{ fontStyle: "italic", color: bodyInk, fontSize: sz(9.3, scale) }}>
                  {edu.school ? edu.degree : ""}
                </span>
                {edu.location && edu.year && (
                  <span style={{ ...splitRightStyle, fontStyle: "italic" }}>{edu.year}</span>
                )}
              </div>
            )}
          </div>
        ))}
      </section>
    ) : null,
    experience: data.experience.length > 0 ? (
      <section>
        <h3 data-resume-block style={heading}>Experience</h3>
        {data.experience.map((exp, i) => (
          <div key={i} data-resume-block style={{ marginBottom: i < data.experience.length - 1 ? "8px" : 0 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "12px" }}>
              <span style={{ fontWeight: 700, color: primaryInk, fontSize: sz(10, scale) }}>
                {exp.company || exp.role}
              </span>
              {(exp.location || exp.period) && (
                <span style={splitRightStyle}>
                  {exp.location ? exp.location : exp.period}
                </span>
              )}
            </div>
            {(exp.role || (exp.location && exp.period)) && (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "12px", marginTop: "1px" }}>
                <span style={{ fontStyle: "italic", color: bodyInk, fontSize: sz(9.4, scale) }}>
                  {exp.company ? exp.role : ""}
                </span>
                {exp.location && exp.period && (
                  <span style={{ ...splitRightStyle, fontStyle: "italic" }}>{exp.period}</span>
                )}
              </div>
            )}
            <BulletLines text={exp.desc} color={bodyInk} fontSize={sz(9.3, scale)} />
          </div>
        ))}
      </section>
    ) : null,
    projects: data.projects.length > 0 ? (
      <section>
        <h3 data-resume-block style={heading}>Projects</h3>
        {data.projects.map((p, i) => {
          const rightMeta = formatClassicDateLocation(p.period, p.location);
          return (
            <div key={i} data-resume-block style={{ marginBottom: i < data.projects.length - 1 ? "8px" : 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "12px" }}>
                <span style={{ fontWeight: 700, color: primaryInk, fontSize: sz(9.9, scale) }}>
                  {p.name}
                </span>
                {rightMeta && <span style={splitRightStyle}>{rightMeta}</span>}
              </div>
              {p.tech && (
                <p style={{ margin: "1.5px 0 0", fontSize: sz(8.9, scale), color: mutedInk, fontStyle: "italic" }}>
                  Tech Stack: {p.tech}
                </p>
              )}
              <BulletLines text={p.desc} color={bodyInk} fontSize={sz(9.3, scale)} />
            </div>
          );
        })}
      </section>
    ) : null,
    skills: data.skills?.trim() ? (
      <section data-resume-block>
        <h3 style={heading}>Technical Skills</h3>
        {hasCategorizedSkills ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "2.5px" }}>
            {skillLines.map((line, idx) => {
              const cleanLine = line.replace(/^[•\-*▸]\s*/, "");
              const colonIdx = cleanLine.indexOf(":");
              if (colonIdx > 0 && colonIdx < 28) {
                const cat = cleanLine.slice(0, colonIdx).trim();
                const vals = cleanLine.slice(colonIdx + 1).trim();
                return (
                  <p key={idx} style={{ margin: 0, color: bodyInk, fontSize: sz(9.3, scale), lineHeight: 1.45 }}>
                    • <strong style={{ color: primaryInk }}>{cat}:</strong> {vals}
                  </p>
                );
              }
              return (
                <p key={idx} style={{ margin: 0, color: bodyInk, fontSize: sz(9.3, scale), lineHeight: 1.45 }}>
                  • {cleanLine}
                </p>
              );
            })}
          </div>
        ) : (
          <p style={{ color: bodyInk, fontSize: sz(9.4, scale), margin: 0, lineHeight: 1.5 }}>{data.skills}</p>
        )}
      </section>
    ) : null,
    achievements: data.achievements && data.achievements.length > 0 ? (
      <section data-resume-block>
        <h3 style={heading}>Achievements</h3>
        {data.achievements.map((item, i) => (
          <div key={i} style={{ marginBottom: i < (data.achievements?.length || 1) - 1 ? "4px" : 0 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "12px" }}>
              <span style={{ color: bodyInk, fontSize: sz(9.3, scale) }}>
                • <strong style={{ color: primaryInk }}>{item.title}</strong>
                {item.issuer ? ` — ${item.issuer}` : ""}
              </span>
              {item.year && <span style={splitRightStyle}>{item.year}</span>}
            </div>
            {item.desc && <BulletLines text={item.desc} color={mutedInk} fontSize={sz(9.0, scale)} />}
          </div>
        ))}
      </section>
    ) : null,
    certifications: data.certifications && data.certifications.length > 0 ? (
      <section data-resume-block>
        <h3 style={heading}>Certifications</h3>
        {data.certifications.map((c, i) => (
          <div
            key={i}
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "baseline",
              gap: "12px",
              marginBottom: i < (data.certifications?.length || 1) - 1 ? "3px" : 0,
            }}
          >
            <span style={{ color: bodyInk, fontSize: sz(9.3, scale) }}>
              • <strong style={{ color: primaryInk }}>{c.name}</strong>
              {c.issuer ? ` — ${c.issuer}` : ""}
            </span>
            {c.year && <span style={splitRightStyle}>{c.year}</span>}
          </div>
        ))}
      </section>
    ) : null,
    publications: publicationsText ? (
      <section data-resume-block>
        <h3 style={heading}>Publications</h3>
        <BulletLines text={publicationsText} color={bodyInk} fontSize={sz(9.2, scale)} />
      </section>
    ) : null,
    relevantCoursework: courseworkText ? (
      <section data-resume-block>
        <h3 style={heading}>Relevant Coursework</h3>
        <BulletLines text={courseworkText} color={bodyInk} fontSize={sz(9.2, scale)} />
      </section>
    ) : null,
    leadership: leadershipText ? (
      <section data-resume-block>
        <h3 style={heading}>Leadership & Extracurricular Activities</h3>
        <BulletLines text={leadershipText} color={bodyInk} fontSize={sz(9.2, scale)} />
      </section>
    ) : null,
    languages: data.languages && data.languages.length > 0 ? (
      <section data-resume-block>
        <h3 style={heading}>Languages</h3>
        <p style={{ margin: 0, color: bodyInk, fontSize: sz(9.3, scale) }}>
          {data.languages.map((l) => `${l.language}${l.proficiency ? ` (${l.proficiency})` : ""}`).join("  •  ")}
        </p>
      </section>
    ) : null,
  };

  for (const cs of data.customSections || []) {
    if (consumedCustomIds.has(cs.id)) continue;
    if (!cs.title?.trim() && !cs.content?.trim()) continue;
    const key = `custom:${cs.id}`;
    sections[key] = (
      <section data-resume-block>
        <h3 style={heading}>{cs.title || "Additional Section"}</h3>
        {cs.content ? <BulletLines text={cs.content} fontSize={sz(9.2, scale)} color={bodyInk} /> : null}
      </section>
    );
  }

  const academicDefaultOrder = [
    "summary",
    "education",
    "experience",
    "projects",
    "skills",
    "achievements",
    "certifications",
    "publications",
    "relevantCoursework",
    "leadership",
    "languages",
    ...(data.customSections || [])
      .filter((cs) => !consumedCustomIds.has(cs.id) && (cs.title?.trim() || cs.content?.trim()))
      .map((cs) => `custom:${cs.id}`),
  ];

  const orderedKeys = getOrderedSectionKeys(data, academicDefaultOrder);
  const links = [data.linkedin, data.github, data.portfolio, data.website]
    .filter(Boolean)
    .map((u) => u.replace(/^https?:\/\/(www\.)?/, ""));

  return (
    <div
      style={{
        background: "#ffffff",
        color: primaryInk,
        padding: "26px 32px",
        fontSize: sz(9.5, scale),
        lineHeight: 1.46,
        fontFamily: fontFamily || SERIF_STACK,
        minHeight: `${A4_MIN_HEIGHT_PX}px`,
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <header
        data-resume-block
        style={{
          borderBottom: `1.5px solid ${primaryInk}`,
          paddingBottom: "8px",
          marginBottom: "11px",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "14px", flexWrap: "wrap" }}>
          <div style={{ minWidth: 0, flex: "1 1 260px" }}>
            <h2 style={{ fontSize: sz(20, scale), fontWeight: 700, color: primaryInk, margin: 0, lineHeight: 1.18 }}>
              {data.name || "Your Name"}
            </h2>
            {data.targetJobTitle && (
              <p style={{ fontSize: sz(9.6, scale), color: mutedInk, fontWeight: 600, margin: "2px 0 0" }}>
                {data.targetJobTitle}
              </p>
            )}
            {(data.location || links.length > 0) && (
              <p style={{ fontSize: sz(8.7, scale), color: mutedInk, margin: "3px 0 0", overflowWrap: "anywhere" }}>
                {[data.location, ...links].filter(Boolean).join("  |  ")}
              </p>
            )}
          </div>
          {(data.email || data.phone) && (
            <div style={{ textAlign: "right", fontSize: sz(8.8, scale), color: mutedInk, lineHeight: 1.45, flexShrink: 0 }}>
              {data.email && <p style={{ margin: 0 }}>{data.email}</p>}
              {data.phone && <p style={{ margin: 0 }}>{data.phone}</p>}
            </div>
          )}
        </div>
      </header>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "11px" }}>
        {orderedKeys.map((key) => (sections[key] ? <div key={key}>{sections[key]}</div> : null))}
      </div>
    </div>
  );
};

/* ─── Backwards-compatible aliases ─── */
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
  "classic-academic": ClassicAcademicResume,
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
  const scale = fontSize ? Math.max(0.75, Math.min(1.4, fontSize / 10)) : 1;
  const wrapperStyle: React.CSSProperties = {
    background: "#ffffff",
    color: textColor || "#0f172a",
    wordSpacing: "normal",
    letterSpacing: "normal",
    fontVariantLigatures: "none",
    fontKerning: "normal",
  };
  if (fontFamily) wrapperStyle.fontFamily = fontFamily;

  const effectiveData: ResumeData = {
    ...data,
    targetJobTitle: data.headline || data.targetJobTitle,
  };

  return (
    <div style={wrapperStyle}>
      <SelectedTheme
        data={effectiveData}
        accent={accent}
        textColor={textColor}
        borderColor={borderColor}
        scale={scale}
        fontFamily={fontFamily}
      />
    </div>
  );
};
