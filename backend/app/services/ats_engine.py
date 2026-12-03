from __future__ import annotations

from collections import Counter
from dataclasses import dataclass
from functools import lru_cache
import os
from pathlib import Path
import re
from typing import Any
from bs4 import BeautifulSoup
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.schemas.ats import (
    AtsCategoryScore,
    AtsEvaluateResponse,
    AtsRecommendation,
    AtsWeightsConfig,
)
from app.ml import train_ats_model

METHODOLOGY_NOTE = (
    "Independent Python ATS Compatibility computed via scikit-learn TF-IDF bigram cosine similarity, "
    "Latent Semantic Analysis (TruncatedSVD) embeddings, NER/NLP normalization, calibrated ML benchmark "
    "inference, and configurable rubric weights. Numerical scores are strictly calculated in Python "
    "(never by Gemini) and do not claim to replicate proprietary ATS systems."
)

DEFAULT_JD_WEIGHTS = AtsWeightsConfig(
    keyword_matching=20,
    jd_relevance=20,
    skills=15,
    experience=20,
    education=10,
    structure_readability=15,
)

DEFAULT_ROLE_WEIGHTS = AtsWeightsConfig(
    keyword_matching=15,
    jd_relevance=10,
    skills=20,
    experience=25,
    education=10,
    structure_readability=20,
)

_BUILTIN_STOPWORDS: frozenset[str] = frozenset(
    {
        "a", "about", "above", "after", "again", "against", "all", "also", "am", "an", "and",
        "any", "are", "as", "at", "be", "because", "been", "before", "being", "below", "between",
        "both", "but", "by", "can", "could", "did", "do", "does", "doing", "down", "during",
        "each", "few", "for", "from", "further", "had", "has", "have", "having", "he", "her",
        "here", "hers", "herself", "him", "himself", "his", "how", "i", "if", "in", "into",
        "is", "it", "its", "itself", "just", "me", "more", "most", "my", "myself", "no", "nor",
        "not", "now", "of", "off", "on", "once", "only", "or", "other", "our", "ours", "out",
        "over", "own", "same", "she", "should", "so", "some", "such", "than", "that", "the",
        "their", "theirs", "them", "themselves", "then", "there", "these", "they", "this",
        "those", "through", "to", "too", "under", "until", "up", "very", "was", "we", "were",
        "what", "when", "where", "which", "while", "who", "whom", "why", "will", "with", "you",
        "your", "yours", "yourself", "yourselves",
        # Generic recruiting / JD filler words excluded from keyword matching
        "ability", "across", "apply", "applicant", "applicants", "background", "benefits",
        "candidate", "candidates", "collaborate", "comfortable", "company", "competitive",
        "comprehensive", "culture", "day", "degree", "deliver", "demonstrated", "description",
        "diverse", "duty", "duties", "equal", "excellent", "expected", "experience",
        "experienced", "familiarity", "fast", "full", "hybrid", "ideal", "including",
        "individual", "industry", "job", "join", "knowledge", "level", "looking", "minimum",
        "must", "nice", "opportunity", "paced", "passion", "plus", "position", "preferred",
        "proficiency", "proven", "qualifications", "remote", "required", "requirements",
        "responsibilities", "responsibility", "role", "salary", "seeking", "skills", "solid",
        "strong", "summary", "team", "teams", "time", "understanding", "using", "work",
        "working", "world", "year", "years",
    }
)

# Synonym pairs: (regex_pattern, canonical_display_label)
_CANONICAL_SYNONYMS: list[tuple[str, str]] = [
    (r"\bpython\b", "Python"),
    (r"\bfastapi\b", "FastAPI"),
    (r"\bdjango\b", "Django"),
    (r"\bflask\b", "Flask"),
    (r"\btypescript\b", "TypeScript"),
    (r"\bjavascript\b", "JavaScript"),
    (r"\breact(?:\.js|js)?\b", "React"),
    (r"\bnext\.?js\b", "Next.js"),
    (r"\bnode(?:\.js|js)?\b", "Node.js"),
    (r"\bangular\b", "Angular"),
    (r"\bvue(?:\.js)?\b", "Vue.js"),
    (r"\bpostgresql\b|\bpostgres\b", "PostgreSQL"),
    (r"\bmysql\b", "MySQL"),
    (r"\bsql\b", "SQL"),
    (r"\bmongodb\b|\bmongo\b", "MongoDB"),
    (r"\bredis\b", "Redis"),
    (r"\bgraphql\b", "GraphQL"),
    (r"\brest(?:ful)?\s*apis?\b", "REST APIs"),
    (r"\bmicroservices\b", "Microservices"),
    (r"\bsystem design\b", "System Design"),
    (r"\bunit testing\b|\bpytest\b|\bjest\b|\bvitest\b", "Automated Testing"),
    (r"\bdocker\b", "Docker"),
    (r"\bkubernetes\b|\bk8s\b", "Kubernetes"),
    (r"\baws\b|amazon web services", "AWS"),
    (r"\bgcp\b|google cloud", "Google Cloud"),
    (r"\bazure\b", "Azure"),
    (r"\bterraform\b", "Terraform"),
    (r"\bci/?cd\b|continuous integration", "CI/CD"),
    (r"\bgit\b", "Git"),
    (r"\blinux\b", "Linux"),
    (r"\bjava\b", "Java"),
    (r"\bc\+\+", "C++"),
    (r"\bc#", "C#"),
    (r"\.net\b|dotnet", ".NET"),
    (r"\bgolang\b", "Go"),
    (r"\brust\b", "Rust"),
    (r"\bmachine learning\b|\bml\b", "Machine Learning"),
    (r"\bdeep learning\b", "Deep Learning"),
    (r"\btensorflow\b", "TensorFlow"),
    (r"\bpytorch\b", "PyTorch"),
    (r"\bscikit-learn\b|\bsklearn\b", "scikit-learn"),
    (r"\bnlp\b|natural language processing", "NLP"),
    (r"\bpandas\b", "Pandas"),
    (r"\bnumpy\b", "NumPy"),
    (r"\bspark\b|pyspark", "Apache Spark"),
    (r"\bairflow\b", "Apache Airflow"),
    (r"\btableau\b", "Tableau"),
    (r"\bpower\s*bi\b", "Power BI"),
    (r"\bdata visualization\b", "Data Visualization"),
    (r"\bstatistics\b|\bstatistical analysis\b", "Statistical Analysis"),
    (r"\ba/b testing\b", "A/B Testing"),
    (r"\bproduct strategy\b", "Product Strategy"),
    (r"\broadmap(?:ping)?\b", "Roadmapping"),
    (r"\bjira\b", "Jira"),
    (r"\bokrs?\b", "OKRs"),
    (r"\buser research\b", "User Research"),
    (r"\bstakeholder management\b", "Stakeholder Management"),
    (r"\bgo-to-market\b|\bgtm\b", "Go-to-Market"),
    (r"\bagile\b", "Agile"),
    (r"\bscrum\b", "Scrum"),
    (r"\bseo\b|search engine optimization", "SEO"),
    (r"\bsem\b|search engine marketing", "SEM"),
    (r"\bgoogle analytics\b|\bga4\b", "Google Analytics"),
    (r"\bcrm\b", "CRM"),
    (r"\bsalesforce\b", "Salesforce"),
    (r"\bhubspot\b", "HubSpot"),
    (r"\bcontent strategy\b", "Content Strategy"),
    (r"\blead generation\b", "Lead Generation"),
    (r"\bb2b\b", "B2B Sales"),
    (r"\bemail marketing\b", "Email Marketing"),
    (r"\bfinancial modeling\b", "Financial Modeling"),
    (r"\bfp&a\b", "FP&A"),
    (r"\bgaap\b", "GAAP"),
    (r"\bifrs\b", "IFRS"),
    (r"\bp&l\b|profit and loss", "P&L Management"),
    (r"\bbudgeting\b", "Budgeting"),
    (r"\bforecasting\b", "Forecasting"),
    (r"\bvariance analysis\b", "Variance Analysis"),
    (r"\baudit(?:ing)?\b", "Auditing"),
    (r"\bvaluation\b", "Valuation"),
    (r"\bsap\b", "SAP"),
    (r"\bquickbooks\b", "QuickBooks"),
    (r"\brisk management\b", "Risk Management"),
    (r"\bexcel\b", "Excel"),
    (r"\bfigma\b", "Figma"),
    (r"\bui/ux\b|\bux design\b|\bui design\b", "UI/UX Design"),
    (r"\bwirefram(?:ing|es)\b", "Wireframing"),
    (r"\bprototyp(?:ing|es)\b", "Prototyping"),
    (r"\bdesign systems?\b", "Design Systems"),
    (r"\badobe creative suite\b|\bphotoshop\b|\billustrator\b", "Adobe Creative Suite"),
    (r"\baccessibility\b|\bwcag\b", "Accessibility (WCAG)"),
    (r"\bpatient care\b", "Patient Care"),
    (r"\behr\b|electronic health records", "EHR Systems"),
    (r"\bhipaa\b", "HIPAA Compliance"),
    (r"\btriage\b", "Triage"),
    (r"\bclinical\b", "Clinical Practice"),
    (r"\bresearch methodology\b", "Research Methodology"),
    (r"\bpeer review(?:ed)?\b", "Peer Review"),
    (r"\bpublications?\b", "Publications"),
    (r"\bgrant writing\b", "Grant Writing"),
    (r"\blatex\b", "LaTeX"),
    (r"\bsix sigma\b|\blean\b", "Lean Six Sigma"),
    (r"\bsupply chain\b", "Supply Chain"),
    (r"\bproject management\b", "Project Management"),
    (r"\bcompliance\b", "Compliance"),
    (r"\bdata analysis\b", "Data Analysis"),
]

_ACTION_VERBS: frozenset[str] = frozenset(
    {
        "accelerated", "achieved", "administered", "analyzed", "architected", "audited",
        "automated", "built", "championed", "collaborated", "consolidated", "constructed",
        "coordinated", "created", "decreased", "delivered", "deployed", "designed",
        "developed", "directed", "diagnosed", "drove", "eliminated", "engineered",
        "enhanced", "established", "evaluated", "executed", "expanded", "facilitated",
        "forecasted", "formulated", "generated", "grew", "implemented", "improved",
        "increased", "initiated", "integrated", "launched", "led", "managed", "mentored",
        "migrated", "modeled", "modernized", "negotiated", "optimized", "orchestrated",
        "overhauled", "partnered", "pioneered", "planned", "presented", "prioritized",
        "published", "reconciled", "redesigned", "reduced", "refactored", "remediated",
        "resolved", "revamped", "scaled", "shipped", "simplified", "spearheaded",
        "standardized", "steered", "streamlined", "strengthened", "supervised",
        "transformed", "validated",
    }
)


@dataclass(frozen=True)
class _RoleBenchmark:
    name: str
    triggers: tuple[str, ...]
    keywords: tuple[str, ...]
    corpus: str


_ROLE_BENCHMARKS: tuple[_RoleBenchmark, ...] = (
    _RoleBenchmark(
        name="Data Science & ML",
        triggers=("data scientist", "machine learning", "ml engineer", "ai engineer", "analytics", "data analyst"),
        keywords=(
            "Python", "SQL", "Machine Learning", "scikit-learn", "Pandas", "NumPy",
            "Data Visualization", "Statistical Analysis", "A/B Testing", "Deep Learning", "NLP",
        ),
        corpus=(
            "data science machine learning predictive modeling python sql pandas numpy scikit-learn "
            "pytorch tensorflow statistical analysis a/b testing nlp feature engineering tableau power bi"
        ),
    ),
    _RoleBenchmark(
        name="DevOps & Cloud",
        triggers=("devops", "sre", "site reliability", "cloud engineer", "platform engineer", "infrastructure"),
        keywords=(
            "AWS", "Docker", "Kubernetes", "Terraform", "CI/CD", "Linux", "Python",
            "Automated Testing", "Git", "Microservices",
        ),
        corpus=(
            "devops cloud infrastructure aws azure google cloud docker kubernetes terraform ci/cd "
            "automation monitoring linux reliability python microservices security deployment pipelines"
        ),
    ),
    _RoleBenchmark(
        name="Frontend & UI Engineering",
        triggers=("frontend", "front-end", "ui engineer", "react developer", "web developer"),
        keywords=(
            "React", "TypeScript", "JavaScript", "Next.js", "REST APIs",
            "Automated Testing", "Accessibility (WCAG)", "Git", "CI/CD",
        ),
        corpus=(
            "frontend web engineering react typescript javascript next.js responsive ui design systems "
            "accessibility wcag performance optimization rest apis automated testing vitest jest"
        ),
    ),
    _RoleBenchmark(
        name="Software & Backend Engineering",
        triggers=("software", "backend", "full stack", "fullstack", "developer", "engineer", "programmer"),
        keywords=(
            "Python", "TypeScript", "JavaScript", "React", "FastAPI", "SQL",
            "PostgreSQL", "Docker", "AWS", "REST APIs", "Microservices", "Git",
        ),
        corpus=(
            "software backend fullstack engineering distributed systems api design python fastapi react "
            "typescript postgresql sql docker kubernetes aws microservices system design automated testing git"
        ),
    ),
    _RoleBenchmark(
        name="Product & Project Management",
        triggers=("product manager", "product owner", "project manager", "program manager", "scrum master"),
        keywords=(
            "Product Strategy", "Roadmapping", "Agile", "Scrum", "Stakeholder Management",
            "User Research", "A/B Testing", "OKRs", "Jira", "Data Analysis", "SQL",
        ),
        corpus=(
            "product management strategy roadmap prioritization agile scrum stakeholder alignment "
            "user research experimentation a/b testing okrs kpis go-to-market launch analytics"
        ),
    ),
    _RoleBenchmark(
        name="Marketing & Sales",
        triggers=("marketing", "growth", "seo", "sales", "account executive", "business development", "brand"),
        keywords=(
            "SEO", "SEM", "Google Analytics", "CRM", "Salesforce", "HubSpot",
            "Content Strategy", "Lead Generation", "Email Marketing", "B2B Sales",
        ),
        corpus=(
            "digital marketing growth strategy seo sem google analytics campaign attribution crm salesforce "
            "hubspot content strategy lead generation conversion optimization pipeline revenue b2b sales"
        ),
    ),
    _RoleBenchmark(
        name="Finance & Accounting",
        triggers=("finance", "accountant", "financial", "fp&a", "auditor", "controller", "investment"),
        keywords=(
            "Financial Modeling", "FP&A", "GAAP", "IFRS", "Excel", "Budgeting",
            "Forecasting", "Variance Analysis", "Auditing", "Valuation", "Risk Management",
        ),
        corpus=(
            "finance corporate accounting fp&a financial modeling gaap ifrs budgeting forecasting "
            "variance analysis p&l management valuation auditing risk management compliance excel sap"
        ),
    ),
    _RoleBenchmark(
        name="UI/UX & Creative Design",
        triggers=("designer", "ux", "ui/ux", "graphic", "creative", "visual"),
        keywords=(
            "Figma", "UI/UX Design", "Wireframing", "Prototyping", "Design Systems",
            "User Research", "Accessibility (WCAG)", "Adobe Creative Suite",
        ),
        corpus=(
            "ui ux product design figma wireframing prototyping design systems user research "
            "usability testing typography branding accessibility wcag responsive interfaces"
        ),
    ),
    _RoleBenchmark(
        name="Healthcare & Clinical",
        triggers=("nurse", "clinical", "healthcare", "medical", "pharmacist", "physician", "therapist"),
        keywords=("Patient Care", "EHR Systems", "HIPAA Compliance", "Clinical Practice", "Triage", "Compliance"),
        corpus=(
            "clinical healthcare patient care safety triage treatment coordination ehr electronic health "
            "records hipaa compliance interdisciplinary medical protocols quality improvement"
        ),
    ),
    _RoleBenchmark(
        name="Academic & Research",
        triggers=("research", "scientist", "professor", "lecturer", "postdoc", "phd", "fellow"),
        keywords=(
            "Research Methodology", "Peer Review", "Publications", "Grant Writing",
            "Statistical Analysis", "Data Analysis", "Python", "LaTeX",
        ),
        corpus=(
            "academic scientific research methodology experimental design peer reviewed publications "
            "grant proposals statistical data analysis literature review teaching laboratory mentorship"
        ),
    ),
)

_GENERAL_BENCHMARK = _RoleBenchmark(
    name="General Professional",
    triggers=(),
    keywords=("Project Management", "Data Analysis", "Stakeholder Management", "Excel", "Agile"),
    corpus=(
        "professional operations project delivery stakeholder collaboration problem solving data analysis "
        "process optimization cross-functional communication measurable outcomes leadership execution"
    ),
)

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_METRICS_RE = re.compile(
    r"(?:"
    r"\b\d+(?:\.\d+)?%"
    r"|\$\s?\d[\d,]*(?:\.\d+)?[kKmMbB]?"
    r"|\b\d+(?:\.\d+)?x\b"
    r"|\b\d[\d,]*(?:\.\d+)?\s*(?:\+|k|K|M|B|ms|s|hrs?|hours?|days?|users?|clients?|customers?|requests?|engineers?|team members?|projects?|reports?)\b"
    r")",
    re.IGNORECASE,
)
_WORD_RE = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9+#.\-/]*")


@lru_cache(maxsize=1)
def _load_nltk_tools() -> tuple[frozenset[str], Any | None]:
    """Configure offline-safe NLTK stopwords & lemmatizer if local corpora are available."""
    backend_dir = Path(__file__).resolve().parents[2]
    venv_nltk = backend_dir / ".venv" / "nltk_data"
    env_nltk = os.getenv("NLTK_DATA")

    try:
        import nltk  # type: ignore

        for candidate in (env_nltk, str(venv_nltk)):
            if candidate and Path(candidate).exists() and candidate not in nltk.data.path:
                nltk.data.path.insert(0, candidate)

        stop_set = set(_BUILTIN_STOPWORDS)
        try:
            from nltk.corpus import stopwords  # type: ignore

            stop_set.update(w.lower() for w in stopwords.words("english"))
        except LookupError:
            pass

        lemmatizer = None
        try:
            from nltk.stem import WordNetLemmatizer  # type: ignore

            lem = WordNetLemmatizer()
            lem.lemmatize("running", pos="v")
            lemmatizer = lem
        except LookupError:
            lemmatizer = None

        return frozenset(stop_set), lemmatizer
    except Exception:
        return _BUILTIN_STOPWORDS, None


def clean_html_text(raw_text: str | None) -> str:
    """Strip HTML tags/scripts cleanly using BeautifulSoup4 and normalize whitespace."""
    text = (raw_text or "").strip()
    if not text:
        return ""
    if "<" in text and ">" in text:
        soup = BeautifulSoup(text, "html.parser")
        for tag in soup(["script", "style", "noscript", "svg", "template"]):
            tag.decompose()
        text = soup.get_text(separator=" ")
    return re.sub(r"\s+", " ", text).strip()


def _tokenize(text: str) -> list[str]:
    cleaned = clean_html_text(text).lower()
    return _WORD_RE.findall(cleaned)


def _normalize_token(token: str, lemmatizer: Any | None) -> str:
    clean = token.strip(".,;:!?()[]{}\"'").lower()
    if lemmatizer is not None and len(clean) > 3 and clean.isalpha():
        try:
            return str(lemmatizer.lemmatize(clean))
        except Exception:
            pass
    return clean


def _select_role_benchmark(target_role: str) -> _RoleBenchmark:
    lower = target_role.lower()
    for profile in _ROLE_BENCHMARKS:
        if any(trigger in lower for trigger in profile.triggers):
            return profile
    return _GENERAL_BENCHMARK


def _extract_canonical_skills(text: str) -> list[str]:
    """Return deduplicated canonical skills found in text."""
    cleaned = clean_html_text(text)
    found: list[str] = []
    seen_lower: set[str] = set()
    for pattern, canonical in _CANONICAL_SYNONYMS:
        if re.search(pattern, cleaned, re.IGNORECASE):
            key = canonical.lower()
            if key not in seen_lower:
                seen_lower.add(key)
                found.append(canonical)
    return found


def _extract_target_keywords(jd_text: str, target_role: str, stopwords: frozenset[str]) -> tuple[list[str], str]:
    """
    Return (deduplicated target keywords, mode) from JD or target role benchmark.
    Uses scikit-learn TF-IDF to capture domain keyphrases even outside our skill taxonomy.
    """
    cleaned_jd = clean_html_text(jd_text)
    if len(cleaned_jd) >= 30:
        canonical = _extract_canonical_skills(cleaned_jd)
        seen = {c.lower() for c in canonical}

        # Supplement with top TF-IDF domain n-grams from arbitrary JDs (e.g. non-tech roles)
        chunks = [c.strip() for c in re.split(r"[.\n;•]+", cleaned_jd) if len(c.strip()) > 10]
        if not chunks:
            chunks = [cleaned_jd]

        tfidf_terms: list[str] = []
        try:
            vec = TfidfVectorizer(
                ngram_range=(1, 2),
                stop_words=list(stopwords),
                token_pattern=r"(?u)\b[a-zA-Z][a-zA-Z0-9+#.\-/]{2,}\b",
                min_df=1,
            )
            mat = vec.fit_transform(chunks)
            scores = mat.max(axis=0).toarray()[0]
            feature_names = vec.get_feature_names_out()
            ranked_indices = scores.argsort()[::-1]
            for idx in ranked_indices:
                term = str(feature_names[idx]).strip()
                term_lower = term.lower()
                if term_lower in seen or term_lower in stopwords:
                    continue
                if any(part in stopwords for part in term_lower.split()):
                    continue
                if len(term) < 3 or term.isdigit():
                    continue
                seen.add(term_lower)
                tfidf_terms.append(term.title() if term.islower() and len(term) > 3 else term)
                if len(canonical) + len(tfidf_terms) >= 18:
                    break
        except ValueError:
            pass

        combined = (canonical + tfidf_terms)[:18]
        if combined:
            return combined, "jd_matched"

    benchmark = _select_role_benchmark(target_role)
    return list(benchmark.keywords), "role_baseline"


def _resume_to_sections(data: dict[str, Any]) -> dict[str, Any]:
    """Normalize arbitrary resume JSON dictionary cleanly."""
    exp_items = [e for e in (data.get("experience") or []) if isinstance(e, dict)]
    edu_items = [e for e in (data.get("education") or []) if isinstance(e, dict)]
    proj_items = [p for p in (data.get("projects") or []) if isinstance(p, dict)]
    cert_items = [c for c in (data.get("certifications") or []) if isinstance(c, dict)]
    ach_items = [a for a in (data.get("achievements") or []) if isinstance(a, dict)]

    skills_raw = clean_html_text(str(data.get("skills") or ""))
    # Deduplicate structured skills preserving order
    deduped_skills: list[str] = []
    seen_skills: set[str] = set()
    for part in re.split(r"[,;\n|/]+", skills_raw):
        clean_part = part.strip()
        if not clean_part:
            continue
        norm_key = clean_part.lower()
        canonical_hit = _extract_canonical_skills(clean_part)
        if canonical_hit:
            norm_key = canonical_hit[0].lower()
            clean_part = canonical_hit[0]
        if norm_key not in seen_skills:
            seen_skills.add(norm_key)
            deduped_skills.append(clean_part)

    summary_text = clean_html_text(str(data.get("summary") or ""))
    headline_text = clean_html_text(str(data.get("headline") or data.get("targetJobTitle") or ""))

    exp_text_parts = []
    for item in exp_items:
        exp_text_parts.append(
            " ".join(
                clean_html_text(str(item.get(f) or ""))
                for f in ("role", "company", "period", "desc")
            ).strip()
        )
    proj_text_parts = []
    for item in proj_items:
        proj_text_parts.append(
            " ".join(
                clean_html_text(str(item.get(f) or ""))
                for f in ("name", "tech", "desc")
            ).strip()
        )
    edu_text_parts = []
    for item in edu_items:
        edu_text_parts.append(
            " ".join(
                clean_html_text(str(item.get(f) or ""))
                for f in ("degree", "school", "year")
            ).strip()
        )
    cert_text_parts = []
    for item in cert_items:
        cert_text_parts.append(
            " ".join(
                clean_html_text(str(item.get(f) or ""))
                for f in ("name", "issuer", "year")
            ).strip()
        )
    ach_text_parts = []
    for item in ach_items:
        ach_text_parts.append(
            " ".join(
                clean_html_text(str(item.get(f) or ""))
                for f in ("title", "issuer", "year", "desc")
            ).strip()
        )

    custom_parts = []
    for item in (data.get("customSections") or []):
        if isinstance(item, dict):
            custom_parts.append(
                f"{clean_html_text(str(item.get('title') or ''))} {clean_html_text(str(item.get('content') or ''))}".strip()
            )

    full_text = " ".join(
        p
        for p in [
            headline_text,
            summary_text,
            " ".join(deduped_skills),
            " ".join(exp_text_parts),
            " ".join(proj_text_parts),
            " ".join(edu_text_parts),
            " ".join(cert_text_parts),
            " ".join(ach_text_parts),
            " ".join(custom_parts),
        ]
        if p
    ).strip()

    return {
        "name": clean_html_text(str(data.get("name") or "")),
        "headline": headline_text,
        "email": clean_html_text(str(data.get("email") or "")),
        "phone": clean_html_text(str(data.get("phone") or "")),
        "location": clean_html_text(str(data.get("location") or "")),
        "links": [
            clean_html_text(str(data.get(k) or ""))
            for k in ("linkedin", "github", "portfolio", "website")
            if clean_html_text(str(data.get(k) or ""))
        ],
        "summary": summary_text,
        "skills": deduped_skills,
        "skills_raw": skills_raw,
        "experience": exp_items,
        "projects": proj_items,
        "education": edu_items,
        "certifications": cert_items,
        "achievements": ach_items,
        "exp_text": " ".join(exp_text_parts).strip(),
        "proj_text": " ".join(proj_text_parts).strip(),
        "ach_text": " ".join(ach_text_parts).strip(),
        "full_text": full_text,
    }


def _extract_jd_structure(cleaned_jd: str, target_role: str, stopwords: frozenset[str]) -> dict[str, Any]:
    """Extract required vs preferred skills, experience requirements, education criteria, and responsibilities."""
    if len(cleaned_jd) < 30:
        benchmark = _select_role_benchmark(target_role)
        return {
            "required_skills": list(benchmark.keywords),
            "preferred_skills": [],
            "experience_requirements": [],
            "education_requirements": [],
            "responsibilities": [],
        }

    split_pref = re.split(
        r"(?:preferred\s+qualifications|preferred\s+skills|nice\s+to\s+have|bonus\s+points|preferred|plus)\s*:?",
        cleaned_jd,
        maxsplit=1,
        flags=re.IGNORECASE,
    )
    if len(split_pref) == 2:
        req_text, pref_text = split_pref
        required_skills = _extract_canonical_skills(req_text)
        req_lower = {s.lower() for s in required_skills}
        preferred_skills = [s for s in _extract_canonical_skills(pref_text) if s.lower() not in req_lower]
    else:
        all_skills = _extract_canonical_skills(cleaned_jd)
        required_skills = all_skills[:12]
        preferred_skills = all_skills[12:18]

    exp_reqs = sorted(
        set(
            re.findall(
                r"\b\d{1,2}\s*(?:\+|-\s*\d{1,2})?\s*years?\s+(?:of\s+)?(?:experience|relevant)?",
                cleaned_jd,
                re.IGNORECASE,
            )
        )
    )[:5]
    edu_reqs = sorted(
        set(
            re.findall(
                r"\b(?:bachelor'?s?|master'?s?|ph\.?d\.?|b\.s\.|m\.s\.|b\.tech|m\.tech|mba)\b(?:\s+in\s+[a-zA-Z\s&]{2,35})?",
                cleaned_jd,
                re.IGNORECASE,
            )
        )
    )[:4]
    resp_chunks = [
        c.strip()
        for c in re.split(r"[.\n;•]+", cleaned_jd)
        if 25 <= len(c.strip()) <= 200 and not c.strip().lower().startswith(("equal opportunity", "benefits", "salary"))
    ]
    return {
        "required_skills": required_skills,
        "preferred_skills": preferred_skills,
        "experience_requirements": [x.strip() for x in exp_reqs if x.strip()],
        "education_requirements": [x.strip() for x in edu_reqs if x.strip()],
        "responsibilities": resp_chunks[:6],
    }


def _extract_named_entities(sections: dict[str, Any]) -> dict[str, list[str]]:
    """Extract structured entities (organizations, institutions, credentials, technologies) via NLP/NER rules."""
    orgs: list[str] = []
    seen_org: set[str] = set()
    for exp in sections.get("experience") or []:
        co = clean_html_text(str(exp.get("company") or ""))
        if co and co.lower() not in seen_org:
            seen_org.add(co.lower())
            orgs.append(co)
    for cert in sections.get("certifications") or []:
        iss = clean_html_text(str(cert.get("issuer") or ""))
        if iss and iss.lower() not in seen_org:
            seen_org.add(iss.lower())
            orgs.append(iss)

    institutions: list[str] = []
    seen_inst: set[str] = set()
    for edu in sections.get("education") or []:
        sch = clean_html_text(str(edu.get("school") or ""))
        if sch and sch.lower() not in seen_inst:
            seen_inst.add(sch.lower())
            institutions.append(sch)

    credentials: list[str] = []
    seen_cred: set[str] = set()
    for edu in sections.get("education") or []:
        deg = clean_html_text(str(edu.get("degree") or ""))
        if deg and deg.lower() not in seen_cred:
            seen_cred.add(deg.lower())
            credentials.append(deg)
    for cert in sections.get("certifications") or []:
        cname = clean_html_text(str(cert.get("name") or ""))
        if cname and cname.lower() not in seen_cred:
            seen_cred.add(cname.lower())
            credentials.append(cname)

    # Supplement entities with NLTK POS proper-noun chunks when tagger is available
    try:
        import nltk  # type: ignore

        text_sample = sections.get("full_text", "")[:2500]
        if text_sample:
            tokens = nltk.word_tokenize(text_sample)[:200]
            tagged = nltk.pos_tag(tokens)
            buf: list[str] = []
            for word, pos in tagged:
                if pos in {"NNP", "NNPS"} and len(word) > 1 and word.isalnum():
                    buf.append(word)
                else:
                    if len(buf) >= 2:
                        phrase = " ".join(buf)
                        if (
                            phrase.lower() not in seen_org
                            and phrase.lower() not in seen_inst
                            and any(k in phrase.lower() for k in ("university", "institute", "college", "school"))
                        ):
                            seen_inst.add(phrase.lower())
                            institutions.append(phrase)
                    buf = []
    except Exception:
        pass

    technologies = _extract_canonical_skills(sections.get("full_text", ""))
    return {
        "organizations": orgs[:10],
        "institutions": institutions[:8],
        "credentials": credentials[:10],
        "technologies": technologies[:24],
    }


def _detect_stuffing_and_cap_tokens(
    full_text: str,
    stopwords: frozenset[str],
    lemmatizer: Any | None,
) -> tuple[str, list[str], int]:
    """
    Detect excessive duplicate keyword repetition and return:
    (capped_resume_text_for_tfidf, stuffed_keywords_list, raw_word_count).
    """
    tokens = _tokenize(full_text)
    raw_word_count = len(tokens)
    if not tokens:
        return "", [], 0

    freq: Counter[str] = Counter()
    capped_tokens: list[str] = []
    token_cap_counts: Counter[str] = Counter()

    for tok in tokens:
        norm = _normalize_token(tok, lemmatizer)
        if norm not in stopwords and len(norm) >= 2 and not norm.isdigit():
            freq[norm] += 1
        # Allow any single term at most twice in TF-IDF input to defeat keyword stuffing
        if token_cap_counts[norm] < 2 or norm in stopwords:
            capped_tokens.append(tok)
            token_cap_counts[norm] += 1

    threshold_count = max(6, int(raw_word_count * 0.05))
    stuffed = [
        term
        for term, count in freq.most_common()
        if count >= threshold_count and (count / max(1, raw_word_count)) >= 0.045
    ][:8]

    return " ".join(capped_tokens), stuffed, raw_word_count


def _compute_tfidf_similarity(
    capped_resume_text: str,
    target_text: str,
    stopwords: frozenset[str],
) -> float:
    """Compute scikit-learn TF-IDF bigram cosine similarity between resume and target text."""
    if not capped_resume_text.strip() or not target_text.strip():
        return 0.0
    try:
        vectorizer = TfidfVectorizer(
            ngram_range=(1, 2),
            sublinear_tf=True,
            stop_words=list(stopwords),
            token_pattern=r"(?u)\b[a-zA-Z0-9][a-zA-Z0-9+#.\-/]{1,}\b",
            min_df=1,
        )
        tfidf_matrix = vectorizer.fit_transform([capped_resume_text, target_text])
        sim = float(cosine_similarity(tfidf_matrix[0:1], tfidf_matrix[1:2])[0][0])
        return max(0.0, min(1.0, round(sim, 4)))
    except ValueError:
        return 0.0


def _match_keyword(keyword: str, resume_lower: str, resume_canonical_set: set[str]) -> bool:
    kw_lower = keyword.lower().strip()
    if not kw_lower:
        return False
    if kw_lower in resume_canonical_set:
        return True
    # Boundary-safe match for plain terms/phrases
    escaped = re.escape(kw_lower)
    return bool(re.search(rf"(?<!\w){escaped}(?!\w)", resume_lower))


_GENERIC_SECTION_TITLES = {
    "experience",
    "work experience",
    "professional experience",
    "projects",
    "personal projects",
    "education",
    "skills",
    "summary",
    "profile",
}


def _non_placeholder_role(raw_role: str | None) -> str:
    """Ignore generic parser section-heading fallbacks when resolving a target job role."""
    cleaned = clean_html_text(raw_role)
    if cleaned.lower() in _GENERIC_SECTION_TITLES:
        return ""
    return cleaned


def evaluate_resume_ats(
    resume_data: dict[str, Any],
    target_role: str | None = None,
    job_description: str | None = None,
    weights_override: AtsWeightsConfig | None = None,
) -> AtsEvaluateResponse:
    """Compute a transparent, configurable, anti-stuffing ATS readiness evaluation."""
    stopwords, lemmatizer = _load_nltk_tools()
    sections = _resume_to_sections(resume_data or {})

    resolved_role = (
        _non_placeholder_role(target_role)
        or _non_placeholder_role(str((resume_data or {}).get("targetJobTitle") or ""))
        or _non_placeholder_role(str((resume_data or {}).get("headline") or ""))
        or _non_placeholder_role(str(sections["experience"][0].get("role") or "") if sections["experience"] else "")
        or "General Professional"
    )

    cleaned_jd = clean_html_text(job_description or str((resume_data or {}).get("targetJobDescription") or ""))
    target_keywords, mode = _extract_target_keywords(cleaned_jd, resolved_role, stopwords)

    default_weights = DEFAULT_JD_WEIGHTS if mode == "jd_matched" else DEFAULT_ROLE_WEIGHTS
    weights = (weights_override or default_weights).normalized_dict()

    full_text = sections["full_text"]
    capped_text, stuffed_keywords, word_count = _detect_stuffing_and_cap_tokens(full_text, stopwords, lemmatizer)

    resume_canonical_skills = _extract_canonical_skills(full_text)
    resume_canonical_set = {s.lower() for s in resume_canonical_skills} | {s.lower() for s in sections["skills"]}
    resume_lower = full_text.lower()

    matched_keywords: list[str] = []
    missing_keywords: list[str] = []
    for kw in target_keywords:
        if _match_keyword(kw, resume_lower, resume_canonical_set):
            matched_keywords.append(kw)
        else:
            missing_keywords.append(kw)

    target_corpus = cleaned_jd if mode == "jd_matched" else _select_role_benchmark(resolved_role).corpus
    cosine_sim = _compute_tfidf_similarity(capped_text, target_corpus, stopwords)

    jd_struct = _extract_jd_structure(cleaned_jd, resolved_role, stopwords)
    entities = _extract_named_entities(sections)

    req_skills_list = jd_struct.get("required_skills") or []
    pref_skills_list = jd_struct.get("preferred_skills") or []
    required_matched = [s for s in req_skills_list if _match_keyword(s, resume_lower, resume_canonical_set)]
    required_missing = [s for s in req_skills_list if not _match_keyword(s, resume_lower, resume_canonical_set)]
    preferred_matched = [s for s in pref_skills_list if _match_keyword(s, resume_lower, resume_canonical_set)]
    preferred_missing = [s for s in pref_skills_list if not _match_keyword(s, resume_lower, resume_canonical_set)]

    ml_raw = train_ats_model.predict_ats_ml(full_text, target_corpus)
    semantic_sim = float(ml_raw.get("lsa_semantic_similarity") or 0.0)
    ml_metrics = ml_raw.get("model_metrics") or {}
    ml_assessment: dict[str, Any] = {
        "mode": mode,
        "predicted_score": ml_raw.get("predicted_score") if mode == "jd_matched" else None,
        "predicted_tier": ml_raw.get("predicted_tier") if mode == "jd_matched" else None,
        "tier_probabilities": ml_raw.get("tier_probabilities") if mode == "jd_matched" else {},
        "cv_accuracy_mean": ml_metrics.get("cv_accuracy_mean"),
        "holdout_accuracy": ml_metrics.get("holdout_accuracy"),
        "holdout_f1_macro": ml_metrics.get("holdout_f1_macro"),
        "holdout_mae": ml_metrics.get("holdout_mae"),
        "dataset_name": ml_metrics.get("dataset_name"),
        "dataset_disclosure": ml_metrics.get("dataset_disclosure"),
    }

    recommendations: list[AtsRecommendation] = []
    warnings: list[str] = []

    if stuffed_keywords:
        warnings.append(
            f"Excessive term repetition detected ({', '.join(stuffed_keywords[:5])}). "
            "Duplicate keywords are ignored during scoring and reduce readability."
        )

    # 1. Keyword Matching (never recommend fabricating unpossessed skills)
    kw_ratio = (len(matched_keywords) / max(1, len(target_keywords))) if target_keywords else 0.0
    kw_score = round(weights["keyword_matching"] * min(1.0, kw_ratio))
    kw_tips: list[str] = []
    if missing_keywords:
        kw_tips.append(
            f"Unmatched {('JD' if mode == 'jd_matched' else 'role')} terms (gap check only — add only skills you genuinely possess): "
            f"{', '.join(missing_keywords[:6])}."
        )
        if mode == "jd_matched" and kw_ratio < 0.65:
            recommendations.append(
                AtsRecommendation(
                    category="keyword_matching",
                    priority="high",
                    title="Review job keyword alignment gaps",
                    detail=(
                        f"Your resume covers {len(matched_keywords)} of {len(target_keywords)} target terms. "
                        f"Missing from draft: {', '.join(missing_keywords[:6])}. Only surface any of these terms "
                        "where you actually have hands-on project or work experience."
                    ),
                )
            )

    # 2. JD / Role TF-IDF & Semantic Relevance
    calibrated_cosine = min(1.0, cosine_sim / 0.45)
    relevance_ratio = 0.50 * calibrated_cosine + 0.25 * min(1.0, semantic_sim / 0.65) + 0.25 * kw_ratio
    rel_score = round(weights["jd_relevance"] * min(1.0, relevance_ratio))
    rel_tips: list[str] = []
    if mode == "role_baseline":
        rel_tips.append("Paste a target Job Description to unlock JD-specific semantic matching and required skill coverage.")
    elif calibrated_cosine < 0.65:
        rel_tips.append("Reflect authentic responsibilities from the job posting in your summary and most relevant bullets.")
        recommendations.append(
            AtsRecommendation(
                category="jd_relevance",
                priority="high" if calibrated_cosine < 0.4 else "medium",
                title="Strengthen terminology alignment with Job Description",
                detail=(
                    f"TF-IDF cosine similarity is {cosine_sim:.2f} (LSA semantic similarity {semantic_sim:.2f}). "
                    "Express your real accomplishments using clear domain terminology matching the posting."
                ),
            )
        )

    # 3. Skills Depth & Coverage
    unique_skills_count = len(sections["skills"])
    skills_depth = min(1.0, unique_skills_count / 10.0)
    target_skill_hits = [kw for kw in target_keywords if kw.lower() in resume_canonical_set]
    skills_alignment = (len(target_skill_hits) / max(1, min(10, len(target_keywords)))) if target_keywords else skills_depth
    skills_ratio = 0.55 * skills_depth + 0.45 * min(1.0, skills_alignment)
    skills_score = round(weights["skills"] * min(1.0, skills_ratio))
    skills_tips: list[str] = []
    if unique_skills_count < 6:
        skills_tips.append("List your existing technical and domain skills cleanly (aim for 8–12 verified skills you hold).")
        recommendations.append(
            AtsRecommendation(
                category="skills",
                priority="high",
                title="Organize your verified Skills section",
                detail=f"Only {unique_skills_count} skill(s) listed. Document all core languages, frameworks, and tools you already use.",
            )
        )

    # 4. Experience & Project Impact / Relevance
    exp_list = [e for e in sections["experience"] if clean_html_text(str(e.get("role") or "")) or clean_html_text(str(e.get("desc") or ""))]
    proj_list = [p for p in sections["projects"] if clean_html_text(str(p.get("name") or "")) or clean_html_text(str(p.get("desc") or ""))]

    impact_corpus = f"{sections['exp_text']} {sections['proj_text']} {sections['ach_text']}".strip()
    impact_tokens = {_normalize_token(t, lemmatizer) for t in _tokenize(impact_corpus)}
    matched_action_verbs = sorted(v for v in _ACTION_VERBS if v in impact_tokens)
    metrics_matches = _METRICS_RE.findall(impact_corpus)

    complete_exp = sum(
        1
        for e in exp_list
        if clean_html_text(str(e.get("company") or ""))
        and clean_html_text(str(e.get("role") or ""))
        and clean_html_text(str(e.get("desc") or ""))
    )
    if exp_list:
        history_presence = min(1.0, complete_exp / 2.0) if complete_exp > 0 else 0.4
    elif proj_list:
        history_presence = min(0.65, len(proj_list) * 0.3)
    else:
        history_presence = 0.0

    # Project & Experience Relevance to target keywords
    proj_rel_sim = _compute_tfidf_similarity(sections["proj_text"], target_corpus, stopwords) if sections["proj_text"] else 0.0
    exp_rel_sim = _compute_tfidf_similarity(sections["exp_text"], target_corpus, stopwords) if sections["exp_text"] else 0.0
    verbs_ratio = min(1.0, len(matched_action_verbs) / 5.0)
    metrics_ratio = min(1.0, len(metrics_matches) / 3.0)
    exp_ratio = 0.38 * history_presence + 0.27 * verbs_ratio + 0.25 * metrics_ratio + 0.10 * min(1.0, max(exp_rel_sim, proj_rel_sim) / 0.35)
    exp_score = round(weights["experience"] * min(1.0, exp_ratio))
    exp_tips: list[str] = []

    if not exp_list:
        exp_tips.append("Include internships, freelance engagements, open-source contributions, or relevant projects.")
        recommendations.append(
            AtsRecommendation(
                category="experience",
                priority="high" if not proj_list else "medium",
                title="Document work experience, internships, or projects",
                detail="ATS parsers weigh dated roles, internships, and concrete projects heavily.",
            )
        )
    if len(metrics_matches) < 2 and (exp_list or proj_list):
        exp_tips.append("Quantify real outcomes using scale, latency/time improvements, test coverage, or user counts.")
        recommendations.append(
            AtsRecommendation(
                category="experience",
                priority="high",
                title="Quantify existing accomplishments",
                detail=(
                    f"Detected {len(metrics_matches)} metric(s). Where accurate to your work, highlight real numbers "
                    "(latency, throughput, users, accuracy, or time saved)."
                ),
            )
        )
    if len(matched_action_verbs) < 3 and (exp_list or proj_list):
        exp_tips.append("Open bullet points with strong action verbs such as Architected, Automated, Led, or Engineered.")

    # 5. Education & Credentials
    edu_list = [e for e in sections["education"] if clean_html_text(str(e.get("school") or "")) or clean_html_text(str(e.get("degree") or ""))]
    complete_edu = sum(
        1
        for e in edu_list
        if clean_html_text(str(e.get("school") or "")) and clean_html_text(str(e.get("degree") or ""))
    )
    cert_count = len([c for c in sections["certifications"] if clean_html_text(str(c.get("name") or ""))])
    edu_ratio = 0.0
    if complete_edu >= 1:
        edu_ratio += 0.85
    elif edu_list:
        edu_ratio += 0.45
    if cert_count >= 1 or any(clean_html_text(str(e.get("year") or "")) for e in edu_list):
        edu_ratio += 0.15
    edu_score = round(weights["education"] * min(1.0, edu_ratio))
    edu_tips: list[str] = []
    if complete_edu == 0:
        edu_tips.append("Include institution name, degree/credential, and graduation year.")
        recommendations.append(
            AtsRecommendation(
                category="education",
                priority="medium",
                title="Complete your Education details",
                detail="Provide your actual institution name and degree title (or certifications).",
            )
        )

    # 6. Resume Structure & ATS Parsing Compatibility
    has_name = bool(sections["name"])
    has_valid_email = bool(_EMAIL_RE.match(sections["email"]))
    has_phone = len(re.sub(r"\D", "", sections["phone"])) >= 7
    has_location = bool(sections["location"])
    contact_sub = (
        (0.30 if has_name else 0.0)
        + (0.30 if has_valid_email else 0.0)
        + (0.20 if has_phone else 0.0)
        + (0.20 if has_location else 0.0)
    )

    summary_words = len(_tokenize(sections["summary"]))
    if 25 <= summary_words <= 115:
        summary_sub = 1.0
    elif 12 <= summary_words <= 150:
        summary_sub = 0.6
    elif summary_words > 0:
        summary_sub = 0.3
    else:
        summary_sub = 0.0

    links_sub = 1.0 if sections["links"] else 0.0
    if 180 <= word_count <= 950:
        length_sub = 1.0
    elif 90 <= word_count <= 1300:
        length_sub = 0.65
    elif word_count > 0:
        length_sub = 0.3
    else:
        length_sub = 0.0

    stuffing_penalty = min(0.35, 0.15 * len(stuffed_keywords)) if stuffed_keywords else 0.0
    struct_ratio = max(0.0, 0.35 * contact_sub + 0.25 * summary_sub + 0.15 * links_sub + 0.25 * length_sub - stuffing_penalty)
    struct_score = round(weights["structure_readability"] * min(1.0, struct_ratio))
    struct_tips: list[str] = []

    formatting_issues: list[str] = []
    if not has_name:
        formatting_issues.append("Candidate name is missing from resume header.")
    if not has_valid_email:
        formatting_issues.append("Valid contact email address is missing or malformed.")
    if not has_phone:
        formatting_issues.append("Reachable phone number missing from contact header.")
    if not sections["skills"]:
        formatting_issues.append("Skills section is empty.")
    if not exp_list and not proj_list:
        formatting_issues.append("Neither Work Experience nor Projects section contains entries.")
    if summary_words == 0:
        formatting_issues.append("Professional summary is missing.")
    if word_count > 1250:
        formatting_issues.append(f"Word count ({word_count}) is dense; consider trimming to 1–2 concise pages.")
    elif word_count < 90:
        formatting_issues.append(f"Word count ({word_count}) is very sparse for standard ATS extraction.")
    if stuffed_keywords:
        formatting_issues.append(f"Keyword repetition warning on: {', '.join(stuffed_keywords[:4])}.")

    if contact_sub < 1.0:
        struct_tips.append("Complete Name, valid Email, Phone, and Location in your contact header.")
        recommendations.append(
            AtsRecommendation(
                category="structure_readability",
                priority="high",
                title="Complete contact header fields",
                detail="Missing or invalid contact information can prevent recruiters from reaching you.",
            )
        )
    if summary_sub < 1.0:
        struct_tips.append(f"Keep your summary concise (25–110 words; currently {summary_words} words).")
    if not sections["links"]:
        struct_tips.append("Include a GitHub, LinkedIn, or portfolio link if available.")

    # Compute Separated Sub-Scores (Independent Python Computation)
    # A. General Resume Quality (strictly independent of any JD!)
    general_quality_score = max(
        0,
        min(
            100,
            round(
                100
                * (
                    0.22 * struct_ratio
                    + 0.20 * skills_depth
                    + 0.30 * (0.45 * history_presence + 0.30 * verbs_ratio + 0.25 * metrics_ratio)
                    + 0.13 * min(1.0, edu_ratio)
                    + 0.15 * summary_sub
                )
            ),
        ),
    )

    # B. ATS Parsing Compatibility (clean machine readability + contact + sections + no stuffing)
    parsing_compat_ratio = max(
        0.0,
        0.35 * contact_sub
        + 0.25 * (1.0 if sections["skills"] and (exp_list or proj_list) else 0.45)
        + 0.20 * length_sub
        + 0.20 * (1.0 if not stuffed_keywords else max(0.0, 1.0 - 0.3 * len(stuffed_keywords))),
    )
    parsing_compatibility_score = max(0, min(100, round(parsing_compat_ratio * 100)))

    # C. Job-Specific Match Score (ONLY present when a real JD is supplied!)
    job_match_score: int | None = None
    if mode == "jd_matched":
        req_cov = (
            len(required_matched) / max(1, len(req_skills_list))
            if req_skills_list
            else kw_ratio
        )
        jm_ratio = (
            0.38 * req_cov
            + 0.22 * kw_ratio
            + 0.22 * calibrated_cosine
            + 0.10 * min(1.0, semantic_sim / 0.65)
            + 0.08 * min(1.0, max(exp_rel_sim, proj_rel_sim) / 0.35)
        )
        job_match_score = max(0, min(100, round(jm_ratio * 100)))

    categories = [
        AtsCategoryScore(
            key="keyword_matching",
            label="Keyword Matching",
            score=min(weights["keyword_matching"], kw_score),
            max_score=weights["keyword_matching"],
            percentage=round((min(weights["keyword_matching"], kw_score) / weights["keyword_matching"]) * 100, 1),
            explanation=(
                f"Matched {len(matched_keywords)} of {len(target_keywords)} unique target keywords "
                f"({'JD-extracted' if mode == 'jd_matched' else f'{resolved_role} baseline'})."
            ),
            tips=kw_tips,
        ),
        AtsCategoryScore(
            key="jd_relevance",
            label="JD Semantic Relevance" if mode == "jd_matched" else "Role Alignment (TF-IDF + LSA)",
            score=min(weights["jd_relevance"], rel_score),
            max_score=weights["jd_relevance"],
            percentage=round((min(weights["jd_relevance"], rel_score) / weights["jd_relevance"]) * 100, 1),
            explanation=(
                f"TF-IDF cosine: {cosine_sim:.2f} • LSA semantic embedding: {semantic_sim:.2f} "
                "(duplicate keyword stuffing capped)."
            ),
            tips=rel_tips,
        ),
        AtsCategoryScore(
            key="skills",
            label="Skills Coverage",
            score=min(weights["skills"], skills_score),
            max_score=weights["skills"],
            percentage=round((min(weights["skills"], skills_score) / weights["skills"]) * 100, 1),
            explanation=(
                f"Identified {unique_skills_count} unique structured skill(s) and "
                f"{len(resume_canonical_skills)} recognized domain competencies."
            ),
            tips=skills_tips,
        ),
        AtsCategoryScore(
            key="experience",
            label="Experience, Projects & Impact",
            score=min(weights["experience"], exp_score),
            max_score=weights["experience"],
            percentage=round((min(weights["experience"], exp_score) / weights["experience"]) * 100, 1),
            explanation=(
                f"{len(exp_list)} role(s), {len(proj_list)} project(s), {len(matched_action_verbs)} action verbs, "
                f"{len(metrics_matches)} quantified metric(s)."
            ),
            tips=exp_tips,
        ),
        AtsCategoryScore(
            key="education",
            label="Education & Credentials",
            score=min(weights["education"], edu_score),
            max_score=weights["education"],
            percentage=round((min(weights["education"], edu_score) / weights["education"]) * 100, 1),
            explanation=(
                f"{complete_edu} complete education record(s) and {cert_count} certification(s) detected."
            ),
            tips=edu_tips,
        ),
        AtsCategoryScore(
            key="structure_readability",
            label="Structure & ATS Readability",
            score=min(weights["structure_readability"], struct_score),
            max_score=weights["structure_readability"],
            percentage=round((min(weights["structure_readability"], struct_score) / weights["structure_readability"]) * 100, 1),
            explanation=(
                f"{word_count} total words; summary {summary_words} words; "
                f"{'all core contact fields valid' if contact_sub == 1.0 else 'incomplete contact fields'}."
            ),
            tips=struct_tips,
        ),
    ]

    overall_score = max(0, min(100, sum(c.score for c in categories)))
    if overall_score >= 85:
        band = "Excellent"
    elif overall_score >= 70:
        band = "Strong"
    elif overall_score >= 50:
        band = "Moderate"
    else:
        band = "Needs Work"

    # Sort recommendations by priority rank
    priority_rank = {"high": 0, "medium": 1, "low": 2}
    recommendations.sort(key=lambda r: priority_rank.get(r.priority, 3))

    return AtsEvaluateResponse(
        overall_score=overall_score,
        general_quality_score=general_quality_score,
        parsing_compatibility_score=parsing_compatibility_score,
        job_match_score=job_match_score,
        readiness_band=band,
        mode=mode,
        target_role_used=resolved_role,
        tfidf_cosine_similarity=cosine_sim,
        semantic_embedding_similarity=semantic_sim,
        categories=categories,
        matched_keywords=matched_keywords,
        missing_keywords=missing_keywords,
        required_skills_matched=required_matched,
        required_skills_missing=required_missing,
        preferred_skills_matched=preferred_matched,
        preferred_skills_missing=preferred_missing,
        stuffed_keywords=stuffed_keywords,
        formatting_issues=formatting_issues,
        extracted_entities=entities,
        jd_analysis=jd_struct,
        ml_assessment=ml_assessment,
        warnings=warnings,
        recommendations=recommendations[:8],
        stats={
            "word_count": word_count,
            "summary_words": summary_words,
            "unique_skills_count": unique_skills_count,
            "action_verb_count": len(matched_action_verbs),
            "quantified_metrics_count": len(metrics_matches),
            "experience_count": len(exp_list),
            "education_count": len(edu_list),
            "projects_count": len(proj_list),
            "achievements_count": len(sections["achievements"]),
            "project_relevance_cosine": round(proj_rel_sim, 3),
            "experience_relevance_cosine": round(exp_rel_sim, 3),
        },
        weights_used=weights,
        methodology_note=METHODOLOGY_NOTE,
    )
