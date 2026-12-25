import sys
import json
import csv
from pathlib import Path
import numpy as np
from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score, roc_auc_score, confusion_matrix
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold, cross_val_predict

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from services.video_detector import VideoDetectorService

CONFIG_PATH = BACKEND_DIR / "config" / "video_thresholds.json"
OUT_CSV = BACKEND_DIR / "scripts" / "phase2_val_features.csv"


def compute_features(probs: list[float], top_k: int = 3):
    if not probs:
        return None
    arr = np.array(probs, dtype=float)
    mean_s = float(np.mean(arr))
    top3_s = float(np.mean(np.sort(arr)[-min(top_k, len(arr)):]))
    max_s = float(np.max(arr))
    blend_s = 0.5 * mean_s + 0.5 * top3_s
    return {"mean": mean_s, "top3": top3_s, "max": max_s, "blend": blend_s}


def print_metrics(name: str, y_true: np.ndarray, scores: np.ndarray, threshold: float = 0.50):
    preds = (scores >= threshold).astype(int)
    acc = accuracy_score(y_true, preds)
    prec = precision_score(y_true, preds, zero_division=0)
    rec = recall_score(y_true, preds, zero_division=0)
    f1 = f1_score(y_true, preds, zero_division=0)
    auc = roc_auc_score(y_true, scores) if len(set(y_true)) > 1 else float("nan")
    tn, fp, fn, tp = confusion_matrix(y_true, preds, labels=[0, 1]).ravel()
    fpr = fp / (fp + tn) if (fp + tn) > 0 else float("nan")
    print(
        f"{name:<22} | thr={threshold:.2f} | acc={acc:.3f} | prec={prec:.3f} | "
        f"rec={rec:.3f} | f1={f1:.3f} | auc={auc:.3f} | FPR={fpr:.3f} | TP={tp} FP={fp} TN={tn} FN={fn}"
    )


def main():
    if len(sys.argv) < 2:
        print("Usage: python scripts/evaluate_aggregation.py <path_to_val_videos_folder>")
        sys.exit(1)

    val_root = Path(sys.argv[1])
    real_files = sorted((val_root / "real").glob("*.mp4"))
    fake_files = sorted((val_root / "fake").glob("*.mp4"))

    if not real_files or not fake_files:
        print(f"[ERROR] Need at least 1 .mp4 in both {val_root / 'real'} and {val_root / 'fake'}.")
        sys.exit(1)

    with open(CONFIG_PATH, "r", encoding="utf-8") as f:
        cfg = json.load(f)

    detector = VideoDetectorService(device="cpu", num_frames=cfg["num_frames"])
    detector.load()

    rows = []
    for label, files in [(0, real_files), (1, fake_files)]:
        label_name = "REAL" if label == 0 else "FAKE"
        for vid in files:
            print(f"\n--- Evaluating [{label_name}] {vid.name} ---")
            res = detector.predict_video(str(vid))
            frame_scores = [fs["fake_probability"] for fs in res["frame_scores"] if fs["fake_probability"] is not None]
            feats = compute_features(frame_scores, top_k=cfg["top_k"])
            if feats is None:
                print(f"[SKIP] No scores for {vid.name}")
                continue
            rows.append({
                "filename": vid.name,
                "label": label,
                "mean": round(feats["mean"], 4),
                "top3": round(feats["top3"], 4),
                "max": round(feats["max"], 4),
                "blend": round(feats["blend"], 4),
                "faces_detected": res["faces_detected"],
                "frames_analyzed": res["frames_analyzed"],
            })

    if not rows:
        print("[ERROR] No videos could be scored.")
        sys.exit(1)

    with open(OUT_CSV, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)
    print(f"\n[SAVED] Per-video features saved to {OUT_CSV}")

    y = np.array([r["label"] for r in rows], dtype=int)
    print("\n=== AGGREGATION COMPARISON (threshold = 0.50) ===")
    for col, title in [
        ("mean", "mean"),
        ("max", "max (peak)"),
        ("top3", "top-3 mean"),
        ("blend", "0.5*mean + 0.5*top3"),
    ]:
        scores = np.array([r[col] for r in rows], dtype=float)
        print_metrics(title, y, scores, threshold=0.50)

    min_class = min(int(np.sum(y == 0)), int(np.sum(y == 1)))
    if min_class >= 3:
        X = np.array([[r["mean"], r["top3"], r["max"]] for r in rows], dtype=float)
        n_splits = min(5, min_class)
        cv = StratifiedKFold(n_splits=n_splits, shuffle=True, random_state=42)
        lr = LogisticRegression(random_state=42)
        oof_probs = cross_val_predict(lr, X, y, cv=cv, method="predict_proba")[:, 1]
        print_metrics(f"LogReg ({n_splits}-fold OOF)", y, oof_probs, threshold=0.50)

        lr.fit(X, y)
        print(
            f"\n[LogReg Coefficients] intercept={lr.intercept_[0]:.4f}, "
            f"mean={lr.coef_[0][0]:.4f}, top3={lr.coef_[0][1]:.4f}, max={lr.coef_[0][2]:.4f}"
        )
    else:
        print(f"\n[INFO] Skipping Logistic Regression: need >= 3 videos per class (have {min_class}).")


if __name__ == "__main__":
    main()