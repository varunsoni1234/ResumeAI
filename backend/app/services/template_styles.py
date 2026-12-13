from __future__ import annotations

from dataclasses import dataclass
import re
from typing import Any


_HEX_COLOR_RE = re.compile(r"^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})$")


@dataclass(frozen=True)
class TemplateSpec:
    id: str
    label: str
    layout: str  # "single" | "two_col_left"
    header_style: str  # "centered" | "banner" | "left_rule" | "tinted_band" | "clean_rule" | "sidebar" | "academic_split"
    font_kind: str  # "sans" | "serif"
    accent: str
    text_color: str
    border_color: str
    muted_color: str
    sidebar_bg: str
    base_font_size: float
    default_section_order: tuple[str, ...]
    sidebar_sections: tuple[str, ...] = ("skills", "education", "certifications", "languages")
    sidebar_text_mode: str = "dark"  # "dark" | "inverse"


_STD_ORDER = ("summary", "experience", "skills", "projects", "education", "certifications", "achievements", "languages")
_FRESHER_ORDER = ("summary", "education", "skills", "projects", "experience", "certifications", "achievements", "languages")
_ACADEMIC_ORDER = ("summary", "education", "experience", "projects", "certifications", "achievements", "skills", "languages")
_CLASSIC_ACADEMIC_ORDER = (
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
)

_TEMPLATES: dict[str, TemplateSpec] = {
    "classic": TemplateSpec(
        id="classic",
        label="Executive Classic",
        layout="single",
        header_style="centered",
        font_kind="serif",
        accent="#1e3a8a",
        text_color="#111827",
        border_color="#1e3a8a",
        muted_color="#4b5563",
        sidebar_bg="#f8fafc",
        base_font_size=10.0,
        default_section_order=_STD_ORDER,
    ),
    "modern": TemplateSpec(
        id="modern",
        label="Modern Corporate",
        layout="two_col_left",
        header_style="sidebar",
        font_kind="sans",
        accent="#2563eb",
        text_color="#0f172a",
        border_color="#cbd5e1",
        muted_color="#475569",
        sidebar_bg="#2563eb",
        base_font_size=9.8,
        default_section_order=_STD_ORDER,
        sidebar_text_mode="inverse",
    ),
    "software-engineer": TemplateSpec(
        id="software-engineer",
        label="Software Engineer",
        layout="two_col_left",
        header_style="banner",
        font_kind="sans",
        accent="#4338ca",
        text_color="#0f172a",
        border_color="#c7d2fe",
        muted_color="#475569",
        sidebar_bg="#f8fafc",
        base_font_size=9.6,
        default_section_order=_STD_ORDER,
    ),
    "data-scientist": TemplateSpec(
        id="data-scientist",
        label="Data & AI / ML",
        layout="single",
        header_style="left_rule",
        font_kind="sans",
        accent="#0284c7",
        text_color="#0f172a",
        border_color="#0284c7",
        muted_color="#475569",
        sidebar_bg="#f0f9ff",
        base_font_size=9.8,
        default_section_order=_STD_ORDER,
    ),
    "marketing-sales": TemplateSpec(
        id="marketing-sales",
        label="Growth & Marketing",
        layout="single",
        header_style="tinted_band",
        font_kind="sans",
        accent="#ea580c",
        text_color="#1c1917",
        border_color="#ea580c",
        muted_color="#57534e",
        sidebar_bg="#fff7ed",
        base_font_size=9.8,
        default_section_order=_STD_ORDER,
    ),
    "finance-accounting": TemplateSpec(
        id="finance-accounting",
        label="Wall Street Traditional",
        layout="single",
        header_style="centered",
        font_kind="serif",
        accent="#334155",
        text_color="#0f172a",
        border_color="#334155",
        muted_color="#475569",
        sidebar_bg="#f8fafc",
        base_font_size=9.8,
        default_section_order=_STD_ORDER,
    ),
    "fresher": TemplateSpec(
        id="fresher",
        label="Graduate / Entry-Level",
        layout="single",
        header_style="banner",
        font_kind="sans",
        accent="#059669",
        text_color="#0f172a",
        border_color="#059669",
        muted_color="#475569",
        sidebar_bg="#ecfdf5",
        base_font_size=9.8,
        default_section_order=_FRESHER_ORDER,
    ),
    "creative-design": TemplateSpec(
        id="creative-design",
        label="Editorial Product",
        layout="two_col_left",
        header_style="clean_rule",
        font_kind="sans",
        accent="#7c3aed",
        text_color="#1e1b4b",
        border_color="#7c3aed",
        muted_color="#4c1d95",
        sidebar_bg="#faf5ff",
        base_font_size=9.8,
        default_section_order=_STD_ORDER,
    ),
    "management-executive": TemplateSpec(
        id="management-executive",
        label="Executive Leadership",
        layout="single",
        header_style="left_rule",
        font_kind="sans",
        accent="#1e40af",
        text_color="#0f172a",
        border_color="#1e40af",
        muted_color="#334155",
        sidebar_bg="#eff6ff",
        base_font_size=10.0,
        default_section_order=_STD_ORDER,
    ),
    "academic-research": TemplateSpec(
        id="academic-research",
        label="Academic & Research CV",
        layout="single",
        header_style="centered",
        font_kind="serif",
        accent="#1e293b",
        text_color="#111827",
        border_color="#1e293b",
        muted_color="#4b5563",
        sidebar_bg="#f8fafc",
        base_font_size=9.8,
        default_section_order=_ACADEMIC_ORDER,
    ),
    "classic-academic": TemplateSpec(
        id="classic-academic",
        label="Classic Academic",
        layout="single",
        header_style="academic_split",
        font_kind="serif",
        accent="#111827",
        text_color="#111827",
        border_color="#1f2937",
        muted_color="#374151",
        sidebar_bg="#ffffff",
        base_font_size=9.6,
        default_section_order=_CLASSIC_ACADEMIC_ORDER,
    ),
}

_ALIASES: dict[str, str] = {
    "experienced": "management-executive",
    "compact": "finance-accounting",
    "technical": "creative-design",
    "ml-engineer": "data-scientist",
    "devops": "software-engineer",
}


def sanitize_hex(raw: Any, fallback: str) -> str:
    val = str(raw or "").strip()
    if not _HEX_COLOR_RE.match(val):
        return fallback
    if len(val) == 4:
        return "#" + "".join(ch * 2 for ch in val[1:])
    return val.lower()


def resolve_template_spec(theme_id: str, styling: dict[str, Any] | None = None) -> TemplateSpec:
    """Resolve template spec by theme ID (or legacy alias) merged with safe user styling overrides."""
    normalized = (theme_id or "classic").strip().lower()
    resolved_id = _ALIASES.get(normalized, normalized)
    base = _TEMPLATES.get(resolved_id, _TEMPLATES["classic"])
    style_dict = styling or {}

    accent = sanitize_hex(style_dict.get("customAccent"), base.accent)
    text_color = sanitize_hex(style_dict.get("customTextColor"), base.text_color)
    border_color = sanitize_hex(style_dict.get("customBorderColor"), accent if style_dict.get("customAccent") else base.border_color)

    font_kind = base.font_kind
    custom_font = str(style_dict.get("customFontFamily") or "").lower()
    if "serif" in custom_font or "georgia" in custom_font or "times" in custom_font:
        font_kind = "serif"
    elif "sans" in custom_font or "inter" in custom_font or "arial" in custom_font or "calibri" in custom_font:
        font_kind = "sans"

    font_size = base.base_font_size
    try:
        raw_sz = style_dict.get("customFontSize")
        if raw_sz is not None:
            numeric = float(raw_sz)
            # UI slider may store px (~10-14) or % scale (~85-115); normalize cleanly
            if numeric > 30:
                font_size = max(8.5, min(11.5, base.base_font_size * (numeric / 100.0)))
            elif 8.0 <= numeric <= 13.0:
                font_size = numeric
    except (TypeError, ValueError):
        pass

    sidebar_bg = accent if base.sidebar_text_mode == "inverse" else base.sidebar_bg

    return TemplateSpec(
        id=base.id,
        label=base.label,
        layout=base.layout,
        header_style=base.header_style,
        font_kind=font_kind,
        accent=accent,
        text_color=text_color,
        border_color=border_color,
        muted_color=base.muted_color,
        sidebar_bg=sidebar_bg,
        base_font_size=round(font_size, 2),
        default_section_order=base.default_section_order,
        sidebar_sections=base.sidebar_sections,
        sidebar_text_mode=base.sidebar_text_mode,
    )


def parse_bullets(raw_text: str | None) -> list[str]:
    """Split multi-line resume descriptions cleanly while stripping duplicate bullet prefixes."""
    if not raw_text:
        return []
    lines = []
    for line in str(raw_text).splitlines():
        clean = re.sub(r"^[•\-*▸\u2022]+\s*", "", line.strip()).strip()
        if clean:
            lines.append(clean)
    return lines


def get_ordered_visible_sections(data: dict[str, Any], spec: TemplateSpec) -> list[str]:
    """Return ordered, non-hidden resume sections including custom sections."""
    hidden = {str(s) for s in (data.get("hiddenSections") or []) if s}
    available = list(spec.default_section_order)

    # Append custom sections when present
    custom_items = [c for c in (data.get("customSections") or []) if isinstance(c, dict) and str(c.get("title") or "").strip()]
    custom_keys = [f"custom:{c.get('id') or idx}" for idx, c in enumerate(custom_items)]
    available.extend(custom_keys)

    custom_order = [str(k) for k in (data.get("sectionOrder") or []) if k]
    ordered: list[str] = []
    seen: set[str] = set()
    for key in custom_order or available:
        if key in available and key not in hidden and key not in seen:
            ordered.append(key)
            seen.add(key)
    for key in available:
        if key not in seen and key not in hidden:
            ordered.append(key)
            seen.add(key)
    return ordered


def normalize_resume_data(data: dict[str, Any]) -> dict[str, Any]:
    """Produce a sanitized dict with predictable field types for both PDF and DOCX exporters."""
    exp = [
        {
            "company": str(item.get("company") or "").strip(),
            "role": str(item.get("role") or "").strip(),
            "period": str(item.get("period") or "").strip(),
            "location": str(item.get("location") or "").strip(),
            "desc": str(item.get("desc") or "").strip(),
        }
        for item in (data.get("experience") or [])
        if isinstance(item, dict)
        and any(str(item.get(f) or "").strip() for f in ("company", "role", "desc"))
    ]
    edu = [
        {
            "school": str(item.get("school") or "").strip(),
            "degree": str(item.get("degree") or "").strip(),
            "year": str(item.get("year") or "").strip(),
            "location": str(item.get("location") or "").strip(),
        }
        for item in (data.get("education") or [])
        if isinstance(item, dict)
        and any(str(item.get(f) or "").strip() for f in ("school", "degree"))
    ]
    proj = [
        {
            "name": str(item.get("name") or "").strip(),
            "tech": str(item.get("tech") or "").strip(),
            "period": str(item.get("period") or "").strip(),
            "location": str(item.get("location") or "").strip(),
            "desc": str(item.get("desc") or "").strip(),
        }
        for item in (data.get("projects") or [])
        if isinstance(item, dict)
        and any(str(item.get(f) or "").strip() for f in ("name", "desc"))
    ]
    certs = [
        {
            "name": str(item.get("name") or "").strip(),
            "issuer": str(item.get("issuer") or "").strip(),
            "year": str(item.get("year") or "").strip(),
        }
        for item in (data.get("certifications") or [])
        if isinstance(item, dict) and str(item.get("name") or "").strip()
    ]
    achievements = [
        {
            "title": str(item.get("title") or "").strip(),
            "issuer": str(item.get("issuer") or "").strip(),
            "year": str(item.get("year") or "").strip(),
            "desc": str(item.get("desc") or "").strip(),
        }
        for item in (data.get("achievements") or [])
        if isinstance(item, dict) and (str(item.get("title") or "").strip() or str(item.get("desc") or "").strip())
    ]
    langs = [
        {
            "language": str(item.get("language") or "").strip(),
            "proficiency": str(item.get("proficiency") or "").strip(),
        }
        for item in (data.get("languages") or [])
        if isinstance(item, dict) and str(item.get("language") or "").strip()
    ]
    custom_sections = [
        {
            "id": str(item.get("id") or idx),
            "title": str(item.get("title") or "").strip(),
            "content": str(item.get("content") or "").strip(),
        }
        for idx, item in enumerate(data.get("customSections") or [])
        if isinstance(item, dict) and str(item.get("title") or "").strip() and str(item.get("content") or "").strip()
    ]
    raw_skills = str(data.get("skills") or "").strip()
    skills_list = [
        s.strip()
        for chunk in raw_skills.splitlines()
        for s in chunk.split(",")
        if s.strip()
    ]

    return {
        "name": str(data.get("name") or "").strip() or "Your Name",
        "targetJobTitle": str(data.get("headline") or data.get("targetJobTitle") or "").strip(),
        "email": str(data.get("email") or "").strip(),
        "phone": str(data.get("phone") or "").strip(),
        "location": str(data.get("location") or "").strip(),
        "links": [
            str(data.get(k) or "").strip()
            for k in ("linkedin", "github", "portfolio", "website")
            if str(data.get(k) or "").strip()
        ],
        "summary": str(data.get("summary") or "").strip(),
        "skills": ", ".join(skills_list),
        "skills_raw": raw_skills,
        "skills_list": skills_list,
        "experience": exp,
        "education": edu,
        "projects": proj,
        "certifications": certs,
        "achievements": achievements,
        "languages": langs,
        "publications": str(data.get("publications") or "").strip(),
        "relevantCoursework": str(data.get("relevantCoursework") or "").strip(),
        "leadership": str(data.get("leadership") or "").strip(),
        "customSections": custom_sections,
        "sectionOrder": data.get("sectionOrder") or [],
        "hiddenSections": data.get("hiddenSections") or [],
    }
