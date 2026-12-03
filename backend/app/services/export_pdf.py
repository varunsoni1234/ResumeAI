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
from reportlab.pdfbase.pdfmetrics import registerFontFamily
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import (
    HRFlowable,
    KeepTogether,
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
        "role_center": ParagraphStyle(
            "RoleCenter", fontName=font_bold, fontSize=10.2, leading=13, textColor=ac, alignment=TA_CENTER, spaceAfter=3
        ),
        "role_left": ParagraphStyle(
            "RoleLeft", fontName=font_bold, fontSize=10.2, leading=13, textColor=ac, alignment=TA_LEFT, spaceAfter=3
        ),
        "role_banner": ParagraphStyle(
            "RoleBanner", fontName=font_regular, fontSize=10.2, leading=13, textColor=colors.Color(1, 1, 1, 0.92), alignment=TA_LEFT, spaceAfter=3
        ),
        "meta_center": ParagraphStyle(
            "MetaCenter", fontName=font_regular, fontSize=8.8, leading=12, textColor=mc, alignment=TA_CENTER
        ),
        "meta_left": ParagraphStyle(
            "MetaLeft", fontName=font_regular, fontSize=8.8, leading=12, textColor=mc, alignment=TA_LEFT
        ),
        "meta_banner": ParagraphStyle(
            "MetaBanner", fontName=font_regular, fontSize=8.6, leading=11.5, textColor=colors.Color(1, 1, 1, 0.88), alignment=TA_LEFT
        ),
        "section_heading": ParagraphStyle(
            "SectionHeading",
            fontName=font_bold,
            fontSize=sz + 0.2,
            leading=13,
            textColor=ac,
            spaceBefore=8,
            spaceAfter=3,
            keepWithNext=True,
        ),
        "entry_title": ParagraphStyle(
            "EntryTitle", fontName=font_bold, fontSize=sz + 0.1, leading=13, textColor=tc, keepWithNext=True
        ),
        "entry_sub": ParagraphStyle(
            "EntrySub", fontName=font_bold, fontSize=sz - 0.5, leading=12, textColor=ac, keepWithNext=True, spaceAfter=2
        ),
        "entry_date": ParagraphStyle(
            "EntryDate", fontName=font_regular, fontSize=sz - 0.9, leading=12, textColor=mc, alignment=TA_RIGHT
        ),
        "body": ParagraphStyle(
            "Body", fontName=font_regular, fontSize=sz - 0.3, leading=13.4, textColor=tc, spaceAfter=3
        ),
        "bullet": ParagraphStyle(
            "Bullet",
            fontName=font_regular,
            fontSize=sz - 0.4,
            leading=13.0,
            textColor=tc,
            leftIndent=10,
            firstLineIndent=-8,
            spaceAfter=2,
        ),
        "muted": ParagraphStyle(
            "Muted", fontName=font_regular, fontSize=sz - 0.8, leading=11.5, textColor=mc, spaceAfter=2
        ),
    }


def _section_header_flowables(title: str, spec: TemplateSpec, styles: dict[str, ParagraphStyle], width: float) -> list[Any]:
    return [
        Paragraph(_safe_text(title.upper()), styles["section_heading"]),
        HRFlowable(width=width, thickness=0.8, color=colors.HexColor(spec.border_color), spaceBefore=0, spaceAfter=4),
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


def _build_header_flowable(data: dict[str, Any], spec: TemplateSpec, styles: dict[str, ParagraphStyle], content_width: float) -> list[Any]:
    contact_line = "  |  ".join(p for p in (data["email"], data["phone"], data["location"]) if p)
    links_line = "  |  ".join(data["links"])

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
        return [banner_tbl, Spacer(1, 8)]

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


def _render_section_blocks(
    section_key: str,
    data: dict[str, Any],
    spec: TemplateSpec,
    styles: dict[str, ParagraphStyle],
    col_width: float,
    compact_sidebar: bool = False,
) -> list[Any]:
    """
    Render a logical resume section into individually splittable KeepTogether flowable blocks.
    Returning entry-level KeepTogether units lets multi-page resumes flow cleanly without orphan headings
    or over-tall atomic blocks causing LayoutError.
    """
    blocks: list[Any] = []

    if section_key == "summary" and data["summary"]:
        header = _section_header_flowables("Professional Summary", spec, styles, col_width)
        blocks.append(KeepTogether(header + [Paragraph(_safe_text(data["summary"]), styles["body"])]))
        return blocks

    if section_key == "skills" and data["skills"]:
        header = _section_header_flowables("Core Skills" if not compact_sidebar else "Tech Stack & Skills", spec, styles, col_width)
        skills_text = "  •  ".join(data["skills_list"]) if compact_sidebar else data["skills"]
        blocks.append(KeepTogether(header + [Paragraph(_safe_text(skills_text), styles["body"])]))
        return blocks

    if section_key == "experience" and data["experience"]:
        for idx, exp in enumerate(data["experience"]):
            item_flow: list[Any] = []
            if idx == 0:
                item_flow.extend(_section_header_flowables("Work Experience", spec, styles, col_width))
            title_p = Paragraph(_safe_text(exp["role"] or "Role"), styles["entry_title"])
            date_p = Paragraph(_safe_text(exp["period"]), styles["entry_date"])
            item_flow.append(_two_col_row(title_p, date_p, col_width * 0.72, col_width * 0.28))
            if exp["company"]:
                item_flow.append(Paragraph(_safe_text(exp["company"]), styles["entry_sub"]))
            for bullet in parse_bullets(exp["desc"]):
                item_flow.append(Paragraph(f"•  {_safe_text(bullet)}", styles["bullet"]))
            item_flow.append(Spacer(1, 5))
            # Bundle header cleanly with first entry, then keep each entry intact across page boundaries
            blocks.append(KeepTogether(item_flow))
        return blocks

    if section_key == "projects" and data["projects"]:
        for idx, proj in enumerate(data["projects"]):
            item_flow = []
            if idx == 0:
                item_flow.extend(_section_header_flowables("Key Projects", spec, styles, col_width))
            title_p = Paragraph(_safe_text(proj["name"] or "Project"), styles["entry_title"])
            tech_p = Paragraph(_safe_text(proj["tech"]), styles["entry_date"])
            if proj["tech"] and not compact_sidebar:
                item_flow.append(_two_col_row(title_p, tech_p, col_width * 0.62, col_width * 0.38))
            else:
                item_flow.append(title_p)
                if proj["tech"]:
                    item_flow.append(Paragraph(_safe_text(proj["tech"]), styles["entry_sub"]))
            for bullet in parse_bullets(proj["desc"]):
                item_flow.append(Paragraph(f"•  {_safe_text(bullet)}", styles["bullet"]))
            item_flow.append(Spacer(1, 4))
            blocks.append(KeepTogether(item_flow))
        return blocks

    if section_key == "education" and data["education"]:
        for idx, edu in enumerate(data["education"]):
            item_flow = []
            if idx == 0:
                item_flow.extend(_section_header_flowables("Education", spec, styles, col_width))
            deg_p = Paragraph(_safe_text(edu["degree"] or "Degree"), styles["entry_title"])
            year_p = Paragraph(_safe_text(edu["year"]), styles["entry_date"])
            if compact_sidebar:
                item_flow.append(deg_p)
                sub_parts = " — ".join(p for p in (edu["school"], edu["year"]) if p)
                if sub_parts:
                    item_flow.append(Paragraph(_safe_text(sub_parts), styles["muted"]))
            else:
                item_flow.append(_two_col_row(deg_p, year_p, col_width * 0.78, col_width * 0.22))
                if edu["school"]:
                    item_flow.append(Paragraph(_safe_text(edu["school"]), styles["muted"]))
            item_flow.append(Spacer(1, 3))
            blocks.append(KeepTogether(item_flow))
        return blocks

    if section_key == "certifications" and data["certifications"]:
        items: list[Any] = _section_header_flowables("Certifications", spec, styles, col_width)
        for c in data["certifications"]:
            line = f"<b>{_safe_text(c['name'])}</b>"
            if c["issuer"]:
                line += f" — {_safe_text(c['issuer'])}"
            if c["year"]:
                line += f" ({_safe_text(c['year'])})"
            items.append(Paragraph(line, styles["body"]))
        blocks.append(KeepTogether(items))
        return blocks

    if section_key == "achievements" and data.get("achievements"):
        items = _section_header_flowables("Achievements & Awards", spec, styles, col_width)
        for ach in data["achievements"]:
            line = f"•  <b>{_safe_text(ach['title'] or 'Achievement')}</b>"
            if ach.get("issuer"):
                line += f" — {_safe_text(ach['issuer'])}"
            if ach.get("year"):
                line += f" ({_safe_text(ach['year'])})"
            items.append(Paragraph(line, styles["bullet"]))
            if ach.get("desc"):
                items.append(Paragraph(_safe_text(ach["desc"]), styles["muted"]))
        blocks.append(KeepTogether(items))
        return blocks

    if section_key == "languages" and data["languages"]:
        items = _section_header_flowables("Languages", spec, styles, col_width)
        if compact_sidebar:
            for l in data["languages"]:
                txt = f"{l['language']} ({l['proficiency']})" if l["proficiency"] else l["language"]
                items.append(Paragraph(_safe_text(txt), styles["body"]))
        else:
            joined = "   •   ".join(
                f"{l['language']} ({l['proficiency']})" if l["proficiency"] else l["language"]
                for l in data["languages"]
            )
            items.append(Paragraph(_safe_text(joined), styles["body"]))
        blocks.append(KeepTogether(items))
        return blocks

    if section_key.startswith("custom:"):
        target_id = section_key.split(":", 1)[1]
        for idx, custom in enumerate(data["customSections"]):
            if str(custom.get("id") or idx) == target_id:
                items = _section_header_flowables(custom["title"], spec, styles, col_width)
                for line in parse_bullets(custom["content"]):
                    items.append(Paragraph(f"•  {_safe_text(line)}", styles["bullet"]))
                blocks.append(KeepTogether(items))
                break

    return blocks


def _measure_height(flowable: Any, width: float, canv: Canvas) -> float:
    _, h = flowable.wrapOn(canv, width, 2000)
    return float(h)


def _split_fitting_blocks(
    flowables: list[Any], width: float, max_height: float, canv: Canvas
) -> tuple[list[Any], list[Any]]:
    """Take as many leading blocks as fit safely within max_height without triggering LayoutError."""
    taken: list[Any] = []
    used = 0.0
    for idx, block in enumerate(flowables):
        h = _measure_height(block, width, canv)
        if taken and (used + h > max_height):
            return taken, flowables[idx:]
        taken.append(block)
        used += h
        if used >= max_height:
            return taken, flowables[idx + 1 :]
    return taken, []


def _flatten_flowables(blocks: list[Any]) -> list[Any]:
    """Unwrap KeepTogether wrappers cleanly before placing flowables inside a ReportLab Table cell."""
    flat: list[Any] = []
    for blk in blocks:
        if isinstance(blk, KeepTogether):
            flat.extend(blk._content)
        else:
            flat.append(blk)
    return flat


def generate_pdf_bytes(
    theme: str,
    raw_data: dict[str, Any],
    styling: dict[str, Any] | None = None,
) -> bytes:
    """
    Generate an A4 vector PDF with selectable text, matching selected template typography,
    accents, and multi-page layout rules without overlaps or cutoffs.
    """
    spec = resolve_template_spec(theme, styling)
    data = normalize_resume_data(raw_data or {})
    fonts = _register_unicode_fonts()
    font_regular, font_bold = fonts.get(spec.font_kind, fonts["sans"])
    styles = _build_styles(spec, font_regular, font_bold)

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
    # Subtract ReportLab SimpleDocTemplate's 6pt left + 6pt right internal frame padding
    content_width = float(doc.width) - 12.0

    header_flowables = _build_header_flowable(data, spec, styles, content_width)
    story: list[Any] = list(header_flowables)
    ordered_keys = get_ordered_visible_sections(data, spec)

    if spec.layout == "two_col_left":
        scratch_canvas = Canvas(BytesIO(), pagesize=A4)
        sidebar_keys = [k for k in ordered_keys if k in spec.sidebar_sections]
        main_keys = [k for k in ordered_keys if k not in spec.sidebar_sections]

        gutter = 14
        left_w = content_width * 0.33
        right_w = content_width - left_w - gutter

        sidebar_flowables: list[Any] = []
        for k in sidebar_keys:
            sidebar_flowables.extend(_render_section_blocks(k, data, spec, styles, left_w - 14, compact_sidebar=True))

        header_h = sum(_measure_height(f, content_width, scratch_canvas) for f in header_flowables)
        avail_first_page_h = max(320.0, float(doc.height) - 12.0 - header_h - 24.0)

        if sidebar_flowables:
            flat_sidebar = _flatten_flowables(sidebar_flowables)
            initial_sidebar, extra_sidebar = _split_fitting_blocks(
                flat_sidebar, left_w - 14, avail_first_page_h, scratch_canvas
            )
            sidebar_used_h = sum(_measure_height(f, left_w - 14, scratch_canvas) for f in initial_sidebar)
            right_target_h = min(avail_first_page_h, max(sidebar_used_h + 40.0, 420.0))

            initial_main: list[Any] = []
            overflow_flowables: list[Any] = []
            used_right = 0.0
            overflow_started = False

            for k in main_keys:
                if overflow_started:
                    overflow_flowables.extend(
                        _render_section_blocks(k, data, spec, styles, content_width, compact_sidebar=False)
                    )
                    continue

                narrow_blocks = _render_section_blocks(k, data, spec, styles, right_w, compact_sidebar=False)
                if not narrow_blocks:
                    continue

                full_blocks = _render_section_blocks(k, data, spec, styles, content_width, compact_sidebar=False)
                for idx, n_blk in enumerate(narrow_blocks):
                    if overflow_started:
                        overflow_flowables.append(full_blocks[idx])
                        continue
                    h = _measure_height(n_blk, right_w, scratch_canvas)
                    if (initial_main and used_right + h > right_target_h) or (used_right + h > avail_first_page_h):
                        overflow_started = True
                        overflow_flowables.append(full_blocks[idx])
                    else:
                        initial_main.extend(_flatten_flowables([n_blk]))
                        used_right += h

            if not initial_main:
                initial_main = [Spacer(1, 10)]

            intro_grid = Table(
                [[initial_sidebar, Spacer(gutter, 1), initial_main]],
                colWidths=[left_w, gutter, right_w],
            )
            intro_grid.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (0, 0), colors.HexColor(spec.sidebar_bg)),
                        ("LEFTPADDING", (0, 0), (0, 0), 7),
                        ("RIGHTPADDING", (0, 0), (0, 0), 7),
                        ("TOPPADDING", (0, 0), (-1, -1), 6),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                        ("LEFTPADDING", (1, 0), (2, 0), 0),
                        ("RIGHTPADDING", (1, 0), (2, 0), 0),
                        ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ]
                )
            )
            story.append(intro_grid)
            if overflow_flowables:
                story.append(Spacer(1, 6))
                story.extend(overflow_flowables)
            if extra_sidebar:
                story.append(Spacer(1, 6))
                for k_blk in extra_sidebar:
                    story.append(k_blk)
        else:
            for k in main_keys:
                story.extend(_render_section_blocks(k, data, spec, styles, content_width, compact_sidebar=False))
    else:
        for k in ordered_keys:
            story.extend(_render_section_blocks(k, data, spec, styles, content_width, compact_sidebar=False))

    doc.build(story)
    return buf.getvalue()
