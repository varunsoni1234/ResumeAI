import re
import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.rate_limit import rate_limit_dependency
from app.models.resume import Resume
from app.models.user import User
from app.schemas.export import ResumeExportRequest
from app.services import export_docx, export_pdf

router = APIRouter(
    dependencies=[Depends(rate_limit_dependency("export", max_requests=30, window_seconds=60))]
)

_DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


def _safe_ascii_filename(raw_title: str, ext: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", (raw_title or "resume").strip()).strip("_")
    base = slug[:64] or "resume"
    return f"{base}.{ext}"


def _binary_download_response(content: bytes, filename: str, media_type: str) -> Response:
    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/pdf")
def export_pdf_endpoint(
    payload: ResumeExportRequest,
    _current_user: User = Depends(get_current_user),
) -> Response:
    """Render an A4 vector PDF via ReportLab preserving selected template, margins, and multi-page splits."""
    pdf_bytes = export_pdf.generate_pdf_bytes(payload.theme, payload.data, payload.styling)
    filename = _safe_ascii_filename(payload.title, "pdf")
    return _binary_download_response(pdf_bytes, filename, "application/pdf")


@router.post("/docx")
def export_docx_endpoint(
    payload: ResumeExportRequest,
    _current_user: User = Depends(get_current_user),
) -> Response:
    """Render an editable A4 Word (.docx) document via python-docx matching the selected template."""
    docx_bytes = export_docx.generate_docx_bytes(payload.theme, payload.data, payload.styling)
    filename = _safe_ascii_filename(payload.title, "docx")
    return _binary_download_response(docx_bytes, filename, _DOCX_MIME)


@router.get("/{resume_id}/{fmt}")
def export_saved_resume_endpoint(
    resume_id: uuid.UUID,
    fmt: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    """Export an owned saved resume directly as ReportLab PDF or python-docx DOCX."""
    normalized_fmt = fmt.lower().strip()
    if normalized_fmt not in {"pdf", "docx"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported export format. Choose 'pdf' or 'docx'.",
        )

    resume = db.scalar(
        select(Resume).where(Resume.id == resume_id, Resume.user_id == current_user.id)
    )
    if not resume:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found.")

    if normalized_fmt == "pdf":
        data_bytes = export_pdf.generate_pdf_bytes(resume.theme, resume.data or {}, resume.styling or {})
        return _binary_download_response(data_bytes, _safe_ascii_filename(resume.title, "pdf"), "application/pdf")

    data_bytes = export_docx.generate_docx_bytes(resume.theme, resume.data or {}, resume.styling or {})
    return _binary_download_response(data_bytes, _safe_ascii_filename(resume.title, "docx"), _DOCX_MIME)
