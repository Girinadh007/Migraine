"""
Step 1: Prepare & Train the Migraine Classifier
------------------------------------------------
Dataset: 400-patient Migraine Symptom Dataset (F1000Research, DOI: 10.12688/f1000research.23181.2)
- Drops constant / zero-variance columns (e.g., Ataxia)
- Performs 80/20 stratified train/test split (no data leakage)
- Applies SMOTE strictly inside the training fold (and inside each CV fold)
- Benchmarks Random Forest, XGBoost, SVM (RBF), and DNN (MLPClassifier)
- Reports Macro F1, Weighted F1, Macro Precision, Macro Recall, Accuracy, Confusion Matrix
- Exports best model via joblib + JSON metrics + research-paper figures
"""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path

import joblib
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns
from imblearn.over_sampling import SMOTE
from imblearn.pipeline import Pipeline as ImbPipeline
from sklearn.ensemble import RandomForestClassifier, VotingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.neural_network import MLPClassifier
from sklearn.preprocessing import LabelEncoder, StandardScaler
from sklearn.svm import SVC
from xgboost import XGBClassifier

ROOT = Path(__file__).resolve().parent
DATA_PATH = ROOT / "data" / "migraine_symptom_classification.csv"
ARTIFACTS_DIR = ROOT / "artifacts"
RANDOM_STATE = 42


def plot_class_distribution(y_raw: pd.Series, out_path: Path) -> None:
    counts = y_raw.value_counts().sort_values(ascending=True)
    pcts = counts / len(y_raw) * 100

    fig, ax = plt.subplots(figsize=(9, 5), dpi=150)
    colors = ["#ef4444" if p < 7 else "#6366f1" if p < 20 else "#0f172a" for p in pcts]
    bars = ax.barh(counts.index, counts.values, color=colors, edgecolor="none", height=0.62)

    for bar, count, pct in zip(bars, counts.values, pcts.values):
        ax.text(
            bar.get_width() + 4,
            bar.get_y() + bar.get_height() / 2,
            f"{count} ({pct:.1f}%)",
            va="center",
            fontsize=9,
            color="#1e293b",
            fontweight="bold",
        )

    ax.set_xlim(0, counts.max() * 1.24)
    ax.set_xlabel("Number of Patients (n = 400)")
    ax.set_title("Migraine Subtype Distribution (Imbalanced Dataset)", fontweight="bold", pad=12)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.grid(axis="x", linestyle="--", alpha=0.35)
    plt.tight_layout()
    plt.savefig(out_path)
    plt.close(fig)


def plot_model_comparison(results: list[dict], out_path: Path) -> None:
    labels = [r["model"] for r in results]
    macro_f1 = [r["test"]["macro_f1"] for r in results]
    macro_prec = [r["test"]["macro_precision"] for r in results]
    macro_rec = [r["test"]["macro_recall"] for r in results]
    accuracy = [r["test"]["accuracy"] for r in results]

    x = np.arange(len(labels))
    width = 0.2

    fig, ax = plt.subplots(figsize=(12, 5.5), dpi=150)
    ax.bar(x - 1.5 * width, macro_f1, width, label="Macro F1", color="#4f46e5")
    ax.bar(x - 0.5 * width, macro_prec, width, label="Macro Precision", color="#0ea5e9")
    ax.bar(x + 0.5 * width, macro_rec, width, label="Macro Recall", color="#14b8a6")
    ax.bar(x + 1.5 * width, accuracy, width, label="Accuracy", color="#94a3b8")

    ax.set_ylim(0, 1.08)
    ax.set_ylabel("Score")
    ax.set_title("Model Benchmark: Macro F1 vs Precision vs Recall vs Accuracy", fontweight="bold", pad=12)
    ax.set_xticks(x)
    ax.set_xticklabels(labels, rotation=18, ha="right", fontsize=9)
    ax.legend(ncol=4, frameon=False, loc="upper center", bbox_to_anchor=(0.5, 1.01))
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.grid(axis="y", linestyle="--", alpha=0.35)

    for i, v in enumerate(macro_f1):
        ax.text(x[i] - 1.5 * width, v + 0.015, f"{v:.2f}", ha="center", fontsize=7.5, fontweight="bold", color="#312e81")

    plt.tight_layout()
    plt.savefig(out_path)
    plt.close(fig)


def short_label(name: str) -> str:
    mapping = {
        "Typical aura with migraine": "Typical w/ Mig",
        "Typical aura without migraine": "Typical w/o Mig",
        "Migraine without aura": "Without Aura",
        "Familial hemiplegic migraine": "Fam. Hemiplegic",
        "Sporadic hemiplegic migraine": "Spo. Hemiplegic",
        "Basilar-type aura": "Basilar Aura",
        "Other": "Other",
    }
    return mapping.get(name, name)


def plot_confusion_matrix(cm: np.ndarray, classes: list[str], title: str, out_path: Path) -> None:
    short = [short_label(c) for c in classes]
    fig, ax = plt.subplots(figsize=(8.2, 6.8), dpi=150)
    sns.heatmap(
        cm,
        annot=True,
        fmt="d",
        cmap="Indigo" if "Indigo" in plt.colormaps() else "Blues",
        xticklabels=short,
        yticklabels=short,
        cbar=True,
        linewidths=0.5,
        linecolor="#e2e8f0",
        ax=ax,
    )
    ax.set_xlabel("Predicted Subtype", fontweight="bold", labelpad=8)
    ax.set_ylabel("True Subtype", fontweight="bold", labelpad=8)
    ax.set_title(title, fontweight="bold", pad=12)
    plt.xticks(rotation=30, ha="right", fontsize=8.5)
    plt.yticks(rotation=0, fontsize=8.5)
    plt.tight_layout()
    plt.savefig(out_path)
    plt.close(fig)


def main() -> None:
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    if not DATA_PATH.exists():
        raise FileNotFoundError(f"Dataset not found at {DATA_PATH}")

    df = pd.read_csv(DATA_PATH)
    target_col = "Type"
    feature_cols_raw = [c for c in df.columns if c != target_col]

    # 1. Identify & drop constant / zero-variance columns
    dropped_cols = [c for c in feature_cols_raw if df[c].nunique(dropna=False) <= 1]
    feature_cols = [c for c in feature_cols_raw if c not in dropped_cols]

    X = df[feature_cols].copy()
    y_raw = df[target_col].copy()

    print(f"Loaded {len(df)} rows, {df.shape[1]} columns.")
    print(f"Dropped constant columns: {dropped_cols}")
    print(f"Using {len(feature_cols)} features.")

    # Save class distribution chart
    plot_class_distribution(y_raw, ARTIFACTS_DIR / "class_distribution.png")

    class_dist = {
        str(k): {"count": int(v), "percentage": round(float(v / len(df) * 100), 2)}
        for k, v in y_raw.value_counts().items()
    }

    label_encoder = LabelEncoder()
    y = label_encoder.fit_transform(y_raw)
    class_names = list(label_encoder.classes_)

    # 2. Stratified 80/20 split (no leakage!)
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, random_state=RANDOM_STATE, stratify=y
    )

    min_train_count = int(pd.Series(y_train).value_counts().min())
    smote_k = max(1, min(5, min_train_count - 1))
    print(f"Train shape: {X_train.shape}, Test shape: {X_test.shape}, SMOTE k_neighbors={smote_k}")

    # 3. Define model suite: baseline (imbalanced) + SMOTE/balanced variants
    candidates: list[tuple[str, bool, object]] = [
        (
            "Random Forest (Baseline)",
            False,
            ImbPipeline([
                ("clf", RandomForestClassifier(
                    n_estimators=300,
                    max_depth=None,
                    min_samples_split=2,
                    random_state=RANDOM_STATE,
                    n_jobs=-1,
                )),
            ]),
        ),
        (
            "Random Forest (Balanced + SMOTE)",
            True,
            ImbPipeline([
                ("smote", SMOTE(random_state=RANDOM_STATE, k_neighbors=smote_k)),
                ("clf", RandomForestClassifier(
                    n_estimators=400,
                    max_depth=14,
                    class_weight="balanced_subsample",
                    random_state=RANDOM_STATE,
                    n_jobs=-1,
                )),
            ]),
        ),
        (
            "XGBoost (SMOTE)",
            True,
            ImbPipeline([
                ("smote", SMOTE(random_state=RANDOM_STATE, k_neighbors=smote_k)),
                ("clf", XGBClassifier(
                    n_estimators=260,
                    max_depth=4,
                    learning_rate=0.08,
                    subsample=0.85,
                    colsample_bytree=0.85,
                    objective="multi:softprob",
                    num_class=len(class_names),
                    eval_metric="mlogloss",
                    random_state=RANDOM_STATE,
                    n_jobs=-1,
                )),
            ]),
        ),
        (
            "SVM RBF (Class-Weighted + SMOTE)",
            True,
            ImbPipeline([
                ("scaler", StandardScaler()),
                ("smote", SMOTE(random_state=RANDOM_STATE, k_neighbors=smote_k)),
                ("clf", SVC(
                    kernel="rbf",
                    C=3.0,
                    gamma="scale",
                    class_weight="balanced",
                    probability=True,
                    random_state=RANDOM_STATE,
                )),
            ]),
        ),
        (
            "DNN / MLP (SMOTE)",
            True,
            ImbPipeline([
                ("scaler", StandardScaler()),
                ("smote", SMOTE(random_state=RANDOM_STATE, k_neighbors=smote_k)),
                ("clf", MLPClassifier(
                    hidden_layer_sizes=(64, 32),
                    activation="relu",
                    alpha=0.005,
                    learning_rate_init=0.002,
                    max_iter=800,
                    early_stopping=True,
                    n_iter_no_change=25,
                    random_state=RANDOM_STATE,
                )),
            ]),
        ),
        (
            "LogReg (Balanced + SMOTE)",
            True,
            ImbPipeline([
                ("scaler", StandardScaler()),
                ("smote", SMOTE(random_state=RANDOM_STATE, k_neighbors=smote_k)),
                ("clf", LogisticRegression(
                    max_iter=2000,
                    C=1.5,
                    class_weight="balanced",
                    random_state=RANDOM_STATE,
                )),
            ]),
        ),
        (
            "Soft Ensemble (LR + SVM + MLP, SMOTE)",
            True,
            ImbPipeline([
                ("scaler", StandardScaler()),
                ("smote", SMOTE(random_state=RANDOM_STATE, k_neighbors=smote_k)),
                ("clf", VotingClassifier(
                    estimators=[
                        ("lr", LogisticRegression(max_iter=2000, C=1.5, class_weight="balanced", random_state=RANDOM_STATE)),
                        ("svm", SVC(kernel="rbf", C=3.0, gamma="scale", class_weight="balanced", probability=True, random_state=RANDOM_STATE)),
                        ("mlp", MLPClassifier(hidden_layer_sizes=(64, 32), activation="relu", alpha=0.01, learning_rate_init=0.002, max_iter=600, random_state=RANDOM_STATE)),
                    ],
                    voting="soft",
                    weights=[1, 2, 2],
                )),
            ]),
        ),
        (
            "SVM RBF (Class-Weighted, No SMOTE)",
            False,
            ImbPipeline([
                ("scaler", StandardScaler()),
                ("clf", SVC(
                    kernel="rbf",
                    C=4.0,
                    gamma="scale",
                    class_weight="balanced",
                    probability=True,
                    random_state=RANDOM_STATE,
                )),
            ]),
        ),
    ]

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)
    results: list[dict] = []
    fitted_pipelines: dict[str, object] = {}

    for name, uses_smote, pipe in candidates:
        print(f"\nTraining: {name} ...")
        cv_scores = cross_val_score(pipe, X_train, y_train, cv=cv, scoring="f1_macro", n_jobs=1)

        pipe.fit(X_train, y_train)
        y_pred = pipe.predict(X_test)

        macro_f1 = float(f1_score(y_test, y_pred, average="macro", zero_division=0))
        weighted_f1 = float(f1_score(y_test, y_pred, average="weighted", zero_division=0))
        macro_prec = float(precision_score(y_test, y_pred, average="macro", zero_division=0))
        macro_rec = float(recall_score(y_test, y_pred, average="macro", zero_division=0))
        acc = float(accuracy_score(y_test, y_pred))
        cm = confusion_matrix(y_test, y_pred, labels=list(range(len(class_names))))
        report = classification_report(
            y_test,
            y_pred,
            labels=list(range(len(class_names))),
            target_names=class_names,
            output_dict=True,
            zero_division=0,
        )

        entry = {
            "model": name,
            "uses_smote": uses_smote,
            "cv_5fold_macro_f1_mean": round(float(cv_scores.mean()), 4),
            "cv_5fold_macro_f1_std": round(float(cv_scores.std()), 4),
            "test": {
                "accuracy": round(acc, 4),
                "macro_f1": round(macro_f1, 4),
                "weighted_f1": round(weighted_f1, 4),
                "macro_precision": round(macro_prec, 4),
                "macro_recall": round(macro_rec, 4),
            },
            "per_class": {
                c: {
                    "precision": round(float(report[c]["precision"]), 4),
                    "recall": round(float(report[c]["recall"]), 4),
                    "f1": round(float(report[c]["f1-score"]), 4),
                    "support": int(report[c]["support"]),
                }
                for c in class_names
            },
            "confusion_matrix": cm.tolist(),
        }
        results.append(entry)
        fitted_pipelines[name] = pipe

        print(
            f"  5-Fold CV Macro F1: {entry['cv_5fold_macro_f1_mean']:.4f} ± {entry['cv_5fold_macro_f1_std']:.4f} | "
            f"Test Macro F1: {macro_f1:.4f} | Prec: {macro_prec:.4f} | Rec: {macro_rec:.4f} | Acc: {acc:.4f}"
        )

    # Sort best by 5-Fold CV Macro F1 (most reliable on n=400), tie-break with Test Macro F1
    ranked = sorted(
        results,
        key=lambda r: (r["cv_5fold_macro_f1_mean"], r["test"]["macro_f1"]),
        reverse=True,
    )
    best = ranked[0]
    best_name = best["model"]
    best_pipe = fitted_pipelines[best_name]
    print(f"\nBEST MODEL: {best_name} (Test Macro F1 = {best['test']['macro_f1']:.4f}, CV Macro F1 = {best['cv_5fold_macro_f1_mean']:.4f})")

    # Plot comparison + best confusion matrix
    plot_model_comparison(results, ARTIFACTS_DIR / "model_comparison.png")
    plot_confusion_matrix(
        np.array(best["confusion_matrix"]),
        class_names,
        f"Confusion Matrix — {best_name}\n(Macro F1 = {best['test']['macro_f1']:.3f}, Accuracy = {best['test']['accuracy']:.3f})",
        ARTIFACTS_DIR / "confusion_matrix_best.png",
    )

    # Feature importances from RF (SMOTE) or best tree model for interpretability
    rf_pipe = fitted_pipelines.get("Random Forest (Balanced + SMOTE)")
    feature_importances = []
    if rf_pipe is not None and hasattr(rf_pipe.named_steps["clf"], "feature_importances_"):
        importances = rf_pipe.named_steps["clf"].feature_importances_
        feature_importances = [
            {"feature": f, "importance": round(float(imp), 4)}
            for f, imp in sorted(zip(feature_cols, importances), key=lambda t: t[1], reverse=True)
        ]

    # Export best model bundle with joblib
    bundle = {
        "pipeline": best_pipe,
        "label_encoder": label_encoder,
        "feature_columns": feature_cols,
        "dropped_columns": dropped_cols,
        "class_names": class_names,
        "best_model_name": best_name,
        "trained_at": datetime.now(timezone.utc).isoformat(),
    }
    joblib.dump(bundle, ARTIFACTS_DIR / "best_model.pkl")

    # Feature ranges metadata for API validation & web UI
    feature_stats = {}
    for col in feature_cols:
        feature_stats[col] = {
            "min": int(X[col].min()),
            "max": int(X[col].max()),
            "mean": round(float(X[col].mean()), 2),
            "unique": sorted([int(v) for v in X[col].unique().tolist()]),
        }

    metrics_payload = {
        "dataset": {
            "name": "Migraine Symptom Dataset for Classification (F1000Research)",
            "doi": "10.12688/f1000research.23181.2",
            "rows": int(len(df)),
            "original_columns": int(df.shape[1]),
            "features_used": int(len(feature_cols)),
            "dropped_constant_columns": dropped_cols,
            "train_rows": int(len(X_train)),
            "test_rows": int(len(X_test)),
            "smote_k_neighbors": smote_k,
            "split_strategy": "80/20 stratified (random_state=42)",
            "class_distribution": class_dist,
        },
        "best_model": best_name,
        "best_metrics": best["test"],
        "best_cv_macro_f1": {
            "mean": best["cv_5fold_macro_f1_mean"],
            "std": best["cv_5fold_macro_f1_std"],
        },
        "classes": class_names,
        "feature_columns": feature_cols,
        "feature_stats": feature_stats,
        "feature_importances": feature_importances,
        "models": results,
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }

    with open(ARTIFACTS_DIR / "benchmark_metrics.json", "w", encoding="utf-8") as f:
        json.dump(metrics_payload, f, indent=2)

    with open(ARTIFACTS_DIR / "model_meta.json", "w", encoding="utf-8") as f:
        json.dump(
            {
                "best_model_name": best_name,
                "feature_columns": feature_cols,
                "dropped_columns": dropped_cols,
                "class_names": class_names,
                "feature_stats": feature_stats,
            },
            f,
            indent=2,
        )

    # Save concise markdown summary for research paper
    md_lines = [
        "# Migraine Classifier Benchmark Summary (Research Paper Table)",
        "",
        f"- **Dataset**: 400 patient records, 24 raw columns → {len(feature_cols)} features used (dropped constant: `{', '.join(dropped_cols)}`)",
        "- **Split**: Stratified 80/20 (320 train / 80 test), `random_state=42`",
        f"- **Imbalance Handling**: SMOTE (`k_neighbors={smote_k}`) strictly inside the training fold and each 5-fold CV split (no data leakage)",
        f"- **Selected Model**: **{best_name}**",
        "",
        "| Model | SMOTE | 5-Fold CV Macro F1 | Test Macro F1 | Macro Precision | Macro Recall | Weighted F1 | Accuracy |",
        "|---|---|---:|---:|---:|---:|---:|---:|",
    ]
    for r in ranked:
        t = r["test"]
        md_lines.append(
            f"| {r['model']} | {'Yes' if r['uses_smote'] else 'No'} | "
            f"{r['cv_5fold_macro_f1_mean']:.4f} ± {r['cv_5fold_macro_f1_std']:.4f} | "
            f"**{t['macro_f1']:.4f}** | {t['macro_precision']:.4f} | {t['macro_recall']:.4f} | "
            f"{t['weighted_f1']:.4f} | {t['accuracy']:.4f} |"
        )
    md_lines.extend([
        "",
        "## Per-Class Performance (Best Model)",
        "",
        "| Subtype | Precision | Recall | F1-Score | Support |",
        "|---|---:|---:|---:|---:|",
    ])
    for c, stats in best["per_class"].items():
        md_lines.append(
            f"| {c} | {stats['precision']:.4f} | {stats['recall']:.4f} | {stats['f1']:.4f} | {stats['support']} |"
        )

    with open(ARTIFACTS_DIR / "research_paper_summary.md", "w", encoding="utf-8") as f:
        f.write("\n".join(md_lines) + "\n")

    print(f"\nSaved artifacts to {ARTIFACTS_DIR}")


if __name__ == "__main__":
    main()
