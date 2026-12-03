from __future__ import annotations

import csv
from datetime import datetime, timezone
import json
import math
from pathlib import Path
import re
from typing import Any

import joblib
import numpy as np
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics import (
    accuracy_score,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    r2_score,
)
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.model_selection import StratifiedKFold, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

ML_DIR = Path(__file__).resolve().parent
DATASET_PATH = ML_DIR / "ats_benchmark_dataset.csv"
METRICS_PATH = ML_DIR / "metrics.json"
MODEL_PATH = ML_DIR / "ats_model.joblib"

_STOPWORDS = frozenset(
    {
        "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "in",
        "into", "is", "it", "of", "on", "or", "that", "the", "to", "with",
        "will", "we", "you", "your", "our", "looking", "seeking", "hiring",
        "role", "experience", "experienced", "skills", "required",
    }
)

_ACTION_VERBS = frozenset(
    {
        "achieved", "architected", "automated", "built", "created", "cut",
        "delivered", "deployed", "designed", "developed", "directed", "drove",
        "engineered", "established", "implemented", "improved", "increased",
        "launched", "led", "managed", "mentored", "migrated", "optimized",
        "owned", "published", "reduced", "resolved", "scaled", "shipped",
        "streamlined", "trained", "validated",
    }
)

_SKILL_PATTERNS: tuple[tuple[str, str], ...] = (
    (r"\bpython\b", "python"),
    (r"\bfastapi\b", "fastapi"),
    (r"\bdjango\b", "django"),
    (r"\bflask\b", "flask"),
    (r"\btypescript\b", "typescript"),
    (r"\bjavascript\b", "javascript"),
    (r"\breact(?:\s+native)?\b", "react"),
    (r"\bnext\.?js\b", "nextjs"),
    (r"\bnode\.?js\b", "nodejs"),
    (r"\bpostgresql\b|\bpostgres\b", "postgresql"),
    (r"\bsql\b|\bmysql\b", "sql"),
    (r"\bmongodb\b", "mongodb"),
    (r"\bredis\b", "redis"),
    (r"\bdocker\b", "docker"),
    (r"\bkubernetes\b|\bk8s\b", "kubernetes"),
    (r"\baws\b", "aws"),
    (r"\bazure\b", "azure"),
    (r"\bgcp\b|\bgoogle cloud\b", "gcp"),
    (r"\bterraform\b", "terraform"),
    (r"\bci/?cd\b", "cicd"),
    (r"\bgit\b", "git"),
    (r"\blinux\b", "linux"),
    (r"\brest\s*apis?\b|\bgraphql\b", "api"),
    (r"\bmicroservices\b", "microservices"),
    (r"\bscikit-learn\b|\bsklearn\b", "sklearn"),
    (r"\bpytorch\b|\btensorflow\b", "deeplearning"),
    (r"\bnlp\b|\btf-idf\b", "nlp"),
    (r"\bpandas\b|\bnumpy\b", "datapy"),
    (r"\bspark\b|\bairflow\b", "dataeng"),
    (r"\btableau\b|\bpower\s*bi\b", "bi"),
    (r"\ba/b testing\b|\bstatistical analysis\b", "statistics"),
    (r"\bagile\b|\bscrum\b|\bjira\b|\bokrs?\b", "agile"),
    (r"\bproduct strategy\b|\broadmapping\b|\buser research\b", "product"),
    (r"\bfinancial modeling\b|\bfp&a\b|\bgaap\b|\bifrs\b|\bauditing\b|\bexcel\b", "finance"),
    (r"\bseo\b|\bsem\b|\bgoogle analytics\b|\bhubspot\b|\bsalesforce\b|\bcrm\b", "marketing"),
    (r"\bfigma\b|\bui/ux\b|\bwireframing\b|\bdesign systems\b|\bwcag\b", "design"),
    (r"\bowasp\b|\bpenetration testing\b|\bcybersecurity\b", "security"),
    (r"\bresearch methodology\b|\bpublications\b|\bgrant writing\b|\blatex\b", "research"),
)

_METRICS_RE = re.compile(
    r"(?:\b\d+(?:\.\d+)?%|\$\s?\d[\d,.]*[kKmMbB]?|\b\d[\d,]*\s*(?:\+|k|M|users|requests|clients|teams|entities)\b)",
    re.IGNORECASE,
)
_TOKEN_RE = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9+#.\-/]*")

FEATURE_NAMES = [
    "tfidf_cosine",
    "lsa_semantic_cosine",
    "jd_skill_coverage",
    "lexical_overlap_ratio",
    "action_verb_ratio",
    "metrics_ratio",
    "length_adequacy",
    "repetition_penalty",
]


def _extract_skills_set(text: str) -> set[str]:
    found: set[str] = set()
    for pattern, label in _SKILL_PATTERNS:
        if re.search(pattern, text, re.IGNORECASE):
            found.add(label)
    return found


def _tokenize_content(text: str) -> list[str]:
    return [
        t.lower()
        for t in _TOKEN_RE.findall(text or "")
        if len(t) >= 2 and t.lower() not in _STOPWORDS
    ]


def _fit_semantic_space(texts: list[str]) -> tuple[TfidfVectorizer, TruncatedSVD]:
    vec = TfidfVectorizer(
        ngram_range=(1, 2),
        sublinear_tf=True,
        stop_words=list(_STOPWORDS),
        min_df=1,
        max_features=1200,
    )
    mat = vec.fit_transform(texts)
    n_comp = max(2, min(18, mat.shape[1] - 1, mat.shape[0] - 1))
    svd = TruncatedSVD(n_components=n_comp, random_state=42)
    svd.fit(mat)
    return vec, svd


def compute_pair_features(
    resume_text: str,
    jd_text: str,
    lsa_vec: TfidfVectorizer,
    lsa_svd: TruncatedSVD,
) -> tuple[list[float], float]:
    """Extract leakage-free numerical feature vector for one (resume, jd) pair."""
    r_tokens = _tokenize_content(resume_text)
    j_tokens = _tokenize_content(jd_text)

    # Anti-stuffing cap for similarity calculations
    seen_cap: dict[str, int] = {}
    r_capped: list[str] = []
    for tok in r_tokens:
        seen_cap[tok] = seen_cap.get(tok, 0) + 1
        if seen_cap[tok] <= 2:
            r_capped.append(tok)
    r_clean = " ".join(r_capped) or resume_text
    j_clean = " ".join(j_tokens) or jd_text

    # 1. Pairwise TF-IDF cosine
    tfidf_cos = 0.0
    if r_clean.strip() and j_clean.strip():
        try:
            pair_vec = TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True, min_df=1)
            pair_mat = pair_vec.fit_transform([r_clean, j_clean])
            tfidf_cos = float(cosine_similarity(pair_mat[0:1], pair_mat[1:2])[0][0])
        except ValueError:
            tfidf_cos = 0.0

    # 2. Latent Semantic Analysis (LSA) embedding similarity
    lsa_cos = 0.0
    try:
        emb = lsa_svd.transform(lsa_vec.transform([r_clean, j_clean]))
        norm0 = float(np.linalg.norm(emb[0]))
        norm1 = float(np.linalg.norm(emb[1]))
        if norm0 > 1e-8 and norm1 > 1e-8:
            lsa_cos = float(np.dot(emb[0], emb[1]) / (norm0 * norm1))
            lsa_cos = max(0.0, min(1.0, lsa_cos))
    except Exception:
        lsa_cos = tfidf_cos

    # 3. JD skill coverage
    r_skills = _extract_skills_set(resume_text)
    j_skills = _extract_skills_set(jd_text)
    skill_cov = len(r_skills & j_skills) / max(1, len(j_skills)) if j_skills else (1.0 if r_skills else 0.0)

    # 4. Unique lexical overlap
    r_set = set(r_tokens)
    j_set = set(j_tokens)
    lex_overlap = len(r_set & j_set) / max(1, len(j_set)) if j_set else 0.0

    # 5. Action verb density
    verb_hits = sum(1 for v in _ACTION_VERBS if v in r_set)
    action_ratio = min(1.0, verb_hits / 4.0)

    # 6. Quantified metrics ratio
    metrics_hits = len(_METRICS_RE.findall(resume_text or ""))
    metrics_ratio = min(1.0, metrics_hits / 3.0)

    # 7. Length adequacy
    len_adeq = min(1.0, len(r_tokens) / 40.0) if len(r_tokens) <= 450 else 0.85

    # 8. Repetition / stuffing penalty
    total_toks = max(1, len(r_tokens))
    top_freq = max((seen_cap[t] for t in seen_cap), default=0)
    rep_ratio = (top_freq / total_toks) if total_toks >= 8 else 0.0
    stuffing_penalty = max(0.0, min(1.0, (rep_ratio - 0.10) * 5.0))

    features = [
        round(tfidf_cos, 4),
        round(lsa_cos, 4),
        round(skill_cov, 4),
        round(lex_overlap, 4),
        round(action_ratio, 4),
        round(metrics_ratio, 4),
        round(len_adeq, 4),
        round(stuffing_penalty, 4),
    ]
    return features, round(lsa_cos, 4)


def _load_dataset(csv_path: Path = DATASET_PATH) -> list[dict[str, Any]]:
    with open(csv_path, newline="", encoding="utf-8") as handle:
        rows = list(csv.DictReader(handle))
    return rows


def train_and_evaluate(
    dataset_path: Path = DATASET_PATH,
    model_path: Path = MODEL_PATH,
    metrics_path: Path = METRICS_PATH,
) -> dict[str, Any]:
    """
    Train scikit-learn Ridge & LogisticRegression ATS models over LSA + NLP features,
    run 5-fold Stratified CV + 20% holdout validation with strict fold isolation,
    and persist model weights + verified metrics.
    """
    rows = _load_dataset(dataset_path)
    resumes = [r["resume_text"] for r in rows]
    jds = [r["jd_text"] for r in rows]
    y_tier = np.array([r["alignment_tier"] for r in rows])
    y_score = np.array([float(r["reference_score"]) for r in rows], dtype=float)

    indices = np.arange(len(rows))
    train_idx, test_idx = train_test_split(
        indices,
        test_size=0.20,
        stratify=y_tier,
        random_state=42,
    )

    def _build_matrix(sub_idx: np.ndarray, lsa_v: TfidfVectorizer, lsa_s: TruncatedSVD) -> np.ndarray:
        return np.array(
            [compute_pair_features(resumes[i], jds[i], lsa_v, lsa_s)[0] for i in sub_idx],
            dtype=float,
        )

    # 1. Stratified 5-Fold Cross-Validation on training indices ONLY
    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    cv_accs: list[float] = []
    cv_f1s: list[float] = []
    cv_maes: list[float] = []
    cv_rmses: list[float] = []

    for fold_tr_rel, fold_val_rel in skf.split(train_idx, y_tier[train_idx]):
        tr_i = train_idx[fold_tr_rel]
        val_i = train_idx[fold_val_rel]

        fold_corpus = [resumes[i] for i in tr_i] + [jds[i] for i in tr_i]
        lsa_v, lsa_s = _fit_semantic_space(fold_corpus)

        X_tr = _build_matrix(tr_i, lsa_v, lsa_s)
        X_val = _build_matrix(val_i, lsa_v, lsa_s)

        clf = Pipeline([("scaler", StandardScaler()), ("clf", LogisticRegression(max_iter=1000, random_state=42))])
        clf.fit(X_tr, y_tier[tr_i])
        pred_tier = clf.predict(X_val)

        reg = Pipeline([("scaler", StandardScaler()), ("reg", Ridge(alpha=2.0, random_state=42))])
        reg.fit(X_tr, y_score[tr_i])
        pred_score = np.clip(reg.predict(X_val), 0.0, 100.0)

        cv_accs.append(float(accuracy_score(y_tier[val_i], pred_tier)))
        cv_f1s.append(float(f1_score(y_tier[val_i], pred_tier, average="macro")))
        cv_maes.append(float(mean_absolute_error(y_score[val_i], pred_score)))
        cv_rmses.append(float(math.sqrt(mean_squared_error(y_score[val_i], pred_score))))

    # 2. Holdout Split Evaluation (fit on full 80% train_idx, evaluate on 20% untouched test_idx)
    train_corpus = [resumes[i] for i in train_idx] + [jds[i] for i in train_idx]
    holdout_lsa_v, holdout_lsa_s = _fit_semantic_space(train_corpus)
    X_train_h = _build_matrix(train_idx, holdout_lsa_v, holdout_lsa_s)
    X_test_h = _build_matrix(test_idx, holdout_lsa_v, holdout_lsa_s)

    clf_h = Pipeline([("scaler", StandardScaler()), ("clf", LogisticRegression(max_iter=1000, random_state=42))])
    clf_h.fit(X_train_h, y_tier[train_idx])
    y_test_tier_pred = clf_h.predict(X_test_h)

    reg_h = Pipeline([("scaler", StandardScaler()), ("reg", Ridge(alpha=2.0, random_state=42))])
    reg_h.fit(X_train_h, y_score[train_idx])
    y_test_score_pred = np.clip(reg_h.predict(X_test_h), 0.0, 100.0)

    metrics: dict[str, Any] = {
        "dataset_name": "ResumeAI Curated Multi-Domain ATS Benchmark Dataset",
        "dataset_disclosure": (
            "Evaluated on an inspectable 60-pair multi-domain resume/JD benchmark dataset "
            "(12 domains x aligned/partial/mismatch/stuffed cases), not proprietary employer hiring outcomes."
        ),
        "dataset_rows": len(rows),
        "train_rows": int(len(train_idx)),
        "holdout_rows": int(len(test_idx)),
        "feature_names": FEATURE_NAMES,
        "classifier_algorithm": "StandardScaler + LogisticRegression (multiclass)",
        "regressor_algorithm": "StandardScaler + Ridge Regression",
        "semantic_embedding": "TF-IDF + TruncatedSVD (Latent Semantic Analysis)",
        "cv_folds": 5,
        "cv_accuracy_mean": round(float(np.mean(cv_accs)), 4),
        "cv_accuracy_std": round(float(np.std(cv_accs)), 4),
        "cv_f1_macro_mean": round(float(np.mean(cv_f1s)), 4),
        "cv_mae_mean": round(float(np.mean(cv_maes)), 3),
        "cv_rmse_mean": round(float(np.mean(cv_rmses)), 3),
        "holdout_accuracy": round(float(accuracy_score(y_tier[test_idx], y_test_tier_pred)), 4),
        "holdout_f1_macro": round(float(f1_score(y_tier[test_idx], y_test_tier_pred, average="macro")), 4),
        "holdout_mae": round(float(mean_absolute_error(y_score[test_idx], y_test_score_pred)), 3),
        "holdout_rmse": round(float(math.sqrt(mean_squared_error(y_score[test_idx], y_test_score_pred))), 3),
        "holdout_r2": round(float(r2_score(y_score[test_idx], y_test_score_pred)), 4),
        "trained_at": datetime.now(timezone.utc).isoformat(),
    }

    # 3. Fit final production bundle on full benchmark dataset after recording holdout metrics
    full_corpus = resumes + jds
    full_lsa_v, full_lsa_s = _fit_semantic_space(full_corpus)
    X_full = _build_matrix(indices, full_lsa_v, full_lsa_s)

    final_clf = Pipeline([("scaler", StandardScaler()), ("clf", LogisticRegression(max_iter=1000, random_state=42))])
    final_clf.fit(X_full, y_tier)

    final_reg = Pipeline([("scaler", StandardScaler()), ("reg", Ridge(alpha=2.0, random_state=42))])
    final_reg.fit(X_full, y_score)

    bundle = {
        "lsa_vectorizer": full_lsa_v,
        "lsa_svd": full_lsa_s,
        "classifier": final_clf,
        "regressor": final_reg,
        "feature_names": FEATURE_NAMES,
        "metrics": metrics,
    }
    joblib.dump(bundle, model_path)
    metrics_path.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    return metrics


_CACHED_BUNDLE: dict[str, Any] | None = None


def load_ml_bundle() -> dict[str, Any]:
    global _CACHED_BUNDLE
    if _CACHED_BUNDLE is None:
        if not MODEL_PATH.exists():
            train_and_evaluate()
        _CACHED_BUNDLE = joblib.load(MODEL_PATH)
    return _CACHED_BUNDLE


def predict_ats_ml(resume_text: str, jd_text: str) -> dict[str, Any]:
    """Compute ML predicted score, alignment tier, probabilities, and semantic LSA similarity."""
    bundle = load_ml_bundle()
    feats, lsa_cos = compute_pair_features(
        resume_text,
        jd_text,
        bundle["lsa_vectorizer"],
        bundle["lsa_svd"],
    )
    X = np.array([feats], dtype=float)
    clf: Pipeline = bundle["classifier"]
    reg: Pipeline = bundle["regressor"]

    tier = str(clf.predict(X)[0])
    probs_raw = clf.predict_proba(X)[0]
    classes = [str(c) for c in clf.named_steps["clf"].classes_]
    probs = {cls_name: round(float(p), 3) for cls_name, p in zip(classes, probs_raw)}
    pred_score = round(float(np.clip(reg.predict(X)[0], 0.0, 100.0)), 1)

    return {
        "predicted_score": pred_score,
        "predicted_tier": tier,
        "tier_probabilities": probs,
        "lsa_semantic_similarity": lsa_cos,
        "features": dict(zip(bundle["feature_names"], feats)),
        "model_metrics": bundle["metrics"],
    }


if __name__ == "__main__":
    summary = train_and_evaluate()
    print(json.dumps(summary, indent=2))
