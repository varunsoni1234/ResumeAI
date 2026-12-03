from __future__ import annotations

from datetime import datetime, timezone
import math
import uuid
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import desc, func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import require_admin
from app.core.admin_security import (
    create_admin_access_token,
    ensure_initial_admin_seeded,
    hash_password,
    verify_password,
)
from app.core.database import get_db
from app.core.rate_limit import rate_limit_dependency
from app.models.admin import AdminAccount
from app.models.ats_evaluation import AtsEvaluation
from app.models.contact import ContactSubmission
from app.models.resume import Resume
from app.models.user import User
from app.schemas.admin import (
    AdminAtsActivityItem,
    AdminAtsActivityPage,
    AdminChangePasswordRequest,
    AdminContactItem,
    AdminContactsPage,
    AdminLoginRequest,
    AdminLoginResponse,
    AdminOverviewResponse,
    AdminProfileOut,
    AdminResumeItem,
    AdminResumesPage,
    AdminUserItem,
    AdminUserStatusUpdate,
    AdminUsersPage,
    ModeStat,
    TemplateStat,
)

router = APIRouter()


def _paginate_total_pages(total: int, page_size: int) -> int:
    return max(1, math.ceil(total / max(1, page_size)))


def _user_counts_maps(db: Session, user_ids: list[uuid.UUID]) -> tuple[dict[uuid.UUID, int], dict[uuid.UUID, int]]:
    if not user_ids:
        return {}, {}
    resume_rows = db.execute(
        select(Resume.user_id, func.count(Resume.id))
        .where(Resume.user_id.in_(user_ids))
        .group_by(Resume.user_id)
    ).all()
    ats_rows = db.execute(
        select(AtsEvaluation.user_id, func.count(AtsEvaluation.id))
        .where(AtsEvaluation.user_id.in_(user_ids))
        .group_by(AtsEvaluation.user_id)
    ).all()
    return dict(resume_rows), dict(ats_rows)


# ---------------------------------------------------------------------------
# Admin Authentication (strictly separate from Firebase User Auth)
# ---------------------------------------------------------------------------

@router.post(
    "/auth/login",
    response_model=AdminLoginResponse,
    dependencies=[Depends(rate_limit_dependency("admin-login", max_requests=15, window_seconds=60))],
)
def admin_login(
    payload: AdminLoginRequest,
    db: Session = Depends(get_db),
) -> AdminLoginResponse:
    """Authenticate an administrator using backend-verified credentials and return an Admin JWT."""
    ensure_initial_admin_seeded(db)
    login_id = payload.login_id.strip().lower()
    admin = db.scalar(select(AdminAccount).where(AdminAccount.login_id == login_id))
    if not admin or not verify_password(payload.password, admin.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid admin ID or password.",
        )
    if not admin.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator account is deactivated.",
        )

    admin.last_login_at = datetime.now(timezone.utc)
    db.add(admin)
    db.commit()
    db.refresh(admin)

    token, expires_in = create_admin_access_token(admin)
    return AdminLoginResponse(
        access_token=token,
        expires_in=expires_in,
        admin=AdminProfileOut.model_validate(admin),
    )


@router.get("/auth/me", response_model=AdminProfileOut)
def admin_me(current_admin: AdminAccount = Depends(require_admin)) -> AdminProfileOut:
    return AdminProfileOut.model_validate(current_admin)


@router.post("/auth/change-password", response_model=AdminProfileOut)
def admin_change_password(
    payload: AdminChangePasswordRequest,
    current_admin: AdminAccount = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminProfileOut:
    """Change the authenticated administrator's password after verifying current credentials."""
    if not verify_password(payload.current_password, current_admin.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )
    if payload.current_password == payload.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must differ from your current password.",
        )

    current_admin.password_hash = hash_password(payload.new_password)
    current_admin.must_change_password = False
    db.add(current_admin)
    db.commit()
    db.refresh(current_admin)
    return AdminProfileOut.model_validate(current_admin)


# ---------------------------------------------------------------------------
# Overview Metrics & Analytics
# ---------------------------------------------------------------------------

@router.get("/overview", response_model=AdminOverviewResponse)
def admin_overview(
    _admin: AdminAccount = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminOverviewResponse:
    total_users = db.scalar(select(func.count(User.id))) or 0
    active_users = db.scalar(select(func.count(User.id)).where(User.is_active.is_(True))) or 0
    suspended_users = total_users - active_users

    total_resumes = db.scalar(select(func.count(Resume.id))) or 0
    total_ats = db.scalar(select(func.count(AtsEvaluation.id))) or 0
    avg_ats = db.scalar(select(func.avg(AtsEvaluation.overall_score)))
    total_contacts = db.scalar(select(func.count(ContactSubmission.id))) or 0

    theme_rows = db.execute(
        select(Resume.theme, func.count(Resume.id))
        .group_by(Resume.theme)
        .order_by(desc(func.count(Resume.id)))
    ).all()
    template_distribution = [TemplateStat(theme=str(t or "classic"), count=int(c)) for t, c in theme_rows]

    all_breakdowns = db.scalars(select(AtsEvaluation.breakdown)).all()
    mode_counts: dict[str, int] = {}
    for br in all_breakdowns:
        m = str((br or {}).get("mode") or "jd_matched")
        mode_counts[m] = mode_counts.get(m, 0) + 1
    ats_mode_distribution = [ModeStat(mode=k, count=v) for k, v in mode_counts.items()]

    recent_users_rows = db.scalars(select(User).order_by(desc(User.created_at)).limit(5)).all()
    res_map, ats_map = _user_counts_maps(db, [u.id for u in recent_users_rows])
    recent_signups = [
        AdminUserItem(
            id=u.id,
            email=u.email,
            full_name=u.full_name,
            auth_provider=u.auth_provider,
            role=u.role,
            app_theme=u.app_theme,
            is_active=u.is_active,
            resume_count=res_map.get(u.id, 0),
            ats_count=ats_map.get(u.id, 0),
            created_at=u.created_at,
        )
        for u in recent_users_rows
    ]

    recent_ats_rows = db.execute(
        select(AtsEvaluation, User.email, Resume.title)
        .join(User, AtsEvaluation.user_id == User.id)
        .outerjoin(Resume, AtsEvaluation.resume_id == Resume.id)
        .order_by(desc(AtsEvaluation.created_at))
        .limit(6)
    ).all()
    recent_ats = [
        AdminAtsActivityItem(
            id=ev.id,
            target_role=ev.target_role,
            overall_score=ev.overall_score,
            mode=str((ev.breakdown or {}).get("mode") or "jd_matched"),
            tfidf_cosine_similarity=(ev.breakdown or {}).get("tfidf_cosine_similarity"),
            user_email=u_email,
            resume_title=r_title,
            created_at=ev.created_at,
        )
        for ev, u_email, r_title in recent_ats_rows
    ]

    return AdminOverviewResponse(
        total_users=int(total_users),
        active_users=int(active_users),
        suspended_users=int(suspended_users),
        total_resumes=int(total_resumes),
        total_ats_evaluations=int(total_ats),
        average_ats_score=round(float(avg_ats), 1) if avg_ats is not None else None,
        total_contacts=int(total_contacts),
        template_distribution=template_distribution,
        ats_mode_distribution=ats_mode_distribution,
        recent_signups=recent_signups,
        recent_ats=recent_ats,
    )


# ---------------------------------------------------------------------------
# User Management
# ---------------------------------------------------------------------------

@router.get("/users", response_model=AdminUsersPage)
def list_admin_users(
    q: str = Query(default="", max_length=120),
    status_filter: str = Query(default="all", alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=50),
    _admin: AdminAccount = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminUsersPage:
    stmt = select(User)
    if q.strip():
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(User.email.ilike(like), User.full_name.ilike(like)))
    if status_filter == "active":
        stmt = stmt.where(User.is_active.is_(True))
    elif status_filter in {"suspended", "inactive"}:
        stmt = stmt.where(User.is_active.is_(False))

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    offset = (page - 1) * page_size
    rows = db.scalars(stmt.order_by(desc(User.created_at)).offset(offset).limit(page_size)).all()

    res_map, ats_map = _user_counts_maps(db, [u.id for u in rows])
    items = [
        AdminUserItem(
            id=u.id,
            email=u.email,
            full_name=u.full_name,
            auth_provider=u.auth_provider,
            role=u.role,
            app_theme=u.app_theme,
            is_active=u.is_active,
            resume_count=res_map.get(u.id, 0),
            ats_count=ats_map.get(u.id, 0),
            created_at=u.created_at,
        )
        for u in rows
    ]
    return AdminUsersPage(
        items=items,
        total=int(total),
        page=page,
        page_size=page_size,
        total_pages=_paginate_total_pages(int(total), page_size),
    )


@router.patch("/users/{user_id}/status", response_model=AdminUserItem)
def update_user_status(
    user_id: uuid.UUID,
    payload: AdminUserStatusUpdate,
    _admin: AdminAccount = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminUserItem:
    user = db.scalar(select(User).where(User.id == user_id))
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    user.is_active = payload.is_active
    db.add(user)
    db.commit()
    db.refresh(user)

    res_map, ats_map = _user_counts_maps(db, [user.id])
    return AdminUserItem(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        auth_provider=user.auth_provider,
        role=user.role,
        app_theme=user.app_theme,
        is_active=user.is_active,
        resume_count=res_map.get(user.id, 0),
        ats_count=ats_map.get(user.id, 0),
        created_at=user.created_at,
    )


# ---------------------------------------------------------------------------
# Resume Management
# ---------------------------------------------------------------------------

@router.get("/resumes", response_model=AdminResumesPage)
def list_admin_resumes(
    q: str = Query(default="", max_length=120),
    theme: str = Query(default="all", max_length=64),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=50),
    _admin: AdminAccount = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminResumesPage:
    stmt = select(Resume, User.email, User.full_name).join(User, Resume.user_id == User.id)
    if q.strip():
        like = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Resume.title.ilike(like),
                Resume.target_role.ilike(like),
                User.email.ilike(like),
                User.full_name.ilike(like),
            )
        )
    if theme and theme != "all":
        stmt = stmt.where(Resume.theme == theme)

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    offset = (page - 1) * page_size
    rows = db.execute(stmt.order_by(desc(Resume.updated_at)).offset(offset).limit(page_size)).all()

    items = [
        AdminResumeItem(
            id=r.id,
            title=r.title,
            theme=r.theme,
            target_role=r.target_role,
            last_ats_score=r.last_ats_score,
            owner_id=r.user_id,
            owner_email=u_email,
            owner_name=u_name,
            created_at=r.created_at,
            updated_at=r.updated_at,
        )
        for r, u_email, u_name in rows
    ]
    return AdminResumesPage(
        items=items,
        total=int(total),
        page=page,
        page_size=page_size,
        total_pages=_paginate_total_pages(int(total), page_size),
    )


@router.delete("/resumes/{resume_id}", status_code=status.HTTP_204_NO_CONTENT)
def admin_delete_resume(
    resume_id: uuid.UUID,
    _admin: AdminAccount = Depends(require_admin),
    db: Session = Depends(get_db),
) -> None:
    resume = db.scalar(select(Resume).where(Resume.id == resume_id))
    if not resume:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found.")
    db.delete(resume)
    db.commit()


# ---------------------------------------------------------------------------
# ATS Activity & Contact Queue
# ---------------------------------------------------------------------------

@router.get("/ats-activity", response_model=AdminAtsActivityPage)
def list_admin_ats_activity(
    q: str = Query(default="", max_length=120),
    mode: str = Query(default="all"),
    min_score: int | None = Query(default=None, ge=0, le=100),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=50),
    _admin: AdminAccount = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminAtsActivityPage:
    stmt = (
        select(AtsEvaluation, User.email, Resume.title)
        .join(User, AtsEvaluation.user_id == User.id)
        .outerjoin(Resume, AtsEvaluation.resume_id == Resume.id)
    )
    if q.strip():
        like = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                AtsEvaluation.target_role.ilike(like),
                User.email.ilike(like),
                Resume.title.ilike(like),
            )
        )
    if min_score is not None:
        stmt = stmt.where(AtsEvaluation.overall_score >= min_score)

    all_rows = db.execute(stmt.order_by(desc(AtsEvaluation.created_at))).all()

    filtered = []
    score_bands = {"excellent_85_plus": 0, "strong_70_84": 0, "moderate_50_69": 0, "needs_work_under_50": 0}
    for ev, u_email, r_title in all_rows:
        ev_mode = str((ev.breakdown or {}).get("mode") or "jd_matched")
        if mode != "all" and ev_mode != mode:
            continue
        if ev.overall_score >= 85:
            score_bands["excellent_85_plus"] += 1
        elif ev.overall_score >= 70:
            score_bands["strong_70_84"] += 1
        elif ev.overall_score >= 50:
            score_bands["moderate_50_69"] += 1
        else:
            score_bands["needs_work_under_50"] += 1
        filtered.append((ev, ev_mode, u_email, r_title))

    total = len(filtered)
    start = (page - 1) * page_size
    slice_rows = filtered[start : start + page_size]

    items = [
        AdminAtsActivityItem(
            id=ev.id,
            target_role=ev.target_role,
            overall_score=ev.overall_score,
            mode=ev_mode,
            tfidf_cosine_similarity=(ev.breakdown or {}).get("tfidf_cosine_similarity"),
            user_email=u_email,
            resume_title=r_title,
            created_at=ev.created_at,
        )
        for ev, ev_mode, u_email, r_title in slice_rows
    ]
    return AdminAtsActivityPage(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=_paginate_total_pages(total, page_size),
        score_bands=score_bands,
    )


@router.get("/contacts", response_model=AdminContactsPage)
def list_admin_contacts(
    q: str = Query(default="", max_length=120),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=50),
    _admin: AdminAccount = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminContactsPage:
    stmt = select(ContactSubmission)
    if q.strip():
        like = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                ContactSubmission.name.ilike(like),
                ContactSubmission.email.ilike(like),
                ContactSubmission.subject.ilike(like),
            )
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    offset = (page - 1) * page_size
    rows = db.scalars(stmt.order_by(desc(ContactSubmission.created_at)).offset(offset).limit(page_size)).all()

    items = [
        AdminContactItem(
            id=c.id,
            name=c.name,
            email=c.email,
            subject=c.subject,
            message=c.message,
            created_at=c.created_at,
        )
        for c in rows
    ]
    return AdminContactsPage(
        items=items,
        total=int(total),
        page=page,
        page_size=page_size,
        total_pages=_paginate_total_pages(int(total), page_size),
    )
