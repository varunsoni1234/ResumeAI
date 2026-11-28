# 📋 ResumeAI — Complete Project Requirements & Development Roadmap

> **Project Name:** ResumeAI (ATS-Friendly AI Resume Builder)  
> **Tech Stack:** React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui (Radix UI), TanStack Query, Supabase, jsPDF, html2canvas  
> **Repository:** `d:/resume-ai-project`  
> **Date:** 2026-10-08  

---

## 📌 1. Project Overview & Objectives

**ResumeAI** is a modern, web-based, AI-powered Resume Builder designed to help job seekers generate, customize, evaluate, and export ATS-friendly resumes within minutes.

### Key Goals:
1. **ATS Compliance**: Resumes formatted with clean semantic structure to pass Applicant Tracking Systems without layout breakage.
2. **AI-Powered Automation**: Extract profile data automatically from LinkedIn, GitHub, portfolios, and websites, and enhance bullet points with active verbs and quantifiable achievements.
3. **Multi-Theme Engine**: 10 distinct, industry-tailored themes with live color, font, and typography customizations.
4. **Seamless Multi-Resume Management**: Cloud sync for registered users to manage multiple tailored resumes (with instant local storage fallback for guests).
5. **High-Fidelity Export**: Export to vector/high-DPI PDF, PNG, JPEG, JSON backup, and Plain Text.

---

## 🏗️ 2. Architecture & Tech Stack

* **Frontend Framework:** React 18 with TypeScript (`@vitejs/plugin-react-swc`)
* **Styling & Design System:** Tailwind CSS with custom HSL theme tokens and shadcn/ui components
* **Icons:** Lucide React (`lucide-react`)
* **State & Data Fetching:** React Hooks, TanStack React Query (`@tanstack/react-query`)
* **Routing:** React Router DOM v6 (`react-router-dom`)
* **Backend & Auth:** Supabase (Auth, PostgreSQL Database, Edge Functions)
* **AI Model:** Google Gemini / Lovable AI Gateway Edge Function
* **Export Utilities:** `jspdf`, `html2canvas`, browser `@media print` CSS engine

---

## 🔍 3. Current Implementation Status (Audit)

| Feature / Module | Status | What Is Working | What Is Missing / Needs Work |
| :--- | :---: | :--- | :--- |
| **Landing Page (`/`)** | ✅ 90% | Hero, 3-step guide, feature grid, testimonials, CTA | Interactive theme preview widget, sample resume carousel |
| **Themes Gallery (`/themes`)** | ✅ 95% | 10 theme cards with mini visual previews, "Use Theme" buttons | Filter by industry (Engineering, Fresher, Executive, Creative) |
| **Resume Builder (`/builder`)** | 🟡 65% | Form inputs (Summary, Skills, Education, Experience, Projects), Color & Font picker, basic export | Section reordering, Custom sections (Certifications, Languages), Demo Profile loader, mobile tab switch |
| **10 Themes Renderer** | ✅ 90% | 10 themes implemented in `ResumeThemePreview.tsx` | Enhanced styling fidelity for custom sections & print styling |
| **Auth Flow (`/login`, `/signup`)** | 🟡 50% | UI pages built, basic Supabase signIn/signUp calls | Global `AuthContext`, user session in Navbar, Logout button, Password reset flow |
| **Cloud Database & Dashboard** | 🔴 0% | None (Database schema not created, relies only on `localStorage`) | `profiles` & `resumes` Supabase tables, `/dashboard` (My Resumes) CRUD management page |
| **AI Features** | 🟡 40% | URL link scraper edge function (`auto-fill-resume`) | In-editor AI Bullet Point Improver, AI Summary Generator, ATS Score Checker |
| **Export Engine** | 🟡 60% | Basic PDF/PNG/JPEG handlers | `html2canvas` missing in `package.json`, pixel-perfect vector print PDF, JSON Import/Export |
| **Contact Page (`/contact`)** | 🟡 50% | Form UI with input validation | Real backend submission (Supabase inquiries table / email dispatch) |

---

## 📝 4. Comprehensive Requirements & Remaining Work

### 🔹 Module 1: Critical Fixes & Missing Dependencies
- [ ] **Install & Configure `html2canvas`**: Add `html2canvas` and `@types/html2canvas` to `package.json` to eliminate bundler and runtime export errors.
- [ ] **Verify Production Build**: Ensure `npm run build` passes with zero TypeScript or linting errors.

---

### 🔹 Module 2: Authentication & User Session Management
- [ ] **Create Global Auth Provider (`src/context/AuthContext.tsx`)**:
  - Expose `user`, `session`, `loading`, `signIn`, `signUp`, `signOut`, `resetPassword`.
  - Subscribe to `supabase.auth.onAuthStateChange`.
- [ ] **Upgrade Navbar (`src/components/Navbar.tsx`)**:
  - Show user avatar / initials and dropdown menu when logged in.
  - Dropdown options: "My Resumes", "Profile Settings", "Sign Out".
  - Show "Log In" and "Sign Up" buttons only when unauthenticated.
- [ ] **Add Forgot/Reset Password Flow**:
  - Modal or `/forgot-password` page with Supabase `resetPasswordForEmail`.
- [ ] **Protected Routes**:
  - Wrap `/dashboard` in an auth guard with automatic redirect to `/login`.

---

### 🔹 Module 3: Cloud Database & "My Resumes" Dashboard
- [ ] **Database Schema (Supabase SQL)**:
  - Table `profiles`: `id (uuid, FK auth.users)`, `full_name (text)`, `email (text)`, `avatar_url (text)`, `updated_at (timestamptz)`.
  - Table `resumes`: `id (uuid, PK)`, `user_id (uuid, FK auth.users)`, `title (text)`, `theme (text)`, `data (jsonb)`, `styling (jsonb)`, `is_public (bool)`, `created_at`, `updated_at`.
  - Row Level Security (RLS) policies allowing users to CRUD only their own resumes.
- [ ] **User Dashboard (`src/pages/Dashboard.tsx` / `/dashboard`)**:
  - Grid list of saved resumes with theme preview thumbnails.
  - Actions: **Edit Resume**, **Duplicate**, **Rename Title**, **Delete**.
  - **"Create New Resume"** button leading to template selector.
- [ ] **Cloud Auto-Sync in Resume Builder**:
  - If user is logged in, auto-save / manual save writes to Supabase `resumes` table.
  - If user is guest, save to `localStorage` with a banner: *"Sign up to save unlimited resumes to the cloud"*.
  - Show real-time sync status: `"Saving..."`, `"Saved to Cloud (12:45 PM)"`, or `"Saved to Local Browser"`.

---

### 🔹 Module 4: AI-Powered Smart Resume Tools
- [ ] **AI Bullet Point & Experience Enhancer**:
  - In-place button on Experience and Project description fields: `"✨ Improve with AI"`.
  - Prompts AI to reformat casual descriptions into quantified, action-verb driven ATS bullet points (e.g. *“Helped build backend”* ➡️ *“Architected and deployed high-throughput Node.js microservices, reducing API latency by 35%”*).
- [ ] **AI Summary Generator**:
  - Generates 2-3 tailored summary options based on target job title and entered skills.
- [ ] **ATS Score & Job Match Checker (`src/components/AtsScoreChecker.tsx`)**:
  - Real-time score meter (0-100%) checking:
    - Contact info completeness (Email, Phone, Location, LinkedIn/GitHub).
    - Measurable metrics & numbers present in experience.
    - Strong action verbs ratio.
    - Summary and skills section depth.
    - Actionable recommendations to improve ATS compatibility.
- [ ] **1-Click Demo Profiles (Sample Data)**:
  - Preset profiles: *"Full Stack Engineer"*, *"Data Scientist / ML"*, *"Product Manager"*, *"College Fresher / Intern"*.
  - Users can load sample data with one click to test themes immediately.

---

### 🔹 Module 5: Builder Features, Custom Sections & Section Reordering
- [ ] **Section Reordering & Visibility**:
  - Up / Down controls (or drag handle) to reorder sections:
    - Summary ⇄ Skills ⇄ Experience ⇄ Education ⇄ Projects ⇄ Custom Sections.
  - Toggle visibility switch for any section (e.g. hide Projects for corporate roles, or hide Experience for freshers).
- [ ] **Custom Sections Support**:
  - Add custom section cards: **Certifications**, **Languages**, **Awards & Honors**, **Publications**, **Volunteer Work**.
  - Dynamic fields for custom section items (Title, Issuer/Organization, Date, Description).
- [ ] **Typography & Palette Expansions**:
  - Additional curated font pairings and one-click palette presets (*Modern Indigo*, *Emerald Tech*, *Crimson Executive*, *Slate Minimalist*, *Midnight AI*).

---

### 🔹 Module 6: Export & Print Fidelity
- [ ] **High-Fidelity PDF & Print CSS (`@media print`)**:
  - Add print stylesheet so users can use native browser print (`Ctrl + P` / `Cmd + P`) for 100% crisp vector text and selectable text in exported PDFs.
- [ ] **Multi-Page Handling**:
  - Visual page-break guides in the preview editor so users can see where page 1 ends and page 2 begins.
- [ ] **JSON Backup & Import**:
  - **Export JSON**: Download `.json` backup file of entire resume state.
  - **Import JSON**: Upload `.json` file to restore resume state instantly.
- [ ] **Plain Text / TXT Export**:
  - Format resume into clean, structured plain text for fast copy-pasting into job application forms.

---

### 🔹 Module 7: Mobile Responsiveness & Preview Controls
- [ ] **Mobile Editor Tab Switcher**:
  - On screens `< 1024px`, provide tab bar: `[ ✏️ Edit Details ]` | `[ 👁️ Live Preview ]` with quick export actions.
- [ ] **Zoom & Fullscreen Controls**:
  - Zoom slider / presets (`50%`, `75%`, `100%`, `Fit Width`).
  - Fullscreen Modal view for undisturbed review.

---

### 🔹 Module 8: Contact Form & Support Backend
- [ ] **Supabase Inquiries Table / Email Integration**:
  - Save contact submissions into `contact_submissions` table or send via edge function.
  - Input sanitation and real error/success handling.

---

## 🗄️ 5. Supabase Database Schema (Ready-to-Apply SQL)

```sql
-- 1. Create Profiles table
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  full_name TEXT,
  email TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 2. Create Resumes table
CREATE TABLE IF NOT EXISTS public.resumes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  title TEXT DEFAULT 'Untitled Resume' NOT NULL,
  theme TEXT DEFAULT 'classic' NOT NULL,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  styling JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_public BOOLEAN DEFAULT false NOT NULL,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. Create Contact Submissions table
CREATE TABLE IF NOT EXISTS public.contact_submissions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 4. Enable Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resumes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_submissions ENABLE ROW LEVEL SECURITY;

-- 5. Profiles RLS Policies
CREATE POLICY "Public profiles are viewable by everyone" ON public.profiles
  FOR SELECT USING (true);

CREATE POLICY "Users can insert their own profile" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can update their own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = id);

-- 6. Resumes RLS Policies
CREATE POLICY "Users can view their own resumes" ON public.resumes
  FOR SELECT USING (auth.uid() = user_id OR is_public = true);

CREATE POLICY "Users can insert their own resumes" ON public.resumes
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own resumes" ON public.resumes
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own resumes" ON public.resumes
  FOR DELETE USING (auth.uid() = user_id);

-- 7. Contact Submissions Policies
CREATE POLICY "Anyone can submit contact inquiries" ON public.contact_submissions
  FOR INSERT WITH CHECK (true);
```

---

## 🗺️ 6. Execution Roadmap & Phases

### Phase 1: Foundation & Dependencies (Day 1)
- Install `html2canvas` and ensure project builds cleanly.
- Add print CSS styling to `index.css`.

### Phase 2: Authentication & User State (Day 1-2)
- Implement `AuthContext` with Supabase session listener.
- Update `Navbar` with user avatar, dashboard link, and logout.
- Add password reset feature.

### Phase 3: Cloud Database & Dashboard (Day 2-3)
- Execute Supabase SQL migrations.
- Create `/dashboard` page to list, create, duplicate, rename, and delete resumes.
- Implement cloud sync in `/builder`.

### Phase 4: AI Capabilities & ATS Score Checker (Day 3-4)
- Add in-editor AI Bullet Point Improver.
- Add AI Summary Generator.
- Build live ATS Score & Keyword Optimization meter.
- Add 1-Click Demo Profiles (Software Engineer, Data Scientist, Fresher, PM).

### Phase 5: Advanced Customization & Export Upgrades (Day 4-5)
- Support Custom Sections (Certifications, Languages, Awards).
- Section drag/up-down reordering.
- JSON Backup Import/Export and Plain Text export.

### Phase 6: Mobile Responsiveness & Polish (Day 5)
- Mobile tabbed layout (Edit vs. Preview).
- Zoom & Fullscreen preview controls.
- Complete QA and production build verification.
