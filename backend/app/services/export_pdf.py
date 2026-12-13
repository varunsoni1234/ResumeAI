from __future__ import annotations

from functools import lru_cache
from io import BytesIO
from pathlib import Path
from typing import Any
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.pdfmetrics import registerFontFamily, stringWidth
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    FrameBreak,
    HRFlowable,
    KeepTogether,
    NextPageTemplate,
    PageBreak,
    PageTemplate,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from app.services.template_styles import (
    TemplateSpec,
    get_ordered_visible_sections,
    normalize_resume_data,
    parse_bullets,
    resolve_template_spec,
)


@lru_cache(maxsize=1)
def _register_unicode_fonts() -> dict[str, tuple[str, str]]:
    """
    Register crisp Windows TrueType Unicode fonts (Calibri & Georgia) when available,
    falling back safely to built-in ReportLab families on Linux/container environments.
    """
    font_map: dict[str, tuple[str, str]] = {
        "sans": ("Helvetica", "Helvetica-Bold"),
        "serif": ("Times-Roman", "Times-Bold"),
    }

    fonts_dir = Path("C:/Windows/Fonts")
    candidates = [
        ("sans", "ResumeSans", ("calibri.ttf", "calibrib.ttf", "calibrii.ttf", "calibriz.ttf")),
        ("serif", "ResumeSerif", ("georgia.ttf", "georgiab.ttf", "georgiai.ttf", "georgiaz.ttf")),
    ]
    for kind, family, files in candidates:
        reg, bold, ital, bi = [fonts_dir / f for f in files]
        if reg.exists() and bold.exists():
            try:
                pdfmetrics.registerFont(TTFont(f"{family}", str(reg)))
                pdfmetrics.registerFont(TTFont(f"{family}-Bold", str(bold)))
                pdfmetrics.registerFont(TTFont(f"{family}-Italic", str(ital if ital.exists() else reg)))
                pdfmetrics.registerFont(TTFont(f"{family}-BoldItalic", str(bi if bi.exists() else bold)))
                registerFontFamily(
                    family,
                    normal=family,
                    bold=f"{family}-Bold",
                    italic=f"{family}-Italic",
                    boldItalic=f"{family}-BoldItalic",
                )
                font_map[kind] = (family, f"{family}-Bold")
            except Exception:
                continue

    return font_map


def _safe_text(raw: str | None) -> str:
    """Escape XML entities cleanly for ReportLab Paragraph markup."""
    if not raw:
        return ""
    cleaned = str(raw).replace("\r\n", "\n").replace("\r", "\n")
    return escape(cleaned)


def _display_url(url: str) -> str:
    cleaned = str(url or "").strip()
    if cleaned.startswith("https://www."):
        return cleaned[12:]
    if cleaned.startswith("http://www."):
        return cleaned[11:]
    if cleaned.startswith("https://"):
        return cleaned[8:]
    if cleaned.startswith("http://"):
        return cleaned[7:]
    return cleaned


def _blend_tint(hex_color: str, alpha_white: float = 0.90) -> colors.Color:
    c = colors.HexColor(hex_color)
    return colors.Color(
        c.red * (1 - alpha_white) + alpha_white,
        c.green * (1 - alpha_white) + alpha_white,
        c.blue * (1 - alpha_white) + alpha_white,
    )


def _build_styles(spec: TemplateSpec, font_regular: str, font_bold: str) -> dict[str, ParagraphStyle]:
    sz = spec.base_font_size
    tc = colors.HexColor(spec.text_color)
    ac = colors.HexColor(spec.accent)
    mc = colors.HexColor(spec.muted_color)
    inv_white = colors.white
    inv_soft = colors.Color(1, 1, 1, 0.90)
    inv_muted = colors.Color(1, 1, 1, 0.84)

    return {
        "name_center": ParagraphStyle(
            "NameCenter", fontName=font_bold, fontSize=20, leading=24, textColor=tc, alignment=TA_CENTER, spaceAfter=2
        ),
        "name_left": ParagraphStyle(
            "NameLeft", fontName=font_bold, fontSize=19, leading=23, textColor=tc, alignment=TA_LEFT, spaceAfter=2
        ),
        "name_banner": ParagraphStyle(
            "NameBanner", fontName=font_bold, fontSize=19, leading=23, textColor=colors.white, alignment=TA_LEFT, spaceAfter=2
        ),
        "name_sidebar": ParagraphStyle(
            "NameSidebar", fontName=font_bold, fontSize=18, leading=21.5, textColor=inv_white, alignment=TA_LEFT, spaceAfter=2
        ),
        "role_center": ParagraphStyle(
            "RoleCenter", fontName=font_bold, fontSize=10.2, leading=13, textColor=ac, alignment=TA_CENTER, spaceAfter=3
        ),
        "role_left": ParagraphStyle(
            "RoleLeft", fontName=font_bold, fontSize=10.2, leading=13, textColor=ac, alignment=TA_LEFT, spaceAfter=3
        ),
        "role_banner": ParagraphStyle(
            "RoleBanner", fontName=font_regular, fontSize=10.2, leading=13, textColor=colors.Color(1, 1, 1, 0.92), alignment=TA_LEFT, spaceAfter=3
        ),
        "role_sidebar": ParagraphStyle(
            "RoleSidebar", fontName=font_bold, fontSize=9.4, leading=12.5, textColor=inv_soft, alignment=TA_LEFT, spaceAfter=4
        ),
        "meta_center": ParagraphStyle(
            "MetaCenter", fontName=font_regular, fontSize=8.8, leading=12, textColor=mc, alignment=TA_CENTER
        ),
        "meta_left": ParagraphStyle(
            "MetaLeft", fontName=font_regular, fontSize=8.8, leading=12, textColor=mc, alignment=TA_LEFT
        ),
        "meta_right": ParagraphStyle(
            "MetaRight", fontName=font_regular, fontSize=8.8, leading=12, textColor=mc, alignment=TA_RIGHT
        ),
        "meta_banner": ParagraphStyle(
            "MetaBanner", fontName=font_regular, fontSize=8.6, leading=11.5, textColor=colors.Color(1, 1, 1, 0.90), alignment=TA_LEFT
        ),
        "meta_sidebar": ParagraphStyle(
            "MetaSidebar", fontName=font_regular, fontSize=8.4, leading=11.8, textColor=inv_muted, alignment=TA_LEFT, spaceAfter=1
        ),
        "section_heading": ParagraphStyle(
            "SectionHeading",
            fontName=font_bold,
            fontSize=sz,
            leading=13,
            textColor=ac,
            spaceBefore=7,
            spaceAfter=3,
            keepWithNext=True,
        ),
        "section_heading_inverse": ParagraphStyle(
            "SectionHeadingInverse",
            fontName=font_bold,
            fontSize=sz - 0.5,
            leading=12,
            textColor=inv_white,
            spaceBefore=9,
            spaceAfter=3,
            keepWithNext=True,
        ),
        "entry_title": ParagraphStyle(
            "EntryTitle", fontName=font_bold, fontSize=sz + 0.1, leading=13, textColor=tc, keepWithNext=True
        ),
        "entry_title_inverse": ParagraphStyle(
            "EntryTitleInverse", fontName=font_bold, fontSize=sz - 0.5, leading=12, textColor=inv_white, keepWithNext=True
        ),
        "entry_sub": ParagraphStyle(
            "EntrySub", fontName=font_bold, fontSize=sz - 0.5, leading=12, textColor=ac, keepWithNext=True, spaceAfter=2
        ),
        "entry_date": ParagraphStyle(
            "EntryDate", fontName=font_regular, fontSize=sz - 0.9, leading=12, textColor=mc, alignment=TA_RIGHT
        ),
        "body": ParagraphStyle(
            "Body", fontName=font_regular, fontSize=sz - 0.3, leading=13.6, textColor=tc, spaceAfter=3
        ),
        "body_inverse": ParagraphStyle(
            "BodyInverse", fontName=font_regular, fontSize=sz - 0.6, leading=12.4, textColor=inv_soft, spaceAfter=2
        ),
        "bullet": ParagraphStyle(
            "Bullet",
            fontName=font_regular,
            fontSize=sz - 0.4,
            leading=13.2,
            textColor=tc,
            leftIndent=10,
            firstLineIndent=-8,
            spaceAfter=2,
        ),
        "muted": ParagraphStyle(
            "Muted", fontName=font_regular, fontSize=sz - 0.8, leading=11.5, textColor=mc, spaceAfter=2
        ),
        "muted_inverse": ParagraphStyle(
            "MutedInverse", fontName=font_regular, fontSize=sz - 1.0, leading=11.2, textColor=inv_muted, spaceAfter=2
        ),
        "chip_inverse": ParagraphStyle(
            "ChipInverse", fontName=font_regular, fontSize=8.0, leading=10.0, textColor=inv_white, alignment=TA_CENTER
        ),
        "chip_accent": ParagraphStyle(
            "ChipAccent", fontName=font_bold, fontSize=8.0, leading=10.0, textColor=ac, alignment=TA_CENTER
        ),
        "chip_neutral": ParagraphStyle(
            "ChipNeutral", fontName=font_regular, fontSize=8.0, leading=10.0, textColor=tc, alignment=TA_CENTER
        ),
    }


def _section_header_flowables(
    title: str,
    spec: TemplateSpec,
    styles: dict[str, ParagraphStyle],
    width: float,
    inverse: bool = False,
) -> list[Any]:
    heading_style = styles["section_heading_inverse"] if inverse else styles["section_heading"]
    rule_color = colors.Color(1, 1, 1, 0.35) if inverse else colors.HexColor(spec.border_color)
    return [
        Paragraph(_safe_text(title.upper()), heading_style),
        HRFlowable(width=width, thickness=0.75, color=rule_color, spaceBefore=0, spaceAfter=5),
    ]


def _two_col_row(left_flowable: Any, right_flowable: Any, left_w: float, right_w: float) -> Table:
    tbl = Table([[left_flowable, right_flowable]], colWidths=[left_w, right_w])
    tbl.setStyle(
        TableStyle(
            [
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 1),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    return tbl


def _wrap_left_accent_box(inner_flowables: list[Any], col_width: float, accent_hex: str) -> Table:
    """Wrap an experience/project entry in a clean left-accent rail matching Modern/Editorial previews."""
    tbl = Table([[inner_flowables]], colWidths=[col_width])
    tbl.setStyle(
        TableStyle(
            [
                ("LINEBEFORE", (0, 0), (0, 0), 2.0, colors.HexColor(accent_hex)),
                ("LEFTPADDING", (0, 0), (0, 0), 8),
                ("RIGHTPADDING", (0, 0), (0, 0), 0),
                ("TOPPADDING", (0, 0), (0, 0), 1),
                ("BOTTOMPADDING", (0, 0), (0, 0), 2),
            ]
        )
    )
    return tbl


def _wrap_card_box(inner_flowables: list[Any], col_width: float, bg_hex: str = "#f8fafc", border_hex: str = "#e2e8f0") -> Table:
    """Wrap a technical project card in a shaded bordered container matching Software/Editorial previews."""
    tbl = Table([[inner_flowables]], colWidths=[col_width])
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, 0), colors.HexColor(bg_hex)),
                ("BOX", (0, 0), (0, 0), 0.6, colors.HexColor(border_hex)),
                ("LEFTPADDING", (0, 0), (0, 0), 8),
                ("RIGHTPADDING", (0, 0), (0, 0), 8),
                ("TOPPADDING", (0, 0), (0, 0), 5),
                ("BOTTOMPADDING", (0, 0), (0, 0), 5),
            ]
        )
    )
    return tbl


def _build_skill_badges_flowables(
    skills_list: list[str],
    spec: TemplateSpec,
    styles: dict[str, ParagraphStyle],
    font_regular: str,
    col_width: float,
    inverse: bool,
) -> list[Any]:
    """Render wrapped rectangular skill badges inside a sidebar without overflowing or colliding."""
    if not skills_list:
        return []

    chip_style = styles["chip_inverse"] if inverse else (styles["chip_accent"] if spec.id == "software-engineer" else styles["chip_neutral"])
    if inverse:
        fill_color = _blend_tint(spec.accent, 0.18)
        border_color = _blend_tint(spec.accent, 0.30)
    elif spec.id == "software-engineer":
        fill_color = _blend_tint(spec.accent, 0.90)
        border_color = _blend_tint(spec.accent, 0.70)
    else:
        fill_color = colors.white
        border_color = _blend_tint(spec.border_color, 0.68)

    gap = 3.5
    rows: list[list[tuple[str, float]]] = []
    cur_row: list[tuple[str, float]] = []
    cur_w = 0.0

    for skill in skills_list:
        txt = str(skill).strip()
        if not txt:
            continue
        text_w = stringWidth(txt, font_regular, 8.0)
        badge_w = min(col_width, max(24.0, text_w + 11.0))
        needed = badge_w if not cur_row else badge_w + gap
        if cur_row and (cur_w + needed > col_width):
            rows.append(cur_row)
            cur_row = [(txt, badge_w)]
            cur_w = badge_w
        else:
            cur_row.append((txt, badge_w))
            cur_w += needed
    if cur_row:
        rows.append(cur_row)

    output: list[Any] = []
    for row_items in rows:
        cells: list[Any] = []
        col_widths: list[float] = []
        style_cmds: list[tuple[Any, ...]] = [
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("LEFTPADDING", (0, 0), (-1, -1), 0),
            ("RIGHTPADDING", (0, 0), (-1, -1), 0),
            ("TOPPADDING", (0, 0), (-1, -1), 0),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
        ]
        col_idx = 0
        used_row_w = 0.0
        for idx, (txt, w) in enumerate(row_items):
            if idx > 0:
                cells.append("")
                col_widths.append(gap)
                used_row_w += gap
                col_idx += 1
            cells.append(Paragraph(_safe_text(txt), chip_style))
            col_widths.append(w)
            used_row_w += w
            style_cmds.extend(
                [
                    ("BACKGROUND", (col_idx, 0), (col_idx, 0), fill_color),
                    ("BOX", (col_idx, 0), (col_idx, 0), 0.5, border_color),
                    ("LEFTPADDING", (col_idx, 0), (col_idx, 0), 4),
                    ("RIGHTPADDING", (col_idx, 0), (col_idx, 0), 4),
                    ("TOPPADDING", (col_idx, 0), (col_idx, 0), 2),
                    ("BOTTOMPADDING", (col_idx, 0), (col_idx, 0), 2),
                ]
            )
            col_idx += 1

        # Add flexible right filler cell so left-aligned row matches col_width cleanly
        rem = col_width - used_row_w
        if rem > 1.0:
            cells.append("")
            col_widths.append(rem)

        row_tbl = Table([cells], colWidths=col_widths)
        row_tbl.setStyle(TableStyle(style_cmds))
        output.append(row_tbl)
        output.append(Spacer(1, 3.5))

    return output


def _build_sidebar_header_flowables(
    data: dict[str, Any],
    spec: TemplateSpec,
    styles: dict[str, ParagraphStyle],
) -> list[Any]:
    """Candidate name, title, contact metadata, and social links placed inside Modern's left blue sidebar."""
    items: list[Any] = [Paragraph(_safe_text(data["name"]), styles["name_sidebar"])]
    if data["targetJobTitle"]:
        items.append(Paragraph(_safe_text(data["targetJobTitle"]), styles["role_sidebar"]))
    items.append(Spacer(1, 4))
    for field_val in (data["email"], data["phone"], data["location"]):
        if field_val:
            items.append(Paragraph(_safe_text(field_val), styles["meta_sidebar"]))
    for link in data["links"]:
        items.append(Paragraph(_safe_text(_display_url(link)), styles["meta_sidebar"]))
    items.append(Spacer(1, 6))
    return items


def _build_header_flowable(data: dict[str, Any], spec: TemplateSpec, styles: dict[str, ParagraphStyle], content_width: float) -> list[Any]:
    if spec.header_style == "sidebar":
        return []

    contact_line = "  |  ".join(p for p in (data["email"], data["phone"], data["location"]) if p)
    links_line = "  |  ".join(_display_url(l) for l in data["links"])

    if spec.header_style == "banner":
        inner = [Paragraph(_safe_text(data["name"]), styles["name_banner"])]
        if data["targetJobTitle"]:
            inner.append(Paragraph(_safe_text(data["targetJobTitle"]), styles["role_banner"]))
        if contact_line:
            inner.append(Paragraph(_safe_text(contact_line), styles["meta_banner"]))
        if links_line:
            inner.append(Paragraph(_safe_text(links_line), styles["meta_banner"]))

        banner_tbl = Table([[inner]], colWidths=[content_width])
        banner_tbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor(spec.accent)),
                    ("LEFTPADDING", (0, 0), (-1, -1), 16),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 16),
                    ("TOPPADDING", (0, 0), (-1, -1), 14),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 14),
                ]
            )
        )
        return [banner_tbl, Spacer(1, 6)]

    if spec.header_style == "tinted_band":
        inner = [Paragraph(_safe_text(data["name"]), styles["name_left"])]
        if data["targetJobTitle"]:
            inner.append(Paragraph(_safe_text(data["targetJobTitle"]), styles["role_left"]))
        if contact_line:
            inner.append(Paragraph(_safe_text(contact_line), styles["meta_left"]))
        if links_line:
            inner.append(Paragraph(_safe_text(links_line), styles["meta_left"]))

        band_tbl = Table([[inner]], colWidths=[content_width])
        band_tbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), _blend_tint(spec.accent, 0.90)),
                    ("LINEBELOW", (0, 0), (-1, -1), 2.0, colors.HexColor(spec.accent)),
                    ("LEFTPADDING", (0, 0), (-1, -1), 14),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 14),
                    ("TOPPADDING", (0, 0), (-1, -1), 12),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 12),
                ]
            )
        )
        return [band_tbl, Spacer(1, 6)]

    if spec.header_style == "academic_split":
        left_items: list[Any] = [Paragraph(_safe_text(data["name"]), styles["name_left"])]
        if data["targetJobTitle"]:
            left_items.append(Paragraph(_safe_text(data["targetJobTitle"]), styles["role_left"]))
        loc_and_links = "  |  ".join(p for p in (data["location"], links_line) if p)
        if loc_and_links:
            left_items.append(Paragraph(_safe_text(loc_and_links), styles["meta_left"]))

        right_items: list[Any] = []
        if data["email"]:
            right_items.append(Paragraph(_safe_text(data["email"]), styles["meta_right"]))
        if data["phone"]:
            right_items.append(Paragraph(_safe_text(data["phone"]), styles["meta_right"]))

        elements: list[Any] = []
        if right_items:
            elements.append(_two_col_row(left_items, right_items, content_width * 0.66, content_width * 0.34))
        else:
            elements.extend(left_items)
        elements.append(
            HRFlowable(
                width=content_width,
                thickness=1.4,
                color=colors.HexColor(spec.border_color),
                spaceBefore=4,
                spaceAfter=5,
            )
        )
        return elements

    is_centered = spec.header_style == "centered"
    name_style = styles["name_center"] if is_centered else styles["name_left"]
    role_style = styles["role_center"] if is_centered else styles["role_left"]
    meta_style = styles["meta_center"] if is_centered else styles["meta_left"]

    elements: list[Any] = [Paragraph(_safe_text(data["name"]), name_style)]
    if data["targetJobTitle"]:
        elements.append(Paragraph(_safe_text(data["targetJobTitle"]), role_style))
    if contact_line:
        elements.append(Paragraph(_safe_text(contact_line), meta_style))
    if links_line:
        elements.append(Paragraph(_safe_text(links_line), meta_style))
    rule_thickness = 2.5 if spec.header_style == "clean_rule" else 1.8
    elements.append(
        HRFlowable(
            width=content_width,
            thickness=rule_thickness,
            color=colors.HexColor(spec.accent if spec.header_style in ("clean_rule", "left_rule") else spec.border_color),
            spaceBefore=6,
            spaceAfter=6,
        )
    )
    return elements


def _section_label(section_key: str, spec: TemplateSpec, compact_sidebar: bool) -> str:
    if spec.id == "modern":
        labels = {
            "summary": "Executive Profile",
            "skills": "Core Competencies",
            "experience": "Professional Experience",
            "projects": "Key Initiatives & Projects",
            "education": "Education",
            "certifications": "Certifications",
            "achievements": "Achievements & Awards",
            "languages": "Languages",
        }
        return labels.get(section_key, section_key.title())

    if spec.id == "software-engineer":
        labels = {
            "summary": "Engineering Profile",
            "skills": "Tech Stack",
            "experience": "Experience",
            "projects": "Technical Projects",
            "education": "Education",
            "certifications": "Certifications",
            "achievements": "Achievements & Awards",
            "languages": "Languages",
        }
        return labels.get(section_key, section_key.title())

    if spec.id == "creative-design":
        labels = {
            "summary": "Profile",
            "skills": "Skills & Tools",
            "experience": "Experience",
            "projects": "Selected Projects",
            "education": "Education",
            "certifications": "Certifications",
            "achievements": "Achievements & Awards",
            "languages": "Languages",
        }
        return labels.get(section_key, section_key.title())

    if spec.id == "classic-academic":
        labels = {
            "summary": "Professional Summary",
            "education": "Education",
            "experience": "Experience",
            "projects": "Projects",
            "skills": "Technical Skills",
            "achievements": "Achievements",
            "certifications": "Certifications",
            "publications": "Publications",
            "relevantCoursework": "Relevant Coursework",
            "leadership": "Leadership & Extracurricular Activities",
            "languages": "Languages",
        }
        return labels.get(section_key, section_key.title())

    defaults = {
        "summary": "Professional Summary",
        "skills": "Tech Stack & Skills" if compact_sidebar else "Core Skills",
        "experience": "Work Experience",
        "projects": "Key Projects",
        "education": "Education",
        "certifications": "Certifications",
        "achievements": "Achievements & Awards",
        "publications": "Publications",
        "relevantCoursework": "Relevant Coursework",
        "leadership": "Leadership & Extracurricular Activities",
        "languages": "Languages",
    }
    return defaults.get(section_key, section_key.title())


def _academic_custom_map(data: dict[str, Any]) -> tuple[dict[str, list[str]], set[str]]:
    mapped: dict[str, list[str]] = {"publications": [], "relevantCoursework": [], "leadership": []}
    consumed: set[str] = set()
    for idx, cs in enumerate(data.get("customSections") or []):
        title = str(cs.get("title") or "").strip().lower()
        content = str(cs.get("content") or "").strip()
        if not content:
            continue
        cid = str(cs.get("id") or idx)
        if "publication" in title:
            mapped["publications"].append(content)
            consumed.add(cid)
        elif "coursework" in title or "courses" in title:
            mapped["relevantCoursework"].append(content)
            consumed.add(cid)
        elif "leadership" in title or "extracurricular" in title:
            mapped["leadership"].append(content)
            consumed.add(cid)
    return mapped, consumed


def _render_section_blocks(
    section_key: str,
    data: dict[str, Any],
    spec: TemplateSpec,
    styles: dict[str, ParagraphStyle],
    col_width: float,
    font_regular: str,
    compact_sidebar: bool = False,
) -> list[Any]:
    """
    Render a logical resume section into individually splittable KeepTogether flowable blocks.
    """
    blocks: list[Any] = []
    inverse = compact_sidebar and spec.sidebar_text_mode == "inverse"
    heading_title = _section_label(section_key, spec, compact_sidebar)
    body_style = styles["body_inverse"] if inverse else styles["body"]
    title_style = styles["entry_title_inverse"] if inverse else styles["entry_title"]
    muted_style = styles["muted_inverse"] if inverse else styles["muted"]

    if section_key == "summary" and data["summary"]:
        header = _section_header_flowables(heading_title, spec, styles, col_width, inverse=inverse)
        blocks.append(KeepTogether(header + [Paragraph(_safe_text(data["summary"]), body_style), Spacer(1, 4)]))
        return blocks

    if section_key == "skills" and data["skills"]:
        header = _section_header_flowables(heading_title, spec, styles, col_width, inverse=inverse)
        if compact_sidebar:
            chip_rows = _build_skill_badges_flowables(
                data["skills_list"], spec, styles, font_regular, col_width, inverse=inverse
            )
            if chip_rows:
                # Attach heading + first skill row together, then let additional rows wrap across pages if huge
                blocks.append(KeepTogether(header + chip_rows[:2]))
                for idx in range(2, len(chip_rows), 2):
                    blocks.append(KeepTogether(chip_rows[idx : idx + 2]))
                return blocks
        if spec.id == "classic-academic":
            raw_lines = [ln.strip() for ln in str(data.get("skills_raw") or "").splitlines() if ln.strip()]
            if len(raw_lines) > 1 and any(":" in ln for ln in raw_lines):
                cat_flows: list[Any] = list(header)
                for ln in raw_lines:
                    clean_ln = ln.lstrip("•-*▸ ").strip()
                    if ":" in clean_ln and clean_ln.index(":") < 28:
                        k_part, v_part = clean_ln.split(":", 1)
                        cat_flows.append(Paragraph(f"•  <b>{_safe_text(k_part.strip())}:</b> {_safe_text(v_part.strip())}", styles["bullet"]))
                    else:
                        cat_flows.append(Paragraph(f"•  {_safe_text(clean_ln)}", styles["bullet"]))
                blocks.append(KeepTogether(cat_flows + [Spacer(1, 3)]))
                return blocks
        blocks.append(KeepTogether(header + [Paragraph(_safe_text(data["skills"]), body_style), Spacer(1, 3)]))
        return blocks

    if section_key == "experience" and data["experience"]:
        for idx, exp in enumerate(data["experience"]):
            item_flow: list[Any] = []
            entry_inner: list[Any] = []
            inner_w = col_width - 10.0 if (not compact_sidebar and spec.id in ("modern", "creative-design")) else col_width
            if spec.id == "classic-academic":
                loc_str = str(exp.get("location") or "").strip()
                left_top = Paragraph(_safe_text(exp["company"] or exp["role"] or "Experience"), title_style)
                right_top = Paragraph(_safe_text(loc_str or exp["period"]), styles["entry_date"])
                entry_inner.append(_two_col_row(left_top, right_top, inner_w * 0.68, inner_w * 0.32))
                role_txt = exp["role"] if exp["company"] else ""
                period_txt = exp["period"] if loc_str else ""
                if role_txt or period_txt:
                    left_sub = Paragraph(f"<i>{_safe_text(role_txt)}</i>", body_style) if role_txt else Spacer(1, 1)
                    right_sub = Paragraph(f"<i>{_safe_text(period_txt)}</i>", styles["entry_date"]) if period_txt else Spacer(1, 1)
                    entry_inner.append(_two_col_row(left_sub, right_sub, inner_w * 0.68, inner_w * 0.32))
            else:
                title_p = Paragraph(_safe_text(exp["role"] or "Role"), title_style)
                date_p = Paragraph(_safe_text(exp["period"]), styles["entry_date"])
                entry_inner.append(_two_col_row(title_p, date_p, inner_w * 0.72, inner_w * 0.28))
                if exp["company"]:
                    entry_inner.append(Paragraph(_safe_text(exp["company"]), styles["entry_sub"]))
            for bullet in parse_bullets(exp["desc"]):
                entry_inner.append(Paragraph(f"•  {_safe_text(bullet)}", styles["bullet"]))

            if not compact_sidebar and spec.id in ("modern", "creative-design"):
                wrapped_entry: Any = _wrap_left_accent_box(entry_inner, col_width, spec.border_color if spec.id == "modern" else spec.accent)
                body_items = [wrapped_entry, Spacer(1, 5)]
            else:
                body_items = entry_inner + [Spacer(1, 5)]

            if idx == 0:
                item_flow.extend(_section_header_flowables(heading_title, spec, styles, col_width, inverse=inverse))
            item_flow.extend(body_items)
            blocks.append(KeepTogether(item_flow))
        return blocks

    if section_key == "projects" and data["projects"]:
        for idx, proj in enumerate(data["projects"]):
            item_flow = []
            card_mode = not compact_sidebar and spec.id in ("software-engineer", "creative-design")
            inner_w = col_width - 16.0 if card_mode else col_width
            entry_inner: list[Any] = []
            title_p = Paragraph(_safe_text(proj["name"] or "Project"), title_style)
            if spec.id == "classic-academic":
                right_meta = " • ".join(p for p in (proj.get("period"), proj.get("location")) if p)
                if right_meta:
                    entry_inner.append(_two_col_row(title_p, Paragraph(_safe_text(right_meta), styles["entry_date"]), inner_w * 0.68, inner_w * 0.32))
                else:
                    entry_inner.append(title_p)
                if proj["tech"]:
                    entry_inner.append(Paragraph(f"<i>Tech Stack: {_safe_text(proj['tech'])}</i>", muted_style))
            else:
                tech_p = Paragraph(_safe_text(proj["tech"]), styles["entry_date"])
                if proj["tech"] and not compact_sidebar and not card_mode:
                    entry_inner.append(_two_col_row(title_p, tech_p, inner_w * 0.62, inner_w * 0.38))
                else:
                    entry_inner.append(title_p)
                    if proj["tech"]:
                        entry_inner.append(Paragraph(_safe_text(proj["tech"]), styles["entry_sub"]))
            for bullet in parse_bullets(proj["desc"]):
                entry_inner.append(Paragraph(f"•  {_safe_text(bullet)}", styles["bullet"]))

            if card_mode:
                bg = "#ffffff" if spec.id == "creative-design" else "#f8fafc"
                border = "#e4e4e7" if spec.id == "creative-design" else "#e2e8f0"
                body_items = [_wrap_card_box(entry_inner, col_width, bg_hex=bg, border_hex=border), Spacer(1, 5)]
            else:
                body_items = entry_inner + [Spacer(1, 4)]

            if idx == 0:
                item_flow.extend(_section_header_flowables(heading_title, spec, styles, col_width, inverse=inverse))
            item_flow.extend(body_items)
            blocks.append(KeepTogether(item_flow))
        return blocks

    if section_key == "education" and data["education"]:
        for idx, edu in enumerate(data["education"]):
            item_flow = []
            if idx == 0:
                item_flow.extend(_section_header_flowables(heading_title, spec, styles, col_width, inverse=inverse))
            if spec.id == "classic-academic":
                loc_str = str(edu.get("location") or "").strip()
                left_top = Paragraph(_safe_text(edu["school"] or edu["degree"] or "Education"), title_style)
                right_top = Paragraph(_safe_text(loc_str or edu["year"]), styles["entry_date"])
                item_flow.append(_two_col_row(left_top, right_top, col_width * 0.70, col_width * 0.30))
                deg_txt = edu["degree"] if edu["school"] else ""
                yr_txt = edu["year"] if loc_str else ""
                if deg_txt or yr_txt:
                    left_sub = Paragraph(f"<i>{_safe_text(deg_txt)}</i>", body_style) if deg_txt else Spacer(1, 1)
                    right_sub = Paragraph(f"<i>{_safe_text(yr_txt)}</i>", styles["entry_date"]) if yr_txt else Spacer(1, 1)
                    item_flow.append(_two_col_row(left_sub, right_sub, col_width * 0.70, col_width * 0.30))
            elif compact_sidebar:
                deg_p = Paragraph(_safe_text(edu["degree"] or "Degree"), title_style)
                item_flow.append(deg_p)
                sub_parts = " — ".join(p for p in (edu["school"], edu["year"]) if p)
                if sub_parts:
                    item_flow.append(Paragraph(_safe_text(sub_parts), muted_style))
            else:
                deg_p = Paragraph(_safe_text(edu["degree"] or "Degree"), title_style)
                year_p = Paragraph(_safe_text(edu["year"]), styles["entry_date"])
                item_flow.append(_two_col_row(deg_p, year_p, col_width * 0.78, col_width * 0.22))
                if edu["school"]:
                    item_flow.append(Paragraph(_safe_text(edu["school"]), muted_style))
            item_flow.append(Spacer(1, 3))
            blocks.append(KeepTogether(item_flow))
        return blocks

    if section_key == "certifications" and data["certifications"]:
        items: list[Any] = _section_header_flowables(heading_title, spec, styles, col_width, inverse=inverse)
        for c in data["certifications"]:
            if spec.id == "classic-academic":
                left_txt = f"•  <b>{_safe_text(c['name'])}</b>" + (f" — {_safe_text(c['issuer'])}" if c["issuer"] else "")
                left_p = Paragraph(left_txt, styles["bullet"])
                if c["year"]:
                    items.append(_two_col_row(left_p, Paragraph(_safe_text(c["year"]), styles["entry_date"]), col_width * 0.80, col_width * 0.20))
                else:
                    items.append(left_p)
            else:
                line = f"<b>{_safe_text(c['name'])}</b>"
                if c["issuer"]:
                    line += f" — {_safe_text(c['issuer'])}"
                if c["year"]:
                    line += f" ({_safe_text(c['year'])})"
                items.append(Paragraph(line, body_style))
        blocks.append(KeepTogether(items))
        return blocks

    if section_key == "achievements" and data.get("achievements"):
        items = _section_header_flowables(heading_title, spec, styles, col_width, inverse=inverse)
        for ach in data["achievements"]:
            if spec.id == "classic-academic":
                left_txt = f"•  <b>{_safe_text(ach['title'] or 'Achievement')}</b>" + (f" — {_safe_text(ach['issuer'])}" if ach.get("issuer") else "")
                left_p = Paragraph(left_txt, styles["bullet"])
                if ach.get("year"):
                    items.append(_two_col_row(left_p, Paragraph(_safe_text(ach["year"]), styles["entry_date"]), col_width * 0.80, col_width * 0.20))
                else:
                    items.append(left_p)
                if ach.get("desc"):
                    items.append(Paragraph(_safe_text(ach["desc"]), muted_style))
            else:
                line = f"•  <b>{_safe_text(ach['title'] or 'Achievement')}</b>"
                if ach.get("issuer"):
                    line += f" — {_safe_text(ach['issuer'])}"
                if ach.get("year"):
                    line += f" ({_safe_text(ach['year'])})"
                items.append(Paragraph(line, styles["bullet"] if not inverse else body_style))
                if ach.get("desc"):
                    items.append(Paragraph(_safe_text(ach["desc"]), muted_style))
        blocks.append(KeepTogether(items))
        return blocks

    if section_key in ("publications", "relevantCoursework", "leadership"):
        academic_map, _ = _academic_custom_map(data)
        combined = "\n".join(p for p in [str(data.get(section_key) or "").strip(), *academic_map[section_key]] if p)
        if combined.strip():
            items = _section_header_flowables(heading_title, spec, styles, col_width, inverse=inverse)
            for line in parse_bullets(combined):
                items.append(Paragraph(f"•  {_safe_text(line)}", styles["bullet"] if not inverse else body_style))
            blocks.append(KeepTogether(items + [Spacer(1, 3)]))
        return blocks

    if section_key == "languages" and data["languages"]:
        items = _section_header_flowables(heading_title, spec, styles, col_width, inverse=inverse)
        if compact_sidebar:
            for l in data["languages"]:
                txt = f"{l['language']} ({l['proficiency']})" if l["proficiency"] else l["language"]
                items.append(Paragraph(_safe_text(txt), body_style))
        else:
            joined = "   •   ".join(
                f"{l['language']} ({l['proficiency']})" if l["proficiency"] else l["language"]
                for l in data["languages"]
            )
            items.append(Paragraph(_safe_text(joined), body_style))
        blocks.append(KeepTogether(items))
        return blocks

    if section_key.startswith("custom:"):
        target_id = section_key.split(":", 1)[1]
        if spec.id == "classic-academic":
            _, consumed = _academic_custom_map(data)
            if target_id in consumed:
                return blocks
        for idx, custom in enumerate(data["customSections"]):
            if str(custom.get("id") or idx) == target_id:
                items = _section_header_flowables(custom["title"], spec, styles, col_width, inverse=inverse)
                for line in parse_bullets(custom["content"]):
                    items.append(Paragraph(f"•  {_safe_text(line)}", styles["bullet"] if not inverse else body_style))
                blocks.append(KeepTogether(items))
                break

    return blocks


def _flowable_spacing(flowable: Any) -> float:
    before = 0.0
    after = 0.0
    for attr_fn, attr_prop, is_before in (
        ("getSpaceBefore", "spaceBefore", True),
        ("getSpaceAfter", "spaceAfter", False),
    ):
        val = 0.0
        if hasattr(flowable, attr_fn):
            try:
                val = float(getattr(flowable, attr_fn)() or 0.0)
            except Exception:
                val = 0.0
        elif hasattr(flowable, attr_prop):
            try:
                val = float(getattr(flowable, attr_prop, 0.0) or 0.0)
            except Exception:
                val = 0.0
        if is_before:
            before = val
        else:
            after = val
    return before + after


def _measure_height(flowable: Any, width: float, canv: Canvas) -> float:
    """Accurately measure flowable height while avoiding ReportLab's 16777215pt KeepTogether sentinel."""
    if isinstance(flowable, KeepTogether):
        return sum(_measure_height(child, width, canv) for child in (flowable._content or []))
    _, h = flowable.wrapOn(canv, width, 10000)
    if h >= 1_000_000:
        h = 24.0
    return float(h) + _flowable_spacing(flowable)


def _flatten_flowables(blocks: list[Any]) -> list[Any]:
    """Unwrap KeepTogether wrappers cleanly while preserving child order."""
    flat: list[Any] = []
    for blk in blocks:
        if isinstance(blk, KeepTogether):
            flat.extend(_flatten_flowables(list(blk._content or [])))
        else:
            flat.append(blk)
    return flat


def _paginate_column_blocks(
    blocks: list[Any],
    col_width: float,
    first_page_height: float,
    cont_page_height: float,
    canv: Canvas,
) -> list[list[Any]]:
    """
    Distribute blocks cleanly across Page 1 and continuation pages so every page stays
    within its Frame capacity without KeepTogether LayoutErrors or clipped bottom text.
    """
    if not blocks:
        return [[]]

    # Expand oversized KeepTogether containers whose content exceeds an entire page
    normalized: list[Any] = []
    max_single_cap = max(80.0, cont_page_height - 14.0)
    for blk in blocks:
        bh = _measure_height(blk, col_width, canv)
        if bh > max_single_cap and isinstance(blk, KeepTogether):
            normalized.extend(_flatten_flowables([blk]))
        else:
            normalized.append(blk)

    pages: list[list[Any]] = []
    current_page: list[Any] = []
    used = 0.0

    for blk in normalized:
        cap = max(80.0, (first_page_height if len(pages) == 0 else cont_page_height) - 12.0)
        bh = _measure_height(blk, col_width, canv)

        if current_page and (used + bh > cap):
            pages.append(current_page)
            current_page = []
            used = 0.0
            cap = max(80.0, cont_page_height - 12.0)

        current_page.extend(_flatten_flowables([blk]))
        used += bh

    if current_page:
        pages.append(current_page)

    return pages or [[]]


def _build_two_col_pdf(
    data: dict[str, Any],
    spec: TemplateSpec,
    styles: dict[str, ParagraphStyle],
    font_regular: str,
) -> bytes:
    """
    Render a multi-page two-column A4 vector PDF using BaseDocTemplate + parallel Frames
    and full-height canvas sidebar fills so sidebars never collapse into a top banner.
    """
    buf = BytesIO()
    page_w, page_h = A4
    scratch = Canvas(BytesIO(), pagesize=A4)

    ordered_keys = get_ordered_visible_sections(data, spec)
    sidebar_keys = [k for k in ordered_keys if k in spec.sidebar_sections]
    main_keys = [k for k in ordered_keys if k not in spec.sidebar_sections]

    is_full_bleed_sidebar = spec.header_style == "sidebar"
    margin_x = 0.0 if is_full_bleed_sidebar else 13 * mm
    margin_y = 14 * mm if is_full_bleed_sidebar else 13 * mm
    content_w = page_w - 2 * margin_x

    top_header_flowables: list[Any] = []
    header_frame_h = 0.0

    if is_full_bleed_sidebar:
        left_w = page_w * 0.35
        right_w = page_w - left_w
        left_pad = (18.0, 16.0)
        right_pad = (22.0, 22.0)
    else:
        top_header_flowables = _build_header_flowable(data, spec, styles, content_w)
        raw_hdr_h = sum(_measure_height(f, content_w, scratch) for f in top_header_flowables)
        header_frame_h = min(page_h * 0.36, raw_hdr_h + 12.0)
        left_w = content_w * 0.34
        right_w = content_w - left_w
        left_pad = (10.0, 10.0)
        right_pad = (16.0, 2.0)

    sb_inner_w = left_w - left_pad[0] - left_pad[1]
    main_inner_w = right_w - right_pad[0] - right_pad[1]

    sidebar_blocks: list[Any] = []
    if is_full_bleed_sidebar:
        sidebar_blocks.extend(_build_sidebar_header_flowables(data, spec, styles))
    for k in sidebar_keys:
        sidebar_blocks.extend(
            _render_section_blocks(k, data, spec, styles, sb_inner_w, font_regular, compact_sidebar=True)
        )

    main_blocks: list[Any] = []
    for k in main_keys:
        main_blocks.extend(
            _render_section_blocks(k, data, spec, styles, main_inner_w, font_regular, compact_sidebar=False)
        )

    cont_cols_h = page_h - 2 * margin_y
    first_cols_h = cont_cols_h if is_full_bleed_sidebar else max(160.0, cont_cols_h - header_frame_h - 4.0)

    sb_pages = _paginate_column_blocks(sidebar_blocks, sb_inner_w, first_cols_h, cont_cols_h, scratch)
    mn_pages = _paginate_column_blocks(main_blocks, main_inner_w, first_cols_h, cont_cols_h, scratch)
    total_pages = max(1, len(sb_pages), len(mn_pages))

    doc = BaseDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=0,
        rightMargin=0,
        topMargin=0,
        bottomMargin=0,
        title=f"{data['name']} - Resume",
        author=data["name"],
    )

    def _draw_two_col_bg(canvas: Canvas, _doc: Any, *, cols_top_y: float, full_bleed: bool) -> None:
        canvas.saveState()
        if spec.id == "creative-design":
            canvas.setFillColor(colors.HexColor("#fafafa"))
            canvas.rect(0, 0, page_w, page_h, fill=1, stroke=0)

        sb_color = colors.HexColor(spec.sidebar_bg)
        if full_bleed:
            canvas.setFillColor(sb_color)
            canvas.rect(0, 0, left_w, page_h, fill=1, stroke=0)
        else:
            bg_y = margin_y
            bg_h = max(0.0, cols_top_y - margin_y)
            if spec.id != "creative-design":
                canvas.setFillColor(sb_color)
                canvas.rect(margin_x, bg_y, left_w, bg_h, fill=1, stroke=0)
                canvas.setStrokeColor(colors.HexColor("#e2e8f0"))
                canvas.setLineWidth(0.75)
                canvas.line(margin_x + left_w, bg_y, margin_x + left_w, cols_top_y)
        canvas.restoreState()

    if is_full_bleed_sidebar:
        first_frames = [
            Frame(
                0.0,
                margin_y,
                left_w,
                first_cols_h,
                leftPadding=left_pad[0],
                rightPadding=left_pad[1],
                topPadding=0,
                bottomPadding=0,
                id="sb_first",
            ),
            Frame(
                left_w,
                margin_y,
                right_w,
                first_cols_h,
                leftPadding=right_pad[0],
                rightPadding=right_pad[1],
                topPadding=0,
                bottomPadding=0,
                id="main_first",
            ),
        ]
        cont_frames = [
            Frame(
                0.0,
                margin_y,
                left_w,
                cont_cols_h,
                leftPadding=left_pad[0],
                rightPadding=left_pad[1],
                topPadding=0,
                bottomPadding=0,
                id="sb_cont",
            ),
            Frame(
                left_w,
                margin_y,
                right_w,
                cont_cols_h,
                leftPadding=right_pad[0],
                rightPadding=right_pad[1],
                topPadding=0,
                bottomPadding=0,
                id="main_cont",
            ),
        ]
        doc.addPageTemplates(
            [
                PageTemplate(
                    id="two_col_first",
                    frames=first_frames,
                    onPage=lambda c, d: _draw_two_col_bg(c, d, cols_top_y=page_h, full_bleed=True),
                ),
                PageTemplate(
                    id="two_col_cont",
                    frames=cont_frames,
                    onPage=lambda c, d: _draw_two_col_bg(c, d, cols_top_y=page_h, full_bleed=True),
                ),
            ]
        )
    else:
        hdr_y = page_h - margin_y - header_frame_h
        cols_top_first = margin_y + first_cols_h
        cols_top_cont = page_h - margin_y
        first_frames = [
            Frame(
                margin_x,
                hdr_y,
                content_w,
                header_frame_h,
                leftPadding=0,
                rightPadding=0,
                topPadding=0,
                bottomPadding=0,
                id="hdr_first",
            ),
            Frame(
                margin_x,
                margin_y,
                left_w,
                first_cols_h,
                leftPadding=left_pad[0],
                rightPadding=left_pad[1],
                topPadding=0,
                bottomPadding=0,
                id="sb_first",
            ),
            Frame(
                margin_x + left_w,
                margin_y,
                right_w,
                first_cols_h,
                leftPadding=right_pad[0],
                rightPadding=right_pad[1],
                topPadding=0,
                bottomPadding=0,
                id="main_first",
            ),
        ]
        cont_frames = [
            Frame(
                margin_x,
                margin_y,
                left_w,
                cont_cols_h,
                leftPadding=left_pad[0],
                rightPadding=left_pad[1],
                topPadding=0,
                bottomPadding=0,
                id="sb_cont",
            ),
            Frame(
                margin_x + left_w,
                margin_y,
                right_w,
                cont_cols_h,
                leftPadding=right_pad[0],
                rightPadding=right_pad[1],
                topPadding=0,
                bottomPadding=0,
                id="main_cont",
            ),
        ]
        doc.addPageTemplates(
            [
                PageTemplate(
                    id="two_col_first",
                    frames=first_frames,
                    onPage=lambda c, d: _draw_two_col_bg(c, d, cols_top_y=cols_top_first, full_bleed=False),
                ),
                PageTemplate(
                    id="two_col_cont",
                    frames=cont_frames,
                    onPage=lambda c, d: _draw_two_col_bg(c, d, cols_top_y=cols_top_cont, full_bleed=False),
                ),
            ]
        )

    story: list[Any] = []
    if top_header_flowables:
        story.extend(top_header_flowables)
        story.append(FrameBreak())

    for page_idx in range(total_pages):
        if page_idx > 0:
            story.append(NextPageTemplate("two_col_cont"))
            story.append(PageBreak())

        sb_chunk = sb_pages[page_idx] if page_idx < len(sb_pages) else []
        mn_chunk = mn_pages[page_idx] if page_idx < len(mn_pages) else []

        story.extend(sb_chunk or [Spacer(1, 1)])
        story.append(FrameBreak())
        story.extend(mn_chunk or [Spacer(1, 1)])

    doc.build(story)
    return buf.getvalue()


def generate_pdf_bytes(
    theme: str,
    raw_data: dict[str, Any],
    styling: dict[str, Any] | None = None,
) -> bytes:
    """
    Generate an A4 vector PDF with selectable text, matching selected template typography,
    two-column sidebars, accents, and multi-page layout rules without overlaps or cutoffs.
    """
    spec = resolve_template_spec(theme, styling)
    data = normalize_resume_data(raw_data or {})
    fonts = _register_unicode_fonts()
    font_regular, font_bold = fonts.get(spec.font_kind, fonts["sans"])
    styles = _build_styles(spec, font_regular, font_bold)

    if spec.layout == "two_col_left":
        return _build_two_col_pdf(data, spec, styles, font_regular)

    buf = BytesIO()
    margin_x = 13 * mm
    margin_y = 13 * mm
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=margin_x,
        rightMargin=margin_x,
        topMargin=margin_y,
        bottomMargin=margin_y,
        title=f"{data['name']} - Resume",
        author=data["name"],
    )
    content_width = float(doc.width) - 12.0

    story: list[Any] = list(_build_header_flowable(data, spec, styles, content_width))
    ordered_keys = get_ordered_visible_sections(data, spec)
    for k in ordered_keys:
        story.extend(
            _render_section_blocks(k, data, spec, styles, content_width, font_regular, compact_sidebar=False)
        )

    doc.build(story)
    return buf.getvalue()
