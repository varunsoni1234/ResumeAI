from fastapi import APIRouter

from app.api.routes import admin, ai, ats, auth, candidate_profile, contact, export, health, portfolio, resumes

api_router = APIRouter()
api_router.include_router(health.router, tags=["Health"])
api_router.include_router(auth.router, prefix="/auth", tags=["Auth & Profile"])
api_router.include_router(candidate_profile.router, prefix="/profile", tags=["Candidate Profile"])
api_router.include_router(resumes.router, prefix="/resumes", tags=["Resumes"])
api_router.include_router(ai.router, prefix="/ai", tags=["AI"])
api_router.include_router(ats.router, prefix="/ats", tags=["ATS Scoring"])
api_router.include_router(portfolio.router, prefix="/portfolio", tags=["Portfolio Extraction"])
api_router.include_router(export.router, prefix="/export", tags=["Document Export"])
api_router.include_router(admin.router, prefix="/admin", tags=["Admin"])
api_router.include_router(contact.router, prefix="/contact", tags=["Contact"])
