export interface EducationItem {
  school: string;
  degree: string;
  year: string;
  location?: string;
}

export interface ExperienceItem {
  company: string;
  role: string;
  period: string;
  desc: string;
  location?: string;
}

export interface ProjectItem {
  name: string;
  desc: string;
  tech: string;
  period?: string;
  location?: string;
}

export interface CertificationItem {
  name: string;
  issuer: string;
  year: string;
}

export interface AchievementItem {
  title: string;
  issuer: string;
  year: string;
  desc: string;
}

export interface LanguageItem {
  language: string;
  proficiency: string;
}

export interface CustomSectionItem {
  id: string;
  title: string;
  content: string;
}

export interface ResumeData {
  linkedin: string;
  github: string;
  portfolio: string;
  website: string;
  name: string;
  headline?: string;
  email: string;
  phone: string;
  location: string;
  summary: string;
  skills: string;
  education: EducationItem[];
  experience: ExperienceItem[];
  projects: ProjectItem[];
  certifications?: CertificationItem[];
  achievements?: AchievementItem[];
  languages?: LanguageItem[];
  publications?: string;
  relevantCoursework?: string;
  leadership?: string;
  customSections?: CustomSectionItem[];
  sectionOrder?: string[];
  hiddenSections?: string[];
  // Target job profile & matching metadata
  targetJobTitle?: string;
  targetIndustry?: string;
  targetSeniority?: string;
  targetJobDescription?: string;
  atsScore?: number;
}

export type ResumeTheme =
  | "classic" // 1. ATS-friendly minimal professional
  | "modern" // 2. Modern corporate
  | "software-engineer" // 3. Software developer / IT
  | "data-scientist" // 4. Data science / AI / ML
  | "marketing-sales" // 5. Marketing and sales
  | "finance-accounting" // 6. Finance and accounting
  | "fresher" // 7. Fresher / student
  | "creative-design" // 8. Creative / design
  | "management-executive" // 9. Management / executive
  | "academic-research" // 10. Academic / research
  | "classic-academic" // 11. Classic single-column academic CV
  // Backwards-compatible aliases
  | "experienced"
  | "compact"
  | "technical"
  | "ml-engineer"
  | "devops";

export type ResumeListField = "education" | "experience" | "projects" | "certifications" | "achievements" | "languages";
