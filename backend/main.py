import os
import tempfile
from contextlib import asynccontextmanager
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool
import torch

from db.database import (
    init_db,
    log_check,
    list_checks,
    get_check_by_id,
    delete_check,
    get_stats,
    get_analytics,
)
from schemas.responses import (
    HealthResponse,
    TextPredictionResponse,
    VideoPredictionResponse,
)
from services.text_detector import TextDetectorService
from services.video_detector import VideoDetectorService
from services.evidence_checker import verify_with_sources, fetch_live_headlines

DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
MAX_VIDEO_BYTES = 50 * 1024 * 1024  # 50 MB upload cap
ALLOWED_VIDEO_EXTENSIONS = {".mp4", ".mov", ".avi", ".mkv", ".webm"}

text_service = TextDetectorService(device=DEVICE)
video_service = VideoDetectorService(device=DEVICE, num_frames=15)


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    text_service.load()
    video_service.load()
    yield


app = FastAPI(
    title="TruthLens AI — Multimodal Verification API",
    version="1.0.0",
    lifespan=lifespan,
)

raw_origins = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000",
)
allowed_origins = [o.strip().rstrip("/") for o in raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=r"https://.*\.(vercel\.app|pages\.dev)",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class TextRequest(BaseModel):
    text: str = Field(
        ...,
        min_length=5,
        max_length=10000,
        description="English or Urdu news headline/article text",
    )


@app.get("/api/v1/health", response_model=HealthResponse)
def health():
    loaded = list(text_service.models.keys())
    if video_service.model is not None:
        loaded.append("efficientnet_b0_ffpp")
    if video_service.clip_model is not None:
        loaded.append("clip_aigc_detector")
    return HealthResponse(
        status="ok", version="1.0.0", device=DEVICE, loaded_models=loaded
    )


@app.post("/api/v1/predict/text", response_model=TextPredictionResponse)
def predict_text(req: TextRequest):
    try:
        res = text_service.predict(req.text)
        sources = verify_with_sources(req.text)

        has_support = any(s["stance"] == "supporting" for s in sources)
        has_contradiction = any(s["stance"] == "contradicting" for s in sources)

        # Never silently override FAKE -> REAL.
        # Downgrade REAL -> UNVERIFIED if disputed or completely unsupported by recent sources.
        if res["verdict"] == "REAL" and (has_contradiction or not has_support):
            res["verdict"] = "UNVERIFIED"

        log_details = {**res, "sources": sources}
        row_id, ts = log_check(
            "text",
            res["language"],
            req.text,
            res["verdict"],
            res["confidence"],
            res["model_used"],
            log_details,
        )
        return TextPredictionResponse(
            id=row_id, sources=sources, timestamp=ts, **res
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/v1/predict/video", response_model=VideoPredictionResponse)
async def predict_video(file: UploadFile = File(...)):
    suffix = os.path.splitext(file.filename or "video.mp4")[1].lower() or ".mp4"
    if suffix not in ALLOWED_VIDEO_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported video format. Please upload an .mp4, .mov, .avi, .mkv, or .webm file.",
        )

    tmp_path = None
    try:
        content = await file.read()
        if not content:
            raise HTTPException(status_code=400, detail="Uploaded video file is empty.")
        if len(content) > MAX_VIDEO_BYTES:
            raise HTTPException(
                status_code=413,
                detail="Video exceeds the 50 MB upload limit.",
            )

        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(content)
            tmp_path = tmp.name

        res = await run_in_threadpool(video_service.predict_video, tmp_path)

        # Keep SQLite lightweight by omitting base64 heatmaps from stored history JSON
        log_details = {
            k: v
            for k, v in res.items()
            if k not in ("face_heatmap", "scene_heatmap")
        }
        row_id, ts = log_check(
            "video",
            None,
            file.filename or "uploaded_video.mp4",
            res["verdict"],
            res["confidence"],
            res["model_used"],
            log_details,
        )
        return VideoPredictionResponse(
            id=row_id, sources=[], timestamp=ts, **res
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.remove(tmp_path)


@app.get("/api/v1/history")
def history(limit: int = 100):
    safe_limit = max(1, min(500, int(limit)))
    return {"items": list_checks(limit=safe_limit)}


@app.get("/api/v1/history/{check_id}")
def history_detail(check_id: int):
    item = get_check_by_id(check_id)
    if not item:
        raise HTTPException(
            status_code=404, detail="Verification record not found"
        )
    return item


@app.delete("/api/v1/history/{check_id}")
def history_delete(check_id: int):
    deleted = delete_check(check_id)
    if not deleted:
        raise HTTPException(
            status_code=404, detail="Verification record not found"
        )
    return {"deleted": True, "id": check_id}


@app.get("/api/v1/stats")
def stats():
    return get_stats()


@app.get("/api/v1/analytics")
def analytics(days: int = 7):
    return get_analytics(days=days)


@app.get("/api/v1/headlines/live")
def live_headlines(limit: int = 20, refresh: bool = False):
    safe_limit = max(4, min(40, int(limit)))
    return {"items": fetch_live_headlines(limit=safe_limit, force_refresh=refresh)}