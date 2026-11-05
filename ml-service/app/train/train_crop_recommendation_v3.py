"""
AgriVision AI v3.0 — Crop Recommendation Scientific Multi-Model Benchmarking
Compares:
1. Calibrated Random Forest Classifier (Baseline)
2. Extreme Gradient Boosting (XGBoost Classifier)
3. Categorical Boosting (CatBoost Classifier)

Validation:
- Strict 80/20 Stratified Holdout Split with fixed seed (RANDOM_STATE = 42)
- 5-Fold Stratified Cross-Validation on training split (leakage-safe)
- Evaluation Metrics: Test Accuracy, Macro-F1, Macro-Precision, Macro-Recall, Top-1 and Top-3 Accuracy
- Physical Feature Bounds for Out-of-Distribution (OOD) Detection
"""

import os
import json
import time
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split, StratifiedKFold, cross_validate
from sklearn.ensemble import RandomForestClassifier
from sklearn.calibration import CalibratedClassifierCV
from sklearn.preprocessing import LabelEncoder
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score, log_loss
import joblib

# Gradient boosting models
import xgboost as xgb
import catboost as cb

RANDOM_STATE = 42
np.random.seed(RANDOM_STATE)

FEATURE_COLUMNS = [
    'N', 'P', 'K', 'temperature', 'humidity', 'ph', 'rainfall',
    'N_to_P', 'N_to_K', 'P_to_K', 'NPK_total', 'VPD', 'ph_dev', 'moisture_index'
]

BASE_FEATURES = ['N', 'P', 'K', 'temperature', 'humidity', 'ph', 'rainfall']

def engineer_features(df: pd.DataFrame) -> pd.DataFrame:
    """Adds agronomic feature interactions for precision crop suitability classification."""
    df = df.copy()
    n = df['N'].values
    p = df['P'].values
    k = df['K'].values
    temp = df['temperature'].values
    hum = df['humidity'].values
    ph = df['ph'].values
    rain = df['rainfall'].values

    df['N_to_P'] = np.round(n / (p + 1e-4), 4)
    df['N_to_K'] = np.round(n / (k + 1e-4), 4)
    df['P_to_K'] = np.round(p / (k + 1e-4), 4)
    df['NPK_total'] = np.round(n + p + k, 2)

    # Thermodynamic Vapor Pressure Deficit (VPD in kPa)
    sat_vp = 0.61078 * np.exp((17.27 * temp) / (temp + 237.3))
    df['VPD'] = np.round(np.maximum(0.0, sat_vp * (1.0 - hum / 100.0)), 4)

    # Soil pH distance from optimal neutral (6.8)
    df['ph_dev'] = np.round(np.abs(ph - 6.8), 4)

    # Aridity / De Martonne Moisture Index = Rainfall / (Temperature + 10)
    df['moisture_index'] = np.round(rain / (temp + 10.0), 4)

    return df

def top_k_accuracy(y_true, y_prob, k=3):
    """Calculates top-k classification accuracy from probability matrix."""
    top_k_preds = np.argsort(y_prob, axis=1)[:, -k:]
    correct = [y_true[i] in top_k_preds[i] for i in range(len(y_true))]
    return float(np.mean(correct))

def benchmark_crop_models():
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    data_path = os.path.join(base_dir, 'data', 'crop_recommendation.csv')
    models_dir = os.path.join(base_dir, 'models')
    os.makedirs(models_dir, exist_ok=True)

    if not os.path.exists(data_path):
        raise FileNotFoundError(f"Dataset not found at {data_path}")

    raw_df = pd.read_csv(data_path)
    print(f"[Dataset] Loaded {len(raw_df)} samples across {raw_df['label'].nunique()} crop classes.")

    # Calculate and store physical bounds for Out-of-Distribution (OOD) guarding
    ood_bounds = {}
    for col in BASE_FEATURES:
        q_low = float(raw_df[col].quantile(0.001))
        q_high = float(raw_df[col].quantile(0.999))
        margin = (q_high - q_low) * 0.25
        ood_bounds[col] = {
            'min': max(0.0 if col in ['N', 'P', 'K', 'humidity', 'rainfall'] else -50.0, round(q_low - margin, 2)),
            'max': round(q_high + margin, 2)
        }

    enriched_df = engineer_features(raw_df)

    X = enriched_df[FEATURE_COLUMNS]
    y_raw = enriched_df['label']

    label_encoder = LabelEncoder()
    y_encoded = label_encoder.fit_transform(y_raw)
    class_names = list(label_encoder.classes_)

    # Strict 80/20 Stratified Holdout Split
    X_train, X_test, y_train, y_test = train_test_split(
        X, y_encoded, test_size=0.20, random_state=RANDOM_STATE, stratify=y_encoded
    )

    print(f"[Split] Train samples: {len(X_train)} | Test samples: {len(X_test)} | Classes: {len(class_names)}")

    # Candidate Models definition
    candidate_models = {
        'RandomForest_Baseline': RandomForestClassifier(
            n_estimators=250,
            max_depth=20,
            min_samples_split=2,
            min_samples_leaf=1,
            max_features='sqrt',
            class_weight='balanced',
            random_state=RANDOM_STATE,
            n_jobs=-1
        ),
        'XGBoost': xgb.XGBClassifier(
            n_estimators=200,
            max_depth=6,
            learning_rate=0.08,
            subsample=0.85,
            colsample_bytree=0.85,
            random_state=RANDOM_STATE,
            n_jobs=-1,
            eval_metric='mlogloss'
        ),
        'CatBoost': cb.CatBoostClassifier(
            iterations=250,
            depth=6,
            learning_rate=0.08,
            random_seed=RANDOM_STATE,
            verbose=False,
            thread_count=-1
        )
    }

    results = {}
    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)

    for name, model in candidate_models.items():
        print(f"\n--- Benchmarking Candidate: {name} ---")
        t0 = time.time()

        # 5-Fold Stratified Cross-Validation on Training set only (Leakage-Safe)
        cv_res = cross_validate(
            model, X_train, y_train, cv=skf,
            scoring=['accuracy', 'f1_macro', 'precision_macro', 'recall_macro'],
            n_jobs=1 if 'CatBoost' in name else -1
        )
        cv_time = time.time() - t0

        cv_acc = float(np.mean(cv_res['test_accuracy']))
        cv_f1 = float(np.mean(cv_res['test_f1_macro']))

        # Fit model on entire X_train
        model.fit(X_train, y_train)

        # Calibrate probabilities using Sigmoid / Platt scaling on CV
        calibrated_model = CalibratedClassifierCV(estimator=model, method='sigmoid', cv=3)
        calibrated_model.fit(X_train, y_train)

        # Evaluate on Unseen Independent Test Set
        y_pred = calibrated_model.predict(X_test)
        y_prob = calibrated_model.predict_proba(X_test)

        test_acc = float(accuracy_score(y_test, y_pred))
        test_f1 = float(f1_score(y_test, y_pred, average='macro'))
        test_precision = float(precision_score(y_test, y_pred, average='macro', zero_division=0))
        test_recall = float(recall_score(y_test, y_pred, average='macro', zero_division=0))
        top1_acc = test_acc
        top3_acc = top_k_accuracy(y_test, y_prob, k=3)
        test_loss = float(log_loss(y_test, y_prob))

        # Per-class recall breakdown
        per_class_recalls = recall_score(y_test, y_pred, average=None, zero_division=0)
        per_class_dict = {class_names[i]: round(float(per_class_recalls[i]), 4) for i in range(len(class_names))}

        results[name] = {
            'cv_mean_accuracy': round(cv_acc, 4),
            'cv_mean_f1_macro': round(cv_f1, 4),
            'test_accuracy': round(test_acc, 4),
            'test_macro_f1': round(test_f1, 4),
            'test_macro_precision': round(test_precision, 4),
            'test_macro_recall': round(test_recall, 4),
            'top1_accuracy': round(top1_acc, 4),
            'top3_accuracy': round(top3_acc, 4),
            'log_loss': round(test_loss, 4),
            'training_time_sec': round(cv_time, 2),
            'model_instance': calibrated_model,
            'per_class_recall': per_class_dict
        }

        print(f"Results for {name}:")
        print(f"  CV 5-Fold Acc: {cv_acc*100:.2f}% | Test Acc: {test_acc*100:.2f}%")
        print(f"  Test Macro-F1: {test_f1:.4f} | Top-3 Acc: {top3_acc*100:.2f}% | Log-Loss: {test_loss:.4f}")

    # Determine champion model based on Macro-F1 and Top-3 Accuracy
    best_name = max(results.keys(), key=lambda k: (results[k]['test_macro_f1'], results[k]['top3_accuracy']))
    print(f"\n=======================================================")
    print(f" CHAMPION MODEL SELECTED: {best_name}")
    print(f"=======================================================")

    best_model = results[best_name]['model_instance']

    # Persist the champion model artifact
    artifact_name = 'crop_recommendation_rf.joblib'
    model_save_path = os.path.join(models_dir, artifact_name)
    joblib.dump(best_model, model_save_path)
    print(f"[Artifact] Saved champion model to {model_save_path}")

    # Save Label Encoder
    encoder_path = os.path.join(models_dir, 'crop_label_encoder.joblib')
    joblib.dump(label_encoder, encoder_path)

    # Persist model comparison and production metadata
    meta = {
        'model_name': f"AgriVision Crop Recommender v3.0 ({best_name})",
        'version': '3.0.0',
        'champion_architecture': best_name,
        'algorithm': f"Calibrated {best_name} with Sigmoid Probability Calibration",
        'supported_crops': class_names,
        'classes_count': len(class_names),
        'features': FEATURE_COLUMNS,
        'ood_physical_bounds': ood_bounds,
        'evaluation_metrics': {
            'test_accuracy': results[best_name]['test_accuracy'],
            'test_macro_f1': results[best_name]['test_macro_f1'],
            'test_macro_precision': results[best_name]['test_macro_precision'],
            'test_macro_recall': results[best_name]['test_macro_recall'],
            'top1_accuracy': results[best_name]['top1_accuracy'],
            'top3_accuracy': results[best_name]['top3_accuracy'],
            'log_loss': results[best_name]['log_loss'],
            'cv_mean_accuracy': results[best_name]['cv_mean_accuracy'],
        },
        'benchmark_comparison': {
            model_k: {k: v for k, v in model_v.items() if k not in ['model_instance', 'per_class_recall']}
            for model_k, model_v in results.items()
        },
        'per_class_recall': results[best_name]['per_class_recall'],
        'training_date': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
        'artifact_file': artifact_name,
        'label_encoder_file': 'crop_label_encoder.joblib'
    }

    meta_path = os.path.join(models_dir, 'crop_recommendation_meta.json')
    with open(meta_path, 'w') as f:
        json.dump(meta, f, indent=2)
    print(f"[Metadata] Persisted benchmark comparison metadata to {meta_path}")

    return results

if __name__ == '__main__':
    benchmark_crop_models()

