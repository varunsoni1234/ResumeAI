# ResumeAI — AI-Powered ATS Resume Builder

Build ATS-optimized resumes with live compatibility scoring, AI-powered bullet & summary enhancement, 11 tailored resume themes (including **Classic Academic**), cloud persistence, and multi-format export (Selectable Vector PDF via ReportLab, Visual Snapshot PDF, DOCX, Print, PNG, JPEG, TXT, JSON).

## Features

- **11 ATS-Friendly Resume Themes** (`/themes`, `/builder`): Executive Classic, Modern Corporate, Software Engineer, Data & AI/ML, Growth & Marketing, Wall Street Traditional, Graduate / Entry-Level, Editorial Product, Executive Leadership, Academic & Research CV, and Classic Academic.
- **SaaS ATS Compatibility Dashboard**: Independent Python NLP/TF-IDF/LSA & scikit-learn evaluation separating General Quality, Parsing Compatibility, and Job Description Match, paired with tabbed Keyword Gap Checks, prioritized Recommendations, expandable Advanced Technical Analysis, and Evaluation History.
- **AI Writing Assistants**: Gemini-powered summary, bullet enhancement, structured drafting, and non-destructive GitHub/Portfolio/LinkedIn-text extraction with deterministic fallbacks.
- **Flexible Layout Controls**: Section reordering, visibility toggles, curated color palettes, typography controls, and toggleable A4 page-break guides.
- **Export Engine**: Multi-page selectable A4 Vector PDF (`ReportLab` matching two-column sidebars & single-column templates), editable DOCX (`python-docx`), client A4 visual snapshot PDF, PNG, JPEG, TXT clipboard copy, and JSON backup/restore.
- **Cloud Sync & Auth** (`/login`, `/signup`, `/forgot-password`, `/dashboard`, `/profile`, `/admin`): Firebase Authentication, FastAPI REST backend, Supabase PostgreSQL persistence, resume CRUD, duplication, and separate Admin console.

## Tech Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Radix UI / shadcn/ui
- **Backend / Auth**: Python FastAPI, SQLAlchemy + Alembic, Firebase Auth, Supabase PostgreSQL, Gemini API, scikit-learn / NLTK, ReportLab & python-docx
- **Testing & Linting**: Vitest, Testing Library, Pytest, ESLint, TypeScript (`tsc --noEmit`)

## Local Development

1. Install dependencies:
   ```sh
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your Supabase credentials:
   ```sh
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=your-anon-key-here
   ```
3. Start the dev server:
   ```sh
   npm run dev
   ```

## Database Setup (Supabase)

Run `supabase/migrations/20261008000000_init_schema.sql` once in your **Supabase Dashboard → SQL Editor** to create the `profiles`, `resumes`, and `contact_submissions` tables, RLS policies, and `handle_new_user` trigger.

## Production Deployment (Vercel)

`vercel.json` is pre-configured with SPA rewrites, security headers, and asset caching.

1. Push this repository to GitHub (`.env` is gitignored).
2. Import the repository in [Vercel](https://vercel.com/new) (Framework Preset: **Vite**).
3. Add environment variables in Vercel **Project Settings → Environment Variables**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
4. Deploy.
5. In **Supabase Dashboard → Authentication → URL Configuration**, add your Vercel domain to **Site URL** and **Redirect URLs** (e.g., `https://your-app.vercel.app/**`).

## Scripts

- `npm run dev` — Start Vite dev server
- `npm run build` — Build production bundle (`dist/`)
- `npm run lint` — Run ESLint
- `npm test` — Run Vitest unit tests
