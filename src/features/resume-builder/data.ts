import type { ResumeData, ResumeTheme } from "./types";

export const blankResumeData: ResumeData = {
  linkedin: "",
  github: "",
  portfolio: "",
  website: "",
  name: "",
  headline: "",
  email: "",
  phone: "",
  location: "",
  summary: "",
  skills: "",
  education: [],
  experience: [],
  projects: [],
  certifications: [],
  achievements: [],
  languages: [],
  publications: "",
  relevantCoursework: "",
  leadership: "",
  customSections: [],
  sectionOrder: [
    "summary",
    "skills",
    "experience",
    "projects",
    "education",
    "certifications",
    "achievements",
    "publications",
    "relevantCoursework",
    "leadership",
    "languages",
  ],
  hiddenSections: [],
  targetJobTitle: "",
  targetJobDescription: "",
};

const SAMPLE_NAMES = new Set(["john doe", "dr. alex rivera", "emily zhang", "marcus vance", "arjun mehta"]);
const SAMPLE_EMAILS = new Set([
  "john.doe@example.com",
  "alex.rivera@ai-research.org",
  "emily.zhang@alumni.edu",
  "marcus.vance@executive.io",
  "arjun.mehta@university.edu",
]);
const SAMPLE_URL_MARKERS = [
  "johndoe",
  "alex-rivera-ds",
  "alexrivera",
  "emilyzhang",
  "marcus-vance-pm",
  "marcusvance",
  "arjunmehta",
];

export function isSampleResumeData(data?: Partial<ResumeData> | null): boolean {
  if (!data) return false;
  const name = (data.name || "").trim().toLowerCase();
  const email = (data.email || "").trim().toLowerCase();
  const linksBlob = [data.linkedin, data.github, data.portfolio, data.website]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return (
    SAMPLE_NAMES.has(name) ||
    SAMPLE_EMAILS.has(email) ||
    SAMPLE_URL_MARKERS.some((marker) => linksBlob.includes(marker))
  );
}

export function createCleanUserResumeData(
  fullName?: string | null,
  email?: string | null,
): ResumeData {
  return {
    ...blankResumeData,
    name: (fullName || "").trim(),
    email: (email || "").trim(),
    education: [],
    experience: [],
    projects: [],
    certifications: [],
    achievements: [],
    languages: [],
    publications: "",
    relevantCoursework: "",
    leadership: "",
    customSections: [],
    sectionOrder: [...(blankResumeData.sectionOrder || [])],
    hiddenSections: [],
  };
}

export const defaultResumeData: ResumeData = {
  linkedin: "https://linkedin.com/in/johndoe",
  github: "https://github.com/johndoe",
  portfolio: "https://johndoe.dev",
  website: "",
  name: "John Doe",
  email: "john.doe@example.com",
  phone: "+1 (555) 234-5678",
  location: "San Francisco, CA",
  summary: "Results-driven Senior Software Engineer with 6+ years of expertise in architecting high-performance distributed systems and cloud applications. Spearheaded microservices migration serving 15M+ monthly active users with 99.99% uptime.",
  skills: "React, TypeScript, Next.js, Node.js, Python, FastAPI, PostgreSQL, Redis, Docker, Kubernetes, AWS (ECS, Lambda, S3), GraphQL, CI/CD",
  education: [
    { school: "University of California, Berkeley", degree: "B.S. Computer Science", year: "2018" },
    { school: "Stanford University", degree: "M.S. Software Systems", year: "2020" },
  ],
  experience: [
    {
      company: "Google Cloud",
      role: "Senior Software Engineer",
      period: "2022 - Present",
      desc: "• Architected high-throughput event-driven microservices processing 12,000 requests/sec with sub-50ms latency.\n• Mentored 6 junior engineers and improved team test coverage from 64% to 92%.\n• Optimized database query plans and Redis caching, cutting cloud infrastructure costs by $180,000 annually.",
    },
    {
      company: "Stripe",
      role: "Software Engineer",
      period: "2019 - 2022",
      desc: "• Built customizable merchant checkout dashboards using React and TypeScript used by 45,000+ businesses.\n• Implemented automated CI/CD deployment pipelines reducing deployment rollback rate by 75%.\n• Collaborated with product designers to launch international multi-currency payment workflows.",
    },
  ],
  projects: [
    {
      name: "AI Resume & ATS Optimization Engine",
      desc: "Built full-stack AI resume parser using NLP and LLMs with instant semantic scoring and keyword tailoring.",
      tech: "Next.js, TypeScript, Python, Gemini API, PostgreSQL, Tailwind CSS",
    },
    {
      name: "Distributed Real-Time Collaboration Canvas",
      desc: "Engineered real-time canvas editor supporting concurrent multi-user editing with conflict-free replicated data types (CRDTs).",
      tech: "React, WebSockets, Redis, WebAssembly, Go",
    },
  ],
  certifications: [
    { name: "AWS Certified Solutions Architect – Professional", issuer: "Amazon Web Services", year: "2023" },
    { name: "Certified Kubernetes Administrator (CKA)", issuer: "Cloud Native Computing Foundation", year: "2022" },
  ],
  languages: [
    { language: "English", proficiency: "Native / Bilingual" },
    { language: "Spanish", proficiency: "Professional Working" },
  ],
  achievements: [
    { title: "Cloud Architecture Excellence Award", issuer: "Engineering Summit", year: "2023", desc: "Recognized for multi-region microservices reliability." },
  ],
  sectionOrder: ["summary", "skills", "experience", "projects", "education", "certifications", "achievements", "languages"],
  hiddenSections: [],
};

export const demoProfiles: Record<string, { label: string; role: string; data: ResumeData; recommendedTheme: ResumeTheme }> = {
  softwareEngineer: {
    label: "Senior Software Engineer",
    role: "Full-Stack & Cloud Architecture",
    recommendedTheme: "software-engineer",
    data: defaultResumeData,
  },
  dataScientist: {
    label: "AI / Data Scientist",
    role: "Machine Learning & Analytics",
    recommendedTheme: "data-scientist",
    data: {
      linkedin: "https://linkedin.com/in/alex-rivera-ds",
      github: "https://github.com/alexrivera-ai",
      portfolio: "https://alexrivera.ai",
      website: "",
      name: "Dr. Alex Rivera",
      email: "alex.rivera@ai-research.org",
      phone: "+1 (555) 876-5432",
      location: "Boston, MA",
      summary: "Lead Data Scientist and Machine Learning Researcher with 7+ years delivering production-grade predictive models and generative AI systems. Proven record in increasing forecasting accuracy by 28% and scaling NLP inference pipelines.",
      skills: "Python, PyTorch, TensorFlow, Scikit-Learn, SQL, Pandas, NumPy, Spark, MLflow, AWS SageMaker, Docker, LLM Fine-Tuning, RAG Architecture",
      education: [
        { school: "Massachusetts Institute of Technology", degree: "Ph.D. in Computational Data Science", year: "2020" },
        { school: "Carnegie Mellon University", degree: "B.S. in Applied Mathematics & Statistics", year: "2016" },
      ],
      experience: [
        {
          company: "OpenAI Ecosystem Partner Labs",
          role: "Lead Machine Learning Engineer",
          period: "2021 - Present",
          desc: "• Designed enterprise retrieval-augmented generation (RAG) pipelines over 50M+ unstructured documents with 94% precision.\n• Deployed transformer models on GPU clusters reducing p99 inference latency from 320ms to 45ms.\n• Led cross-functional research teams publishing 3 papers at NeurIPS and ICML on efficient model quantization.",
        },
        {
          company: "Spotify",
          role: "Senior Data Scientist",
          period: "2018 - 2021",
          desc: "• Developed contextual recommendation algorithms that lifted user session listening time by 14.2% across 8M daily active listeners.\n• Automated feature engineering workflows processing 2TB daily streaming logs using Apache Spark and Databricks.",
        },
      ],
      projects: [
        {
          name: "DeepHealth: Medical Imaging Classifier",
          desc: "Built multi-modal vision transformer diagnosing chest radiographs with 98.2% AUROC, outperforming existing baselines.",
          tech: "PyTorch, TorchVision, FastAPI, Docker, CUDA",
        },
        {
          name: "Automated Stock Market Sentiment Engine",
          desc: "Streamed real-time financial news and social sentiments with BERT embeddings for quantitative trading signals.",
          tech: "Python, HuggingFace, Kafka, Cassandra, Docker",
        },
      ],
      certifications: [
        { name: "TensorFlow Certified Developer", issuer: "Google", year: "2021" },
        { name: "AWS Certified Machine Learning – Specialty", issuer: "Amazon Web Services", year: "2022" },
      ],
      languages: [
        { language: "English", proficiency: "Native" },
        { language: "German", proficiency: "Conversational" },
      ],
      sectionOrder: ["summary", "skills", "experience", "projects", "education", "certifications", "languages"],
      hiddenSections: [],
    },
  },
  fresher: {
    label: "College Graduate / Fresher",
    role: "Junior Developer / Tech Intern",
    recommendedTheme: "fresher",
    data: {
      linkedin: "https://linkedin.com/in/emily-zhang-dev",
      github: "https://github.com/emilyzhang-code",
      portfolio: "https://emilyzhang.github.io",
      website: "",
      name: "Emily Zhang",
      email: "emily.zhang@alumni.edu",
      phone: "+1 (555) 432-1098",
      location: "Seattle, WA",
      summary: "Ambitious Computer Science Graduate (GPA 3.88/4.0) with strong foundations in full-stack web development, data structures, and algorithms. Built 4 production web applications with 1,500+ active users during university hackathons.",
      skills: "JavaScript, TypeScript, React, Tailwind CSS, Python, Node.js, Express, MongoDB, Git, GitHub Actions, Figma, Linux",
      education: [
        { school: "University of Washington", degree: "B.S. in Computer Science (Dean's Honor List)", year: "2024" },
      ],
      experience: [
        {
          company: "TechNova Inc.",
          role: "Software Engineering Intern",
          period: "Summer 2023",
          desc: "• Developed responsive UI components for the customer onboarding portal using React and Tailwind CSS.\n• Created 25+ unit and integration tests with Vitest, increasing test coverage by 18%.\n• Resolved 14 critical UI bug tickets ahead of quarterly product release.",
        },
      ],
      projects: [
        {
          name: "CampusConnect — Student Peer Tutoring App",
          desc: "Full-stack mobile-responsive marketplace connecting university students with peer tutors. Handled authentication, bookings, and messaging.",
          tech: "React, Node.js, Express, MongoDB, Socket.io",
        },
        {
          name: "Smart Expense & Budget Tracker",
          desc: "Visual personal finance manager with categorized spending charts, CSV statement parser, and monthly budget alerts.",
          tech: "TypeScript, Next.js, Chart.js, Supabase",
        },
      ],
      certifications: [
        { name: "Meta Front-End Developer Professional Certificate", issuer: "Meta / Coursera", year: "2023" },
      ],
      languages: [
        { language: "English", proficiency: "Native" },
        { language: "Mandarin Chinese", proficiency: "Bilingual" },
      ],
      sectionOrder: ["education", "skills", "projects", "experience", "certifications", "languages", "summary"],
      hiddenSections: [],
    },
  },
  productManager: {
    label: "Senior Product Manager",
    role: "Product Strategy & Growth",
    recommendedTheme: "experienced",
    data: {
      linkedin: "https://linkedin.com/in/marcus-vance-pm",
      github: "",
      portfolio: "https://marcusvance.me",
      website: "",
      name: "Marcus Vance",
      email: "marcus.vance@executive.io",
      phone: "+1 (555) 345-6789",
      location: "New York, NY",
      summary: "Strategic Lead Product Manager with 8+ years scaling B2B SaaS and consumer tech products from 0 to $20M ARR. Expert in product roadmapping, user research, agile execution, and cross-functional leadership across design and engineering teams.",
      skills: "Product Roadmapping, OKR Strategy, Data Analytics (Mixpanel, Amplitude, SQL), Agile / Scrum, User Research, Wireframing, A/B Testing, Go-To-Market (GTM)",
      education: [
        { school: "Columbia Business School", degree: "Master of Business Administration (MBA)", year: "2018" },
        { school: "Cornell University", degree: "B.A. in Economics & Information Science", year: "2015" },
      ],
      experience: [
        {
          company: "HubSpot",
          role: "Principal Product Manager",
          period: "2021 - Present",
          desc: "• Defined product vision and executed the roadmap for AI-assisted CRM features, driving $14M net new ARR in year one.\n• Led a 22-person squad of engineers, UX researchers, and marketers across 3 global hubs.\n• Improved user retention by 23% by redesigning core workflow navigation based on 100+ user interviews.",
        },
        {
          company: "DoorDash",
          role: "Senior Product Manager (Merchant Growth)",
          period: "2018 - 2021",
          desc: "• Launched merchant self-serve onboarding flow, cutting merchant activation time from 14 days to 48 hours.\n• Spearheaded A/B testing experimentation program increasing merchant conversion rate by 19.5%.",
        },
      ],
      projects: [
        {
          name: "B2B SaaS Growth & Churn Predictive Engine",
          desc: "Conceptualized and launched customer health scoring dashboard identifying at-risk accounts 60 days before contract renewal.",
          tech: "Mixpanel, Salesforce CRM, Snowflake, Tableau",
        },
      ],
      certifications: [
        { name: "Pragmatic Institute Certified (PMC-III)", issuer: "Pragmatic Institute", year: "2020" },
        { name: "Certified Scrum Product Owner (CSPO)", issuer: "Scrum Alliance", year: "2019" },
      ],
      languages: [
        { language: "English", proficiency: "Native" },
        { language: "French", proficiency: "Professional" },
      ],
      sectionOrder: ["summary", "experience", "skills", "projects", "education", "certifications", "languages"],
      hiddenSections: [],
    },
  },
  classicAcademic: {
    label: "Classic Academic CV",
    role: "CS Honours & Research Candidate",
    recommendedTheme: "classic-academic",
    data: {
      linkedin: "https://linkedin.com/in/arjunmehta",
      github: "https://github.com/arjunmehta",
      portfolio: "https://arjunmehta.edu",
      website: "",
      name: "Arjun Mehta",
      headline: "B.Tech Computer Science & Engineering Candidate",
      email: "arjun.mehta@university.edu",
      phone: "+1 (555) 412-8890",
      location: "Boston, MA",
      summary: "Final-year Computer Science student focused on distributed systems, applied machine learning, and compiler optimization with industry internship and peer-reviewed research experience.",
      skills: "Languages: C++, Python, TypeScript, SQL\nFrameworks: React, Node.js, FastAPI, PyTorch\nTools & Platforms: Linux, Git, Docker, PostgreSQL, LaTeX",
      education: [
        { school: "Institute of Technology", degree: "Bachelor of Technology — Computer Science and Engineering (CGPA: 9.2/10)", year: "Aug 2022 – May 2026", location: "Boston, MA" },
        { school: "Central Academy", degree: "Higher Secondary (XII), Mathematics & Computer Science (95.4%)", year: "2020 – 2022", location: "Chicago, IL" },
      ],
      experience: [
        {
          company: "Apex Systems Laboratory",
          role: "Software Engineering Intern",
          period: "May 2025 – Aug 2025",
          location: "Remote",
          desc: "• Designed and deployed a high-throughput telemetry ingestion pipeline handling 15,000 events/sec in Python and PostgreSQL.\n• Reduced query latency by 38% via indexed partitioning and materialized analytical views.",
        },
        {
          company: "Department of Computer Science",
          role: "Undergraduate Teaching & Research Assistant",
          period: "Jan 2024 – Apr 2025",
          location: "Boston, MA",
          desc: "• Mentored 120+ undergraduates in Algorithms and Data Structures labs and authored automated grading harnesses.\n• Co-developed reproducible benchmark evaluations for sparse matrix storage formats.",
        },
      ],
      projects: [
        {
          name: "Distributed Ledger & Escrow Settlement Engine",
          tech: "Python, TypeScript, FastAPI, PostgreSQL",
          period: "2025",
          location: "Capstone Project",
          desc: "• Architected an idempotent ledger engine with double-entry audit trails, role-based access control, and automated reconciliation tests.",
        },
        {
          name: "Neural Academic Citation & Query Assistant",
          tech: "Python, scikit-learn, FAISS, React",
          period: "2024",
          location: "Research Lab",
          desc: "• Built semantic search and TF-IDF ranking over 25,000 open-access CS papers achieving 91% top-5 retrieval recall.",
        },
      ],
      achievements: [
        { title: "Dean's Academic Merit List (Top 2% Cohort)", issuer: "Institute of Technology", year: "2024", desc: "" },
        { title: "Regional Finalist — Collegiate Programming Contest", issuer: "ICPC Regionals", year: "2024", desc: "" },
      ],
      certifications: [
        { name: "AWS Certified Cloud Practitioner", issuer: "Amazon Web Services", year: "2025" },
      ],
      publications: "• Mehta, A., Rao, K. \"Low-Latency Sparse Feature Indexing for Academic Document Retrieval,\" Undergraduate Systems Symposium, 2025.",
      relevantCoursework: "• Data Structures & Algorithms, Operating Systems, Database Management Systems, Distributed Systems, Machine Learning, Computer Networks",
      leadership: "• President, ACM Student Chapter — Organized weekly systems study groups and annual 300-participant collegiate hackathon (2024 – 2025).",
      sectionOrder: ["summary", "education", "experience", "projects", "skills", "achievements", "certifications", "publications", "relevantCoursework", "leadership"],
      hiddenSections: [],
    },
  },
};

export interface TemplateCatalogItem {
  id: ResumeTheme;
  label: string;
  category: "corporate" | "technical" | "modern" | "traditional";
  description: string;
  accent: string;
  bestFor: string;
}

export const primaryTemplates: TemplateCatalogItem[] = [
  {
    id: "classic",
    label: "Executive Classic",
    category: "traditional",
    description: "Clean single-column serif layout calibrated for enterprise ATS parsers.",
    accent: "#1e3a8a",
    bestFor: "All Corporate & General Roles",
  },
  {
    id: "modern",
    label: "Modern Corporate",
    category: "corporate",
    description: "Balanced two-column layout with crisp accent sidebar and high scannability.",
    accent: "#2563eb",
    bestFor: "Enterprise, Consulting & Ops",
  },
  {
    id: "software-engineer",
    label: "Software Engineer",
    category: "technical",
    description: "Structured tech stack sidebar paired with high-impact engineering bullets.",
    accent: "#4338ca",
    bestFor: "Full-Stack, Backend & DevOps",
  },
  {
    id: "data-scientist",
    label: "Data & AI / ML",
    category: "technical",
    description: "Left-accent ribbon highlighting modeling stacks, research, and metrics.",
    accent: "#0284c7",
    bestFor: "Data Science, ML & Analytics",
  },
  {
    id: "management-executive",
    label: "Executive Leadership",
    category: "corporate",
    description: "Career milestone timeline emphasizing P&L ownership and leadership scale.",
    accent: "#1e40af",
    bestFor: "Directors, VPs & Product Leads",
  },
  {
    id: "finance-accounting",
    label: "Wall Street Traditional",
    category: "traditional",
    description: "Formal precision layout built for banking, audit, legal, and finance.",
    accent: "#334155",
    bestFor: "Finance, Banking & Legal",
  },
  {
    id: "marketing-sales",
    label: "Growth & Marketing",
    category: "modern",
    description: "Crisp executive header with structured campaign cards and growth metrics.",
    accent: "#ea580c",
    bestFor: "Marketing, Sales & Partnerships",
  },
  {
    id: "creative-design",
    label: "Editorial Product",
    category: "modern",
    description: "Clean editorial grid showcasing product craft, UX portfolio, and case studies.",
    accent: "#7c3aed",
    bestFor: "Product Design, UX & Creative",
  },
  {
    id: "fresher",
    label: "Graduate / Entry-Level",
    category: "modern",
    description: "Education and projects-first structure tailored for new grads and interns.",
    accent: "#059669",
    bestFor: "Students, Interns & Junior Devs",
  },
  {
    id: "academic-research",
    label: "Academic & Research CV",
    category: "traditional",
    description: "Scholarly CV format organized for publications, grants, and fellowships.",
    accent: "#1e293b",
    bestFor: "PhD, Faculty & Lab Researchers",
  },
  {
    id: "classic-academic",
    label: "Classic Academic",
    category: "traditional",
    description: "Traditional single-column monochrome CV with crisp horizontal dividers and right-aligned dates & locations.",
    accent: "#111827",
    bestFor: "Students, Graduates, Faculty & Academic CVs",
  },
];

export const themeMeta: Record<ResumeTheme, { label: string; accent: string }> = {
  classic: { label: "Executive Classic", accent: "#1e3a8a" },
  modern: { label: "Modern Corporate", accent: "#2563eb" },
  "software-engineer": { label: "Software Engineer", accent: "#4338ca" },
  "data-scientist": { label: "Data & AI / ML", accent: "#0284c7" },
  "marketing-sales": { label: "Growth & Marketing", accent: "#ea580c" },
  "finance-accounting": { label: "Wall Street Traditional", accent: "#334155" },
  fresher: { label: "Graduate / Entry-Level", accent: "#059669" },
  "creative-design": { label: "Editorial Product", accent: "#7c3aed" },
  "management-executive": { label: "Executive Leadership", accent: "#1e40af" },
  "academic-research": { label: "Academic & Research CV", accent: "#1e293b" },
  "classic-academic": { label: "Classic Academic", accent: "#111827" },
  // Backwards-compatible aliases
  experienced: { label: "Executive Leadership", accent: "#1e40af" },
  compact: { label: "Wall Street Traditional", accent: "#334155" },
  technical: { label: "Editorial Product", accent: "#7c3aed" },
  "ml-engineer": { label: "Data & AI / ML", accent: "#0284c7" },
  devops: { label: "Software Engineer", accent: "#4338ca" },
};

export const colorPresets = [
  { name: "Executive Navy", accent: "#1e3a8a", text: "#0f172a", border: "#cbd5e1" },
  { name: "Modern Cobalt", accent: "#2563eb", text: "#1e293b", border: "#e2e8f0" },
  { name: "Emerald Tech", accent: "#059669", text: "#064e3b", border: "#a7f3d0" },
  { name: "Royal Purple", accent: "#7c3aed", text: "#3b0764", border: "#e9d5ff" },
  { name: "Crimson Bold", accent: "#dc2626", text: "#450a0a", border: "#fecaca" },
  { name: "Amber Warm", accent: "#d97706", text: "#451a03", border: "#fde68a" },
  { name: "Slate Minimal", accent: "#475569", text: "#0f172a", border: "#cbd5e1" },
  { name: "Cyber Teal", accent: "#0d9488", text: "#134e4a", border: "#99f6e4" },
];
