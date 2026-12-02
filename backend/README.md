# ResumeAI Backend (FastAPI + SQLAlchemy + Alembic + Firebase Auth)

## Local Setup

1. Activate the Python virtual environment (or run directly via `.venv\Scripts\python.exe`):
   ```powershell
   cd backend
   .\.venv\Scripts\Activate.ps1
   ```
2. Configure `backend/.env` (from `backend/.env.example`):
   - `DATABASE_URL`: Supabase PostgreSQL connection string (`postgresql+psycopg://...`).
   - `DIRECT_URL`: Direct PostgreSQL URL (optional, used by Alembic if `DATABASE_URL` uses PgBouncer `:6543`).
   - `FIREBASE_CREDENTIALS_PATH` (or `FIREBASE_CREDENTIALS_JSON` / `FIREBASE_PROJECT_ID`): Firebase Admin SDK credentials.
3. Run Alembic migrations against Supabase PostgreSQL (non-destructive: preserves existing `profiles`, `resumes`, and `contact_submissions` rows if present):
   ```powershell
   .\.venv\Scripts\alembic.exe upgrade head
   ```
4. Start the FastAPI dev server:
   ```powershell
   .\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
   ```
5. Run backend tests:
   ```powershell
   .\.venv\Scripts\python.exe -m pytest -v
   ```
