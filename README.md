# ResumeAI — AI-Powered ATS Resume Builder

Build ATS-optimized resumes with live compatibility scoring, AI-powered bullet & summary enhancement, 10 tailored resume themes, cloud persistence, and multi-format export (PDF, Print/Vector PDF, PNG, JPEG, TXT, JSON).

## Features

- **10 ATS-Friendly Resume Themes** (`/themes`, `/builder`): Classic, Modern, Software Engineer, Data Scientist, Marketing & Sales, Finance & Accounting, Fresher, Creative Design, Management & Executive, Academic Research.
- **Live ATS Compatibility Checker**: Keyword matching against target Job Descriptions, action verb & metric detection, section completeness, and prioritized recommendations.
- **AI Writing Assistants**: Bullet point action-verb enhancer & AI Executive Summary generator (with Supabase Edge Function + client-side fallback).
- **Flexible Layout Controls**: Section reordering, visibility toggles, curated color palettes, typography controls, and toggleable A4 page-break guides.
- **Export Engine**: Vector browser print (`@media print`), canvas PDF (`jsPDF` + `html2canvas`), PNG, JPEG, TXT clipboard copy, and JSON backup/restore.
- **Cloud Sync & Auth** (`/login`, `/signup`, `/forgot-password`, `/dashboard`, `/profile`): Supabase Authentication, resume CRUD, duplication, local draft import, and user profile settings.

## Tech Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui
- **Backend / Auth**: Supabase (`profiles`, `resumes`, `contact_submissions`, Edge Functions)
- **Testing & Linting**: Vitest, Testing Library, ESLint, TypeScript (`tsc --noEmit`)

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
