from __future__ import annotations

from io import BytesIO
from typing import Any
from docx import Document
from docx.enum.table import WD_ALIGN_VERTICAL, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Mm, Pt, RGBColor

from app.services.template_styles import (
    TemplateSpec,
    get_ordered_visible_sections,
    normalize_resume_data,
    parse_bullets,
    resolve_template_spec,
)


def _rgb(hex_color: str) -> RGBColor:
    clean = hex_color.lstrip("#")
    return RGBColor(int(clean[0:2], 16), int(clean[2:4], 16), int(clean[4:6], 16))


def _set_cell_background(cell, hex_color: str) -> None:
    shading = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{hex_color.lstrip("#").upper()}"/>')
    cell._tc.get_or_add_tcPr().append(shading)


def _set_cell_margins(cell, top_dxa: int = 120, bottom_dxa: int = 120, left_dxa: int = 160, right_dxa: int = 160) -> None:
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = OxmlElement("w:tcMar")
    for side, val in (("top", top_dxa), ("bottom", bottom_dxa), ("left", left_dxa), ("right", right_dxa)):
        node = OxmlElement(f"w:{side}")
        node.set(qn("w:w"), str(val))
        node.set(qn("w:type"), "dxa")
        tcMar.append(node)
    tcPr.append(tcMar)


def _clear_table_borders(table) -> None:
    tblPr = table._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        '<w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/>'
        '<w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/>'
        "</w:tblBorders>"
    )
    tblPr.append(borders)


def _add_bottom_border(paragraph, hex_color: str, sz_eighths: int = 8) -> None:
    pPr = paragraph._p.get_or_add_pPr()
    pBdr = parse_xml(
        f'<w:pBdr {nsdecls("w")}>'
        f'<w:bottom w:val="single" w:sz="{sz_eighths}" w:space="3" w:color="{hex_color.lstrip("#").upper()}"/>'
        "</w:pBdr>"
    )
    pPr.append(pBdr)


def _blend_hex(hex_color: str, factor_white: float = 0.90) -> str:
    clean = hex_color.lstrip("#")
    r = int(int(clean[0:2], 16) * (1 - factor_white) + 255 * factor_white)
    g = int(int(clean[2:4], 16) * (1 - factor_white) + 255 * factor_white)
    b = int(int(clean[4:6], 16) * (1 - factor_white) + 255 * factor_white)
    return f"{r:02x}{g:02x}{b:02x}"


def _font_family(spec: TemplateSpec) -> str:
    return "Georgia" if spec.font_kind == "serif" else "Calibri"


def _add_styled_run(paragraph, text: str, font_name: str, size_pt: float, color: RGBColor, bold: bool = False, italic: bool = False):
    run = paragraph.add_run(text)
    run.font.name = font_name
    run.font.size = Pt(size_pt)
    run.font.color.rgb = color
    run.bold = bold
    run.italic = italic
    return run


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


def _add_header_to_doc(doc: Document, data: dict[str, Any], spec: TemplateSpec, font_name: str, content_width_mm: float) -> None:
    if spec.header_style == "sidebar":
        return

    contact_line = "  |  ".join(p for p in (data["email"], data["phone"], data["location"]) if p)
    links_line = "  |  ".join(data["links"])

    if spec.header_style in ("banner", "tinted_band"):
        tbl = doc.add_table(rows=1, cols=1)
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        tbl.autofit = False
        _clear_table_borders(tbl)
        cell = tbl.cell(0, 0)
        cell.width = Mm(content_width_mm)
        cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER

        is_solid = spec.header_style == "banner"
        bg_hex = spec.accent if is_solid else _blend_hex(spec.accent, 0.90)
        _set_cell_background(cell, bg_hex)
        _set_cell_margins(cell, top_dxa=180, bottom_dxa=180, left_dxa=220, right_dxa=220)

        name_color = RGBColor(255, 255, 255) if is_solid else _rgb(spec.text_color)
        role_color = RGBColor(240, 245, 255) if is_solid else _rgb(spec.accent)
        meta_color = RGBColor(235, 240, 250) if is_solid else _rgb(spec.muted_color)

        p_name = cell.paragraphs[0]
        p_name.paragraph_format.space_before = Pt(0)
        p_name.paragraph_format.space_after = Pt(2)
        _add_styled_run(p_name, data["name"], font_name, 19, name_color, bold=True)

        if data["targetJobTitle"]:
            p_role = cell.add_paragraph()
            p_role.paragraph_format.space_before = Pt(0)
            p_role.paragraph_format.space_after = Pt(2)
            _add_styled_run(p_role, data["targetJobTitle"], font_name, 10.5, role_color, bold=not is_solid)

        if contact_line:
            p_contact = cell.add_paragraph()
            p_contact.paragraph_format.space_before = Pt(1)
            p_contact.paragraph_format.space_after = Pt(1)
            _add_styled_run(p_contact, contact_line, font_name, 8.8, meta_color)

        if links_line:
            p_links = cell.add_paragraph()
            p_links.paragraph_format.space_before = Pt(0)
            p_links.paragraph_format.space_after = Pt(0)
            _add_styled_run(p_links, links_line, font_name, 8.5, meta_color)

        if not is_solid:
            _add_bottom_border(cell.paragraphs[-1], spec.accent, sz_eighths=16)

        sp = doc.add_paragraph()
        sp.paragraph_format.space_before = Pt(0)
        sp.paragraph_format.space_after = Pt(4)
        return

    if spec.header_style == "academic_split":
        tbl = doc.add_table(rows=1, cols=2)
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        tbl.autofit = False
        _clear_table_borders(tbl)
        left_c = tbl.cell(0, 0)
        right_c = tbl.cell(0, 1)
        left_c.width = Mm(content_width_mm * 0.66)
        right_c.width = Mm(content_width_mm * 0.34)
        _set_cell_margins(left_c, top_dxa=20, bottom_dxa=60, left_dxa=0, right_dxa=80)
        _set_cell_margins(right_c, top_dxa=20, bottom_dxa=60, left_dxa=80, right_dxa=0)

        p_name = left_c.paragraphs[0]
        p_name.paragraph_format.space_before = Pt(0)
        p_name.paragraph_format.space_after = Pt(1.5)
        _add_styled_run(p_name, data["name"], font_name, 18.5, _rgb(spec.text_color), bold=True)
        if data["targetJobTitle"]:
            p_role = left_c.add_paragraph()
            p_role.paragraph_format.space_before = Pt(0)
            p_role.paragraph_format.space_after = Pt(1.5)
            _add_styled_run(p_role, data["targetJobTitle"], font_name, 9.8, _rgb(spec.muted_color), bold=True)
        loc_links = "  |  ".join(p for p in (data["location"], links_line) if p)
        if loc_links:
            p_ll = left_c.add_paragraph()
            p_ll.paragraph_format.space_before = Pt(0)
            p_ll.paragraph_format.space_after = Pt(0)
            _add_styled_run(p_ll, loc_links, font_name, 8.6, _rgb(spec.muted_color))

        first_r = True
        for val in (data["email"], data["phone"]):
            if val:
                rp = right_c.paragraphs[0] if first_r else right_c.add_paragraph()
                first_r = False
                rp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
                rp.paragraph_format.space_before = Pt(0)
                rp.paragraph_format.space_after = Pt(1)
                _add_styled_run(rp, val, font_name, 8.7, _rgb(spec.muted_color))

        p_rule = doc.add_paragraph()
        p_rule.paragraph_format.space_before = Pt(0)
        p_rule.paragraph_format.space_after = Pt(4)
        _add_bottom_border(p_rule, spec.border_color, sz_eighths=12)
        return

    align = WD_ALIGN_PARAGRAPH.CENTER if spec.header_style == "centered" else WD_ALIGN_PARAGRAPH.LEFT
    p_name = doc.add_paragraph()
    p_name.alignment = align
    p_name.paragraph_format.space_before = Pt(0)
    p_name.paragraph_format.space_after = Pt(2)
    _add_styled_run(p_name, data["name"], font_name, 19.5, _rgb(spec.text_color), bold=True)

    if data["targetJobTitle"]:
        p_role = doc.add_paragraph()
        p_role.alignment = align
        p_role.paragraph_format.space_before = Pt(0)
        p_role.paragraph_format.space_after = Pt(2)
        _add_styled_run(p_role, data["targetJobTitle"], font_name, 10.5, _rgb(spec.accent), bold=True)

    if contact_line:
        p_c = doc.add_paragraph()
        p_c.alignment = align
        p_c.paragraph_format.space_before = Pt(0)
        p_c.paragraph_format.space_after = Pt(1)
        _add_styled_run(p_c, contact_line, font_name, 9.0, _rgb(spec.muted_color))

    if links_line:
        p_l = doc.add_paragraph()
        p_l.alignment = align
        p_l.paragraph_format.space_before = Pt(0)
        p_l.paragraph_format.space_after = Pt(4)
        _add_styled_run(p_l, links_line, font_name, 8.6, _rgb(spec.muted_color))

    last_header_p = doc.paragraphs[-1]
    rule_hex = spec.accent if spec.header_style in ("clean_rule", "left_rule") else spec.border_color
    _add_bottom_border(last_header_p, rule_hex, sz_eighths=16 if spec.header_style == "clean_rule" else 12)


def _add_section_to_container(
    container: Any,
    section_key: str,
    data: dict[str, Any],
    spec: TemplateSpec,
    font_name: str,
    right_tab_mm: float,
    compact_sidebar: bool = False,
    first_para_reusable: list[Any] | None = None,
) -> None:
    sz = spec.base_font_size
    inverse = compact_sidebar and spec.sidebar_text_mode == "inverse"
    tc = RGBColor(255, 255, 255) if inverse else _rgb(spec.text_color)
    ac = RGBColor(255, 255, 255) if inverse else _rgb(spec.accent)
    mc = RGBColor(230, 238, 252) if inverse else _rgb(spec.muted_color)
    rule_hex = "FFFFFF" if inverse else spec.border_color

    def _new_para() -> Any:
        if first_para_reusable:
            p = first_para_reusable.pop(0)
        else:
            p = container.add_paragraph()
        return p

    def _section_heading(title: str) -> None:
        p = _new_para()
        p.paragraph_format.space_before = Pt(7)
        p.paragraph_format.space_after = Pt(3)
        p.paragraph_format.keep_with_next = True
        _add_styled_run(p, title.upper(), font_name, sz, ac, bold=True)
        _add_bottom_border(p, rule_hex, sz_eighths=6)

    def _bullet(text: str) -> None:
        p = _new_para()
        p.paragraph_format.left_indent = Mm(4.0)
        p.paragraph_format.first_line_indent = Mm(-3.0)
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(1.8)
        p.paragraph_format.line_spacing = 1.15
        _add_styled_run(p, f"•  {text}", font_name, sz - 0.3, tc)

    def _title_with_right(left_text: str, right_text: str, left_bold: bool = True) -> None:
        p = _new_para()
        p.paragraph_format.space_before = Pt(3)
        p.paragraph_format.space_after = Pt(1)
        p.paragraph_format.keep_with_next = True
        if right_text and right_tab_mm > 30:
            p.paragraph_format.tab_stops.add_tab_stop(Mm(right_tab_mm), WD_TAB_ALIGNMENT.RIGHT)
            _add_styled_run(p, left_text, font_name, sz + 0.1, tc, bold=left_bold)
            _add_styled_run(p, f"\t{right_text}", font_name, sz - 0.8, mc, bold=False)
        else:
            _add_styled_run(p, left_text, font_name, sz + 0.1, tc, bold=left_bold)
            if right_text:
                _add_styled_run(p, f"  ({right_text})", font_name, sz - 0.8, mc)

    if section_key == "summary" and data["summary"]:
        _section_heading("Professional Summary")
        p = _new_para()
        p.paragraph_format.space_before = Pt(1)
        p.paragraph_format.space_after = Pt(3)
        p.paragraph_format.line_spacing = 1.18
        _add_styled_run(p, data["summary"], font_name, sz - 0.2, tc)
        return

    if section_key == "skills" and data["skills"]:
        _section_heading("Technical Skills" if spec.id == "classic-academic" else ("Tech Stack & Skills" if compact_sidebar else "Core Skills"))
        if spec.id == "classic-academic":
            raw_lines = [ln.strip() for ln in str(data.get("skills_raw") or "").splitlines() if ln.strip()]
            if len(raw_lines) > 1 and any(":" in ln for ln in raw_lines):
                for ln in raw_lines:
                    clean_ln = ln.lstrip("•-*▸ ").strip()
                    p = _new_para()
                    p.paragraph_format.left_indent = Mm(4.0)
                    p.paragraph_format.first_line_indent = Mm(-3.0)
                    p.paragraph_format.space_before = Pt(0)
                    p.paragraph_format.space_after = Pt(1.5)
                    if ":" in clean_ln and clean_ln.index(":") < 28:
                        cat, vals = clean_ln.split(":", 1)
                        _add_styled_run(p, f"•  {cat.strip()}: ", font_name, sz - 0.3, tc, bold=True)
                        _add_styled_run(p, vals.strip(), font_name, sz - 0.3, tc)
                    else:
                        _add_styled_run(p, f"•  {clean_ln}", font_name, sz - 0.3, tc)
                return
        p = _new_para()
        p.paragraph_format.space_before = Pt(1)
        p.paragraph_format.space_after = Pt(3)
        p.paragraph_format.line_spacing = 1.15
        skills_text = "  •  ".join(data["skills_list"]) if compact_sidebar else data["skills"]
        _add_styled_run(p, skills_text, font_name, sz - 0.3, tc)
        return

    if section_key == "experience" and data["experience"]:
        _section_heading("Experience" if spec.id == "classic-academic" else "Work Experience")
        for exp in data["experience"]:
            if spec.id == "classic-academic":
                loc_str = str(exp.get("location") or "").strip()
                _title_with_right(exp["company"] or exp["role"] or "Experience", loc_str or exp["period"])
                role_txt = exp["role"] if exp["company"] else ""
                period_txt = exp["period"] if loc_str else ""
                if role_txt or period_txt:
                    p_sub = _new_para()
                    p_sub.paragraph_format.space_before = Pt(0)
                    p_sub.paragraph_format.space_after = Pt(1.5)
                    p_sub.paragraph_format.keep_with_next = True
                    if right_tab_mm > 30 and period_txt:
                        p_sub.paragraph_format.tab_stops.add_tab_stop(Mm(right_tab_mm), WD_TAB_ALIGNMENT.RIGHT)
                        _add_styled_run(p_sub, role_txt, font_name, sz - 0.3, tc, italic=True)
                        _add_styled_run(p_sub, f"\t{period_txt}", font_name, sz - 0.8, mc, italic=True)
                    else:
                        _add_styled_run(p_sub, role_txt or period_txt, font_name, sz - 0.3, tc, italic=True)
            else:
                _title_with_right(exp["role"] or "Role", exp["period"])
                if exp["company"]:
                    p_co = _new_para()
                    p_co.paragraph_format.space_before = Pt(0)
                    p_co.paragraph_format.space_after = Pt(1.5)
                    p_co.paragraph_format.keep_with_next = True
                    _add_styled_run(p_co, exp["company"], font_name, sz - 0.4, ac, bold=True)
            for b in parse_bullets(exp["desc"]):
                _bullet(b)
        return

    if section_key == "projects" and data["projects"]:
        _section_heading("Projects" if spec.id == "classic-academic" else "Key Projects")
        for proj in data["projects"]:
            if spec.id == "classic-academic":
                right_meta = " • ".join(x for x in (proj.get("period"), proj.get("location")) if x)
                _title_with_right(proj["name"] or "Project", right_meta)
                if proj["tech"]:
                    p_t = _new_para()
                    p_t.paragraph_format.space_before = Pt(0)
                    p_t.paragraph_format.space_after = Pt(1.5)
                    _add_styled_run(p_t, f"Tech Stack: {proj['tech']}", font_name, sz - 0.6, mc, italic=True)
            else:
                _title_with_right(proj["name"] or "Project", proj["tech"])
            for b in parse_bullets(proj["desc"]):
                _bullet(b)
        return

    if section_key == "education" and data["education"]:
        _section_heading("Education")
        for edu in data["education"]:
            if spec.id == "classic-academic":
                loc_str = str(edu.get("location") or "").strip()
                _title_with_right(edu["school"] or edu["degree"] or "Education", loc_str or edu["year"])
                deg_txt = edu["degree"] if edu["school"] else ""
                yr_txt = edu["year"] if loc_str else ""
                if deg_txt or yr_txt:
                    p_sub = _new_para()
                    p_sub.paragraph_format.space_before = Pt(0)
                    p_sub.paragraph_format.space_after = Pt(2)
                    if right_tab_mm > 30 and yr_txt:
                        p_sub.paragraph_format.tab_stops.add_tab_stop(Mm(right_tab_mm), WD_TAB_ALIGNMENT.RIGHT)
                        _add_styled_run(p_sub, deg_txt, font_name, sz - 0.4, tc, italic=True)
                        _add_styled_run(p_sub, f"\t{yr_txt}", font_name, sz - 0.8, mc, italic=True)
                    else:
                        _add_styled_run(p_sub, deg_txt or yr_txt, font_name, sz - 0.4, tc, italic=True)
            elif compact_sidebar:
                p_deg = _new_para()
                p_deg.paragraph_format.space_before = Pt(2)
                p_deg.paragraph_format.space_after = Pt(0.5)
                p_deg.paragraph_format.keep_with_next = True
                _add_styled_run(p_deg, edu["degree"] or "Degree", font_name, sz - 0.2, tc, bold=True)
                sub = " — ".join(x for x in (edu["school"], edu["year"]) if x)
                if sub:
                    p_sub = _new_para()
                    p_sub.paragraph_format.space_before = Pt(0)
                    p_sub.paragraph_format.space_after = Pt(2)
                    _add_styled_run(p_sub, sub, font_name, sz - 0.8, mc)
            else:
                _title_with_right(edu["degree"] or "Degree", edu["year"])
                if edu["school"]:
                    p_sch = _new_para()
                    p_sch.paragraph_format.space_before = Pt(0)
                    p_sch.paragraph_format.space_after = Pt(2)
                    _add_styled_run(p_sch, edu["school"], font_name, sz - 0.6, mc)
        return

    if section_key == "certifications" and data["certifications"]:
        _section_heading("Certifications")
        for c in data["certifications"]:
            p = _new_para()
            p.paragraph_format.space_before = Pt(1)
            p.paragraph_format.space_after = Pt(2)
            _add_styled_run(p, c["name"], font_name, sz - 0.3, tc, bold=True)
            extra = ""
            if c["issuer"]:
                extra += f" — {c['issuer']}"
            if c["year"]:
                extra += f" ({c['year']})"
            if extra:
                _add_styled_run(p, extra, font_name, sz - 0.4, mc)
        return

    if section_key == "achievements" and data.get("achievements"):
        _section_heading("Achievements & Awards")
        for ach in data["achievements"]:
            p = _new_para()
            p.paragraph_format.left_indent = Mm(4.0)
            p.paragraph_format.first_line_indent = Mm(-3.0)
            p.paragraph_format.space_before = Pt(1)
            p.paragraph_format.space_after = Pt(1.8)
            _add_styled_run(p, "•  ", font_name, sz - 0.3, tc)
            _add_styled_run(p, ach["title"] or "Achievement", font_name, sz - 0.3, tc, bold=True)
            extra = ""
            if ach.get("issuer"):
                extra += f" — {ach['issuer']}"
            if ach.get("year"):
                extra += f" ({ach['year']})"
            if extra:
                _add_styled_run(p, extra, font_name, sz - 0.5, mc)
            if ach.get("desc"):
                p_desc = _new_para()
                p_desc.paragraph_format.left_indent = Mm(4.0)
                p_desc.paragraph_format.space_before = Pt(0)
                p_desc.paragraph_format.space_after = Pt(2)
                _add_styled_run(p_desc, ach["desc"], font_name, sz - 0.6, mc)
        return

    if section_key in ("publications", "relevantCoursework", "leadership"):
        academic_map, _ = _academic_custom_map(data)
        combined = "\n".join(p for p in [str(data.get(section_key) or "").strip(), *academic_map[section_key]] if p)
        if combined.strip():
            heading_map = {
                "publications": "Publications",
                "relevantCoursework": "Relevant Coursework",
                "leadership": "Leadership & Extracurricular Activities",
            }
            _section_heading(heading_map[section_key])
            for b in parse_bullets(combined):
                _bullet(b)
        return

    if section_key == "languages" and data["languages"]:
        _section_heading("Languages")
        if compact_sidebar:
            for l in data["languages"]:
                p = _new_para()
                p.paragraph_format.space_before = Pt(1)
                p.paragraph_format.space_after = Pt(1.5)
                txt = f"{l['language']} ({l['proficiency']})" if l["proficiency"] else l["language"]
                _add_styled_run(p, txt, font_name, sz - 0.3, tc)
        else:
            p = _new_para()
            p.paragraph_format.space_before = Pt(1)
            p.paragraph_format.space_after = Pt(2)
            joined = "   •   ".join(
                f"{l['language']} ({l['proficiency']})" if l["proficiency"] else l["language"]
                for l in data["languages"]
            )
            _add_styled_run(p, joined, font_name, sz - 0.3, tc)
        return

    if section_key.startswith("custom:"):
        target_id = section_key.split(":", 1)[1]
        if spec.id == "classic-academic":
            _, consumed = _academic_custom_map(data)
            if target_id in consumed:
                return
        for idx, custom in enumerate(data["customSections"]):
            if str(custom.get("id") or idx) == target_id:
                _section_heading(custom["title"])
                for line in parse_bullets(custom["content"]):
                    _bullet(line)
                break


def generate_docx_bytes(
    theme: str,
    raw_data: dict[str, Any],
    styling: dict[str, Any] | None = None,
) -> bytes:
    """
    Generate a clean, editable A4 .docx resume preserving template layout, colors,
    typography, margins, and multi-page keep-with-next pagination behavior.
    """
    spec = resolve_template_spec(theme, styling)
    data = normalize_resume_data(raw_data or {})
    font_name = _font_family(spec)

    doc = Document()
    section = doc.sections[0]
    section.page_width = Mm(210)
    section.page_height = Mm(297)
    margin_mm = 13.0
    section.left_margin = Mm(margin_mm)
    section.right_margin = Mm(margin_mm)
    section.top_margin = Mm(margin_mm)
    section.bottom_margin = Mm(margin_mm)

    content_width_mm = 210.0 - 2 * margin_mm

    # Configure base Normal style
    normal_style = doc.styles["Normal"]
    normal_style.font.name = font_name
    normal_style.font.size = Pt(spec.base_font_size)
    normal_style.font.color.rgb = _rgb(spec.text_color)

    doc.core_properties.title = f"{data['name']} - Resume"
    doc.core_properties.author = data["name"]

    _add_header_to_doc(doc, data, spec, font_name, content_width_mm)
    ordered_keys = get_ordered_visible_sections(data, spec)

    if spec.layout == "two_col_left":
        sidebar_keys = [k for k in ordered_keys if k in spec.sidebar_sections]
        main_keys = [k for k in ordered_keys if k not in spec.sidebar_sections]

        left_w_mm = content_width_mm * 0.33
        right_w_mm = content_width_mm - left_w_mm

        tbl = doc.add_table(rows=1, cols=2)
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        tbl.autofit = False
        _clear_table_borders(tbl)

        left_cell = tbl.cell(0, 0)
        right_cell = tbl.cell(0, 1)
        left_cell.width = Mm(left_w_mm)
        right_cell.width = Mm(right_w_mm)
        left_cell.vertical_alignment = WD_ALIGN_VERTICAL.TOP
        right_cell.vertical_alignment = WD_ALIGN_VERTICAL.TOP

        _set_cell_background(left_cell, spec.sidebar_bg)
        _set_cell_margins(left_cell, top_dxa=100, bottom_dxa=100, left_dxa=140, right_dxa=140)
        _set_cell_margins(right_cell, top_dxa=100, bottom_dxa=100, left_dxa=200, right_dxa=60)

        left_reusable = [left_cell.paragraphs[0]]
        if spec.header_style == "sidebar":
            p_name = left_reusable.pop(0)
            p_name.paragraph_format.space_before = Pt(0)
            p_name.paragraph_format.space_after = Pt(2)
            _add_styled_run(p_name, data["name"], font_name, 17.5, RGBColor(255, 255, 255), bold=True)
            if data["targetJobTitle"]:
                p_role = left_cell.add_paragraph()
                p_role.paragraph_format.space_before = Pt(0)
                p_role.paragraph_format.space_after = Pt(3)
                _add_styled_run(p_role, data["targetJobTitle"], font_name, 9.6, RGBColor(236, 243, 255), bold=True)
            for item in (data["email"], data["phone"], data["location"], *data["links"]):
                if item:
                    p_meta = left_cell.add_paragraph()
                    p_meta.paragraph_format.space_before = Pt(0.5)
                    p_meta.paragraph_format.space_after = Pt(1)
                    _add_styled_run(p_meta, item, font_name, 8.2, RGBColor(230, 238, 252))

        for k in sidebar_keys:
            _add_section_to_container(
                left_cell,
                k,
                data,
                spec,
                font_name,
                right_tab_mm=0.0,
                compact_sidebar=True,
                first_para_reusable=left_reusable,
            )

        right_reusable = [right_cell.paragraphs[0]]
        for k in main_keys:
            _add_section_to_container(
                right_cell,
                k,
                data,
                spec,
                font_name,
                right_tab_mm=right_w_mm - 5.0,
                compact_sidebar=False,
                first_para_reusable=right_reusable,
            )
    else:
        for k in ordered_keys:
            _add_section_to_container(
                doc,
                k,
                data,
                spec,
                font_name,
                right_tab_mm=content_width_mm - 1.0,
                compact_sidebar=False,
                first_para_reusable=None,
            )

    out = BytesIO()
    doc.save(out)
    return out.getvalue()
