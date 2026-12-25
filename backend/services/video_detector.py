import json
import cv2
import numpy as np
import torch
import torch.nn as nn
import timm
from pathlib import Path
from PIL import Image
from torchvision import transforms
from facenet_pytorch import MTCNN
from transformers import CLIPVisionModel, CLIPImageProcessor

from services.gradcam import generate_efficientnet_gradcam, generate_clip_vit_gradcam

BACKEND_DIR = Path(__file__).resolve().parent.parent
FFPP_MODEL_PATH = BACKEND_DIR / "models" / "deepfake" / "efficientnet_b0_ffpp_best.pt"
CLIP_MODEL_PATH = BACKEND_DIR / "models" / "deepfake" / "clip_aigc_detector_best.pt"
CONFIG_PATH = BACKEND_DIR / "config" / "video_thresholds.json"
CLIP_BACKBONE_DEFAULT = "openai/clip-vit-base-patch32"

DEFAULT_CONFIG = {
    "num_frames": 15,
    "top_k": 3,
    "mean_weight": 0.5,
    "top_k_weight": 0.5,
    "face_ensemble_threshold": 0.50,
    "face_peak_threshold": 0.85,
    "scene_ensemble_threshold": 0.65,
    "scene_peak_threshold": 0.90,
    "blur_resize_width": 224,
    "blur_resize_height": 224,
    "blur_threshold": 80.0,
}


def load_video_config() -> dict:
    cfg = dict(DEFAULT_CONFIG)
    if CONFIG_PATH.exists():
        with open(CONFIG_PATH, "r", encoding="utf-8") as f:
            cfg.update(json.load(f))
    return cfg


def compute_blur_score(rgb_frame: np.ndarray, width: int = 224, height: int = 224) -> float:
    """Laplacian variance on a resized grayscale frame (lower = blurrier)."""
    resized = cv2.resize(rgb_frame, (width, height), interpolation=cv2.INTER_AREA)
    gray = cv2.cvtColor(resized, cv2.COLOR_RGB2GRAY)
    return float(cv2.Laplacian(gray, cv2.CV_64F).var())


class CLIPAIGCDetector(nn.Module):
    def __init__(self, model_name: str = CLIP_BACKBONE_DEFAULT, dropout: float = 0.2):
        super().__init__()
        self.vision = CLIPVisionModel.from_pretrained(model_name)
        hidden = self.vision.config.hidden_size
        self.head = nn.Sequential(
            nn.Dropout(dropout),
            nn.Linear(hidden, 1),
        )

    def forward(self, pixel_values):
        out = self.vision(pixel_values=pixel_values)
        feats = out.pooler_output
        return self.head(feats).squeeze(-1)


class VideoDetectorService:
    def __init__(self, device: str = "cpu", num_frames: int | None = None):
        self.device = torch.device(device)
        self.config = load_video_config()
        self.num_frames = num_frames if num_frames is not None else self.config["num_frames"]

        # Model 1: Face-swap / reenactment (FF++)
        self.model = None
        self.mtcnn = None
        self.transform = transforms.Compose([
            transforms.Resize((224, 224)),
            transforms.ToTensor(),
            transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
        ])

        # Model 2: Full-frame AI-generated scene detector (CLIP-ViT)
        self.clip_model = None
        self.clip_processor = None

    def load(self):
        if FFPP_MODEL_PATH.exists():
            _orig_torch_load = torch.load

            def _legacy_load(*args, **kwargs):
                kwargs.setdefault("weights_only", False)
                return _orig_torch_load(*args, **kwargs)

            torch.load = _legacy_load
            try:
                self.mtcnn = MTCNN(
                    image_size=224,
                    margin=40,
                    min_face_size=60,
                    thresholds=[0.6, 0.7, 0.7],
                    post_process=False,
                    device=self.device,
                )
            finally:
                torch.load = _orig_torch_load

            model = timm.create_model("efficientnet_b0", pretrained=False, num_classes=1)
            ckpt = torch.load(FFPP_MODEL_PATH, map_location=self.device, weights_only=False)
            state_dict = ckpt["model_state_dict"] if "model_state_dict" in ckpt else ckpt
            model.load_state_dict(state_dict)
            model.to(self.device).eval()
            self.model = model
        else:
            print(f"[WARNING] Missing FF++ model checkpoint: {FFPP_MODEL_PATH}")

        if CLIP_MODEL_PATH.exists():
            clip_ckpt = torch.load(CLIP_MODEL_PATH, map_location=self.device, weights_only=False)
            backbone_name = clip_ckpt.get("model_name", CLIP_BACKBONE_DEFAULT)
            self.clip_processor = CLIPImageProcessor.from_pretrained(backbone_name)

            clip_model = CLIPAIGCDetector(model_name=backbone_name)
            clip_model.load_state_dict(clip_ckpt["state_dict"], strict=True)
            clip_model.to(self.device).eval()
            self.clip_model = clip_model
            print(f"[INFO] Loaded CLIP AIGC detector (video AUC={clip_ckpt.get('val_auc', 'N/A')})")
        else:
            print(f"[WARNING] Missing CLIP AIGC checkpoint: {CLIP_MODEL_PATH}")

    def _aggregate_scores(self, probs: list[float]):
        if not probs:
            return None
        arr = np.array(probs, dtype=float)
        top_k_n = min(self.config["top_k"], len(arr))
        mean_score = float(np.mean(arr))
        top_k = float(np.mean(np.sort(arr)[-top_k_n:]))
        peak_score = float(np.max(arr))
        combined = (
            self.config["mean_weight"] * mean_score
            + self.config["top_k_weight"] * top_k
        )
        return {
            "mean": round(mean_score, 4),
            "top3_mean": round(top_k, 4),
            "peak": round(peak_score, 4),
            "combined": round(combined, 4),
        }

    def predict_video(self, video_path: str, generate_heatmaps: bool = True):
        if self.model is None and self.clip_model is None:
            raise RuntimeError("No deepfake/AIGC video models are loaded.")

        # Reload config so threshold edits apply cleanly
        self.config = load_video_config()
        blur_w = int(self.config["blur_resize_width"])
        blur_h = int(self.config["blur_resize_height"])
        blur_thr = float(self.config["blur_threshold"])

        cap = cv2.VideoCapture(video_path)
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        if total_frames <= 0:
            cap.release()
            raise ValueError("Could not read frames from uploaded video.")

        print(f"[VIDEO] Analyzing {Path(video_path).name} | total_frames={total_frames} | size={width}x{height}")

        indices = np.linspace(0, total_frames - 1, self.num_frames, dtype=int)
        face_tensors, face_indices, face_rgbs = [], [], []
        full_frames, full_indices, full_rgbs = [], [], []
        blur_map = {}

        for idx in indices:
            cap.set(cv2.CAP_PROP_POS_FRAMES, int(idx))
            ok, frame = cap.read()
            if not ok:
                print(f"[FRAME] idx={int(idx)} | FAILED_TO_READ")
                continue
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            blur_val = compute_blur_score(rgb, width=blur_w, height=blur_h)
            blur_map[int(idx)] = round(blur_val, 2)

            pil_frame = Image.fromarray(rgb)
            full_frames.append(pil_frame)
            full_indices.append(int(idx))
            full_rgbs.append(rgb)

            if self.mtcnn is not None:
                face = self.mtcnn(pil_frame)
                if face is not None:
                    face_np = face.permute(1, 2, 0).clamp(0, 255).byte().cpu().numpy()
                    face_tensors.append(self.transform(Image.fromarray(face_np)))
                    face_indices.append(int(idx))
                    face_rgbs.append(face_np)

        cap.release()

        mean_blur = round(float(np.mean(list(blur_map.values()))), 2) if blur_map else 0.0
        blurry_count = sum(1 for v in blur_map.values() if v < blur_thr)
        is_video_too_blurry = bool(blur_map) and (mean_blur < blur_thr)

        # Model 1 inference (face crops)
        ffpp_probs, ffpp_frame_map = [], {}
        face_batch = None
        if self.model is not None and face_tensors:
            face_batch = torch.stack(face_tensors).to(self.device)
            with torch.inference_mode():
                ffpp_probs = torch.sigmoid(self.model(face_batch)).cpu().numpy().flatten().tolist()
            ffpp_frame_map = {idx: round(float(p), 4) for idx, p in zip(face_indices, ffpp_probs)}

        ffpp_stats = self._aggregate_scores(ffpp_probs)

        # Model 2 inference (full frames)
        clip_probs, clip_frame_map = [], {}
        clip_inputs = None
        if self.clip_model is not None and full_frames:
            clip_inputs = self.clip_processor(images=full_frames, return_tensors="pt")["pixel_values"].to(self.device)
            with torch.inference_mode():
                clip_probs = torch.sigmoid(self.clip_model(clip_inputs)).cpu().numpy().flatten().tolist()
            clip_frame_map = {idx: round(float(p), 4) for idx, p in zip(full_indices, clip_probs)}

        clip_stats = self._aggregate_scores(clip_probs)

        # Log per-frame scores + blur
        for idx in full_indices:
            b_val = blur_map.get(idx)
            print(
                f"[FRAME] idx={idx:>5} | blur={b_val:>7} | "
                f"face_prob={ffpp_frame_map.get(idx)} | clip_prob={clip_frame_map.get(idx)}"
            )
        print(
            f"[QUALITY] mean_blur={mean_blur} | threshold={blur_thr} | "
            f"blurry_frames={blurry_count}/{len(full_indices)} | gated={is_video_too_blurry}"
        )
        print(f"[STATS] FFPP={ffpp_stats} | CLIP={clip_stats}")

        # Separate face verdict and scene verdict
        face_verdict = "NO_FACE"
        if ffpp_stats is not None:
            if (
                ffpp_stats["combined"] >= self.config["face_ensemble_threshold"]
                or ffpp_stats["peak"] >= self.config["face_peak_threshold"]
            ):
                face_verdict = "FAKE"
            else:
                face_verdict = "REAL"

        # Use mean for CLIP scene scoring so a few outro/B-roll frames don't skew top-3
        scene_verdict = "UNVERIFIED"
        if clip_stats is not None:
            if (
                clip_stats["mean"] >= self.config["scene_ensemble_threshold"]
                or clip_stats["peak"] >= self.config["scene_peak_threshold"]
            ):
                scene_verdict = "SCENE_SUSPECTED_AI"
            else:
                scene_verdict = "REAL"

        active_combined = [s["combined"] for s in [ffpp_stats] if s is not None]
        if clip_stats is not None:
            active_combined.append(clip_stats["mean"])
        ensemble_score = max(active_combined) if active_combined else 0.0

        quality_warning = None
        if not active_combined:
            verdict = "UNVERIFIED"
            confidence = 0.0
            quality_warning = "No usable frames or faces could be analyzed."
        elif face_verdict == "FAKE":
            # Never let the blur gate hide a clear face manipulation
            verdict = "FAKE"
            confidence = max(ffpp_stats["combined"], ffpp_stats["peak"])
            if is_video_too_blurry:
                quality_warning = (
                    f"Low video sharpness (mean Laplacian variance {mean_blur} < {blur_thr}), "
                    "but face manipulation was still detected."
                )
        elif is_video_too_blurry:
            verdict = "UNVERIFIED"
            face_verdict = "UNVERIFIED" if ffpp_stats is not None else "NO_FACE"
            scene_verdict = "UNVERIFIED"
            confidence = 0.0
            quality_warning = (
                f"Low video sharpness (mean Laplacian variance {mean_blur} < {blur_thr}). "
                "Heavy blur or compression can cause unreliable predictions."
            )
        elif scene_verdict == "SCENE_SUSPECTED_AI":
            verdict = "SCENE_SUSPECTED_AI"
            confidence = max(clip_stats["mean"], clip_stats["peak"])
        else:
            verdict = "REAL"
            confidence = 1.0 - ensemble_score

        # Generate Grad-CAM heatmaps for the highest-scoring face & scene frames
        face_heatmap = None
        scene_heatmap = None
        heatmap_note = None
        if generate_heatmaps:
            if self.model is not None and face_batch is not None and ffpp_probs:
                best_face_pos = int(np.argmax(ffpp_probs))
                cam_face = generate_efficientnet_gradcam(
                    self.model,
                    face_batch[best_face_pos : best_face_pos + 1],
                    face_rgbs[best_face_pos],
                )
                face_heatmap = {
                    "frame_index": face_indices[best_face_pos],
                    "score": round(float(ffpp_probs[best_face_pos]), 4),
                    **cam_face,
                }

            if self.clip_model is not None and clip_inputs is not None and clip_probs:
                best_scene_pos = int(np.argmax(clip_probs))
                cam_scene = generate_clip_vit_gradcam(
                    self.clip_model,
                    clip_inputs[best_scene_pos : best_scene_pos + 1],
                    full_rgbs[best_scene_pos],
                )
                scene_heatmap = {
                    "frame_index": full_indices[best_scene_pos],
                    "score": round(float(clip_probs[best_scene_pos]), 4),
                    **cam_scene,
                }

            if face_heatmap or scene_heatmap:
                heatmap_note = (
                    "Heatmaps show where the model focused when scoring the frame; "
                    "they are not proof of manipulation."
                )

        print(
            f"[RESULT] verdict={verdict} | face={face_verdict} | scene={scene_verdict} | "
            f"confidence={round(confidence, 4)} | mean_blur={mean_blur}"
        )

        frame_scores = [
            {
                "frame_index": idx,
                "fake_probability": round(
                    max(
                        p for p in [ffpp_frame_map.get(idx), clip_frame_map.get(idx)]
                        if p is not None
                    ),
                    4,
                ),
                "face_fake_probability": ffpp_frame_map.get(idx),
                "aigc_fake_probability": clip_frame_map.get(idx),
                "blur_score": blur_map.get(idx),
                "is_blurry": blur_map.get(idx, 0.0) < blur_thr,
            }
            for idx in full_indices
        ]

        return {
            "verdict": verdict,
            "confidence": round(confidence, 4),
            "mean_fake_probability": round(ensemble_score, 4),
            "face_fake_probability": ffpp_stats["combined"] if ffpp_stats else None,
            "aigc_fake_probability": clip_stats["mean"] if clip_stats else None,
            "face_verdict": face_verdict,
            "scene_verdict": scene_verdict,
            "mean_blur_score": mean_blur,
            "quality_warning": quality_warning,
            "frames_analyzed": len(full_indices),
            "faces_detected": len(face_tensors),
            "model_used": "ensemble_ffpp_clip_aigc",
            "frame_scores": frame_scores,
            "face_heatmap": face_heatmap,
            "scene_heatmap": scene_heatmap,
            "heatmap_note": heatmap_note,
        }