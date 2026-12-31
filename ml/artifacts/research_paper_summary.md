# Migraine Classifier Benchmark Summary (Research Paper Table)

- **Dataset**: 400 patient records, 24 raw columns → 22 features used (dropped constant: `Ataxia`)
- **Split**: Stratified 80/20 (320 train / 80 test), `random_state=42`
- **Imbalance Handling**: SMOTE (`k_neighbors=5`) strictly inside the training fold and each 5-fold CV split (no data leakage)
- **Selected Model**: **Random Forest (Baseline)**

| Model | SMOTE | 5-Fold CV Macro F1 | Test Macro F1 | Macro Precision | Macro Recall | Weighted F1 | Accuracy |
|---|---|---:|---:|---:|---:|---:|---:|
| Random Forest (Baseline) | No | 0.7126 ± 0.1067 | **0.8225** | 0.8743 | 0.7989 | 0.9117 | 0.9125 |
| DNN / MLP (SMOTE) | Yes | 0.8006 ± 0.1000 | **0.7647** | 0.8424 | 0.7862 | 0.8498 | 0.8375 |
| SVM RBF (Class-Weighted, No SMOTE) | No | 0.7825 ± 0.0446 | **0.7493** | 0.8368 | 0.7835 | 0.8147 | 0.7875 |
| SVM RBF (Class-Weighted + SMOTE) | Yes | 0.7898 ± 0.0275 | **0.7450** | 0.7773 | 0.7864 | 0.8259 | 0.8000 |
| Random Forest (Balanced + SMOTE) | Yes | 0.7167 ± 0.0633 | **0.6910** | 0.8050 | 0.6949 | 0.8549 | 0.8500 |
| XGBoost (SMOTE) | Yes | 0.7067 ± 0.0673 | **0.6452** | 0.6503 | 0.6605 | 0.8171 | 0.8125 |

## Per-Class Performance (Best Model)

| Subtype | Precision | Recall | F1-Score | Support |
|---|---:|---:|---:|---:|
| Basilar-type aura | 0.6667 | 0.5000 | 0.5714 | 4 |
| Familial hemiplegic migraine | 0.5714 | 0.8000 | 0.6667 | 5 |
| Migraine without aura | 0.9231 | 1.0000 | 0.9600 | 12 |
| Other | 1.0000 | 0.6667 | 0.8000 | 3 |
| Sporadic hemiplegic migraine | 1.0000 | 0.6667 | 0.8000 | 3 |
| Typical aura with migraine | 0.9592 | 0.9592 | 0.9592 | 49 |
| Typical aura without migraine | 1.0000 | 1.0000 | 1.0000 | 4 |
