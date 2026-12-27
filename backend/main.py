import json
import os
import sqlite3
import tempfile
import time
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, PlainTextResponse
from pydantic import BaseModel, Field
from starlette.background import BackgroundTask
from starlette.concurrency import run_in_threadpool
import torch

load_dotenv()

from db.database import (
    DB_PATH,
    consume_password_reset_token,
    count_today_checks,
    create_feedback,
    create_password_reset_token,
    create_report,
    create_user,
    delete_check,
    delete_user,
    export_checks_csv,
    get_analytics,
    get_check_by_id,
    get_stats,
    get_system_analytics,
    get_user_by_email,
    get_user_by_id,
    init_db,
    list_checks,
    list_reports,
    list_system_logs,
    list_users,
    log_action,
    log_check,
    update_report_status,
    update_user_password,
    update_user_profile,
    update_user_role,
    update_user_status,
)
from schemas.responses import (
    HealthResponse,
    TextPredictionResponse,
    VideoPredictionResponse,
)
from services.auth import (
    create_access_token,
    get_current_user,
    hash_password,
    require_admin,
    send_reset_email,
    verify_password,
)
from services.evidence_checker import fetch_live_headlines, verify_with_sources
from services.text_detector import TextDetectorService
from services.video_detector import CONFIG_PATH, VideoDetectorService, load_video_config

DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
MAX_VIDEO_BYTES = 50 * 1024 * 1024  # 50 MB upload cap
ALLOWED_VIDEO_EXTENSIONS = {".mp4", ".mov", ".avi", ".mkv", ".webm"}
DAILY_USER_QUOTA = 20  # UC-04 business rule (unlimited for admins)

text_service = TextDetectorService(device=DEVICE)
video_service = VideoDetectorService(device=DEVICE, num_frames=None)


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    text_service.load()
    video_service.load()
    yield


app = FastAPI(
    title="TruthLens AI — Multimodal Verification API",
    version="1.1.0",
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


def _client_ip(request: Request) -> str:
    return request.headers.get("x-forwarded-for", request.client.host if request.client else "unknown")


def _check_daily_quota(current_user: dict):
    if current_user.get("role") == "admin":
        return
    used = count_today_checks(current_user["id"])
    if used >= DAILY_USER_QUOTA:
        raise HTTPException(
            status_code=429,
            detail=f"Daily limit reached ({DAILY_USER_QUOTA}/day). Please try again tomorrow.",
        )


# --- Request Schemas ---

class TextRequest(BaseModel):
    text: str = Field(..., min_length=5, max_length=10000)


class SignupRequest(BaseModel):
    username: str = Field(..., min_length=2, max_length=50)
    email: str = Field(..., min_length=5, max_length=100)
    password: str = Field(..., min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: str
    password: str


class ForgotPasswordRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=100)


class ResetPasswordRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=100)
    token: str = Field(..., min_length=4, max_length=64)
    new_password: str = Field(..., min_length=8, max_length=128)


class ProfileUpdateRequest(BaseModel):
    username: str = Field(..., min_length=2, max_length=50)
    email: str = Field(..., min_length=5, max_length=100)


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(..., min_length=8, max_length=128)


class ReportCreateRequest(BaseModel):
    check_id: int
    report_type: str = Field(..., pattern="^(false_positive|false_negative|offensive|other)$")
    description: str = Field(default="", max_length=1000)


class FeedbackCreateRequest(BaseModel):
    check_id: int | None = None
    rating: int = Field(..., ge=1, le=5)
    comment: str = Field(default="", max_length=1000)


class AdminStatusUpdate(BaseModel):
    status: str = Field(..., pattern="^(active|suspended)$")


class AdminRoleUpdate(BaseModel):
    role: str = Field(..., pattern="^(user|admin)$")


class AdminReportUpdate(BaseModel):
    status: str = Field(..., pattern="^(pending|reviewed|resolved|rejected)$")


class ModelConfigUpdate(BaseModel):
    num_frames: int = Field(..., ge=5, le=30)
    face_ensemble_threshold: float = Field(..., ge=0.05, le=0.99)
    face_peak_threshold: float = Field(..., ge=0.05, le=0.99)
    scene_ensemble_threshold: float = Field(..., ge=0.05, le=0.99)
    scene_peak_threshold: float = Field(..., ge=0.05, le=0.99)
    blur_threshold: float = Field(..., ge=10.0, le=500.0)


# --- Public Routes ---

@app.get("/api/v1/health", response_model=HealthResponse)
def health():
    loaded = list(text_service.models.keys())
    if video_service.model is not None:
        loaded.append("efficientnet_b0_ffpp")
    if video_service.clip_model is not None:
        loaded.append("clip_aigc_detector")
    return HealthResponse(
        status="ok", version="1.1.0", device=DEVICE, loaded_models=loaded
    )


@app.get("/api/v1/headlines/live")
def live_headlines(limit: int = 20, refresh: bool = False):
    safe_limit = max(4, min(40, int(limit)))
    return {"items": fetch_live_headlines(limit=safe_limit, force_refresh=refresh)}


# --- Authentication, Profile & Password Reset ---

@app.post("/api/v1/auth/signup")
def signup(req: SignupRequest, request: Request):
    if get_user_by_email(req.email):
        raise HTTPException(status_code=409, detail="Email is already registered")
    user = create_user(req.username, req.email, hash_password(req.password))
    token = create_access_token(user["id"], user["email"], user["role"])
    log_action(user["id"], "user_signup", {"email": user["email"]}, _client_ip(request))
    return {"access_token": token, "token_type": "bearer", "user": user}


@app.post("/api/v1/auth/login")
def login(req: LoginRequest, request: Request):
    user = get_user_by_email(req.email)
    if not user or not verify_password(req.password, user["password_hash"]):
        log_action(None, "login_failed", {"email": req.email}, _client_ip(request), "warning")
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if user.get("status") != "active":
        raise HTTPException(status_code=403, detail="Account is suspended")
    token = create_access_token(user["id"], user["email"], user["role"])
    safe_user = {k: v for k, v in user.items() if k != "password_hash"}
    log_action(user["id"], "user_login", {"role": user["role"]}, _client_ip(request))
    return {"access_token": token, "token_type": "bearer", "user": safe_user}


@app.post("/api/v1/auth/forgot-password")
def forgot_password(req: ForgotPasswordRequest, request: Request):
    user = get_user_by_email(req.email)
    if not user:
        return {
            "message": "If an account exists for that email, a 6-digit reset code has been generated.",
            "email_sent": False,
        }

    code = create_password_reset_token(user["id"])
    email_sent = False
    try:
        email_sent = send_reset_email(user["email"], code)
    except Exception as exc:
        log_action(user["id"], "reset_email_error", str(exc), _client_ip(request), "error")

    log_action(
        user["id"],
        "password_reset_requested",
        {"email_sent": email_sent},
        _client_ip(request),
    )

    resp = {
        "message": (
            "A 6-digit reset code has been sent to your email (valid for 1 hour)."
            if email_sent
            else "Reset code generated (valid for 1 hour). Configure SMTP in .env to deliver via email."
        ),
        "email_sent": email_sent,
    }
    if not email_sent:
        resp["demo_reset_code"] = code
    return resp


@app.post("/api/v1/auth/reset-password")
def reset_password(req: ResetPasswordRequest, request: Request):
    user = consume_password_reset_token(req.email, req.token)
    if not user:
        raise HTTPException(status_code=400, detail="Invalid or expired reset code")
    update_user_password(user["id"], hash_password(req.new_password))
    log_action(user["id"], "password_reset_completed", {}, _client_ip(request))
    return {"message": "Password updated successfully. You can now log in."}


@app.get("/api/v1/auth/me")
def auth_me(current_user: dict = Depends(get_current_user)):
    used = count_today_checks(current_user["id"])
    return {
        **current_user,
        "daily_used": used,
        "daily_limit": None if current_user["role"] == "admin" else DAILY_USER_QUOTA,
    }


@app.put("/api/v1/auth/profile")
def update_profile(
    req: ProfileUpdateRequest,
    request: Request,
    current_user: dict = Depends(get_current_user),
):
    existing = get_user_by_email(req.email)
    if existing and existing["id"] != current_user["id"]:
        raise HTTPException(status_code=409, detail="That email is already in use")
    updated = update_user_profile(current_user["id"], req.username, req.email)
    log_action(current_user["id"], "profile_updated", {"email": updated["email"]}, _client_ip(request))
    return updated


@app.put("/api/v1/auth/change-password")
def change_password(
    req: ChangePasswordRequest,
    request: Request,
    current_user: dict = Depends(get_current_user),
):
    full_user = get_user_by_id(current_user["id"], include_hash=True)
    if not full_user or not verify_password(req.current_password, full_user["password_hash"]):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    update_user_password(current_user["id"], hash_password(req.new_password))
    log_action(current_user["id"], "password_changed", {}, _client_ip(request))
    return {"message": "Password changed successfully"}


# --- Protected Detection & Private History ---

@app.post("/api/v1/predict/text", response_model=TextPredictionResponse)
def predict_text(req: TextRequest, current_user: dict = Depends(get_current_user)):
    _check_daily_quota(current_user)
    try:
        t0 = time.perf_counter()
        res = text_service.predict(req.text)
        sources = verify_with_sources(req.text)
        elapsed_ms = int((time.perf_counter() - t0) * 1000)

        has_support = any(s["stance"] == "supporting" for s in sources)
        has_contradiction = any(s["stance"] == "contradicting" for s in sources)
        if res["verdict"] == "REAL" and (has_contradiction or not has_support):
            res["verdict"] = "UNVERIFIED"

        log_details = {**res, "sources": sources, "inference_time_ms": elapsed_ms}
        row_id, ts = log_check(
            "text",
            res["language"],
            req.text,
            res["verdict"],
            res["confidence"],
            res["model_used"],
            log_details,
            user_id=current_user["id"],
            inference_time_ms=elapsed_ms,
        )
        return TextPredictionResponse(id=row_id, sources=sources, timestamp=ts, **res)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/v1/predict/video", response_model=VideoPredictionResponse)
async def predict_video(
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user),
):
    _check_daily_quota(current_user)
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
            raise HTTPException(status_code=413, detail="Video exceeds the 50 MB upload limit.")

        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(content)
            tmp_path = tmp.name

        t0 = time.perf_counter()
        res = await run_in_threadpool(video_service.predict_video, tmp_path)
        elapsed_ms = int((time.perf_counter() - t0) * 1000)

        log_details = {
            k: v for k, v in res.items() if k not in ("face_heatmap", "scene_heatmap")
        }
        log_details["inference_time_ms"] = elapsed_ms
        row_id, ts = log_check(
            "video",
            None,
            file.filename or "uploaded_video.mp4",
            res["verdict"],
            res["confidence"],
            res["model_used"],
            log_details,
            user_id=current_user["id"],
            inference_time_ms=elapsed_ms,
        )
        return VideoPredictionResponse(id=row_id, sources=[], timestamp=ts, **res)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.remove(tmp_path)


@app.get("/api/v1/history")
def history(limit: int = 100, current_user: dict = Depends(get_current_user)):
    safe_limit = max(1, min(500, int(limit)))
    return {"items": list_checks(user_id=current_user["id"], limit=safe_limit)}


@app.get("/api/v1/history/{check_id}")
def history_detail(check_id: int, current_user: dict = Depends(get_current_user)):
    item = get_check_by_id(check_id, user_id=current_user["id"])
    if not item:
        raise HTTPException(status_code=404, detail="Verification record not found")
    return item


@app.delete("/api/v1/history/{check_id}")
def history_delete(check_id: int, current_user: dict = Depends(get_current_user)):
    if not delete_check(check_id, user_id=current_user["id"]):
        raise HTTPException(status_code=404, detail="Verification record not found")
    return {"deleted": True, "id": check_id}


@app.get("/api/v1/stats")
def stats(current_user: dict = Depends(get_current_user)):
    return get_stats(user_id=current_user["id"])


@app.get("/api/v1/analytics")
def analytics(days: int = 7, current_user: dict = Depends(get_current_user)):
    return get_analytics(user_id=current_user["id"], days=days)


# --- User Reports & Feedback (Diagram 7) ---

@app.post("/api/v1/reports")
def submit_report(
    req: ReportCreateRequest,
    request: Request,
    current_user: dict = Depends(get_current_user),
):
    check = get_check_by_id(req.check_id, user_id=current_user["id"])
    if not check:
        raise HTTPException(status_code=404, detail="Verification record not found")
    report = create_report(req.check_id, current_user["id"], req.report_type, req.description)
    log_action(
        current_user["id"],
        "report_submitted",
        {"check_id": req.check_id, "type": req.report_type},
        _client_ip(request),
    )
    return report


@app.post("/api/v1/feedback")
def submit_feedback(
    req: FeedbackCreateRequest,
    current_user: dict = Depends(get_current_user),
):
    return create_feedback(current_user["id"], req.rating, req.comment, req.check_id)


# --- Admin & System Management (UC-10 to UC-15) ---

@app.get("/api/v1/admin/users")
def admin_list_users(search: str = "", admin: dict = Depends(require_admin)):
    return {"items": list_users(search=search)}


@app.put("/api/v1/admin/users/{user_id}/status")
def admin_update_status(
    user_id: int,
    req: AdminStatusUpdate,
    request: Request,
    admin: dict = Depends(require_admin),
):
    if user_id == admin["id"]:
        raise HTTPException(status_code=400, detail="You cannot suspend your own admin account")
    if not update_user_status(user_id, req.status):
        raise HTTPException(status_code=404, detail="User not found")
    log_action(admin["id"], "admin_user_status", {"target_user_id": user_id, "status": req.status}, _client_ip(request))
    return {"updated": True, "user_id": user_id, "status": req.status}


@app.put("/api/v1/admin/users/{user_id}/role")
def admin_update_role(
    user_id: int,
    req: AdminRoleUpdate,
    request: Request,
    admin: dict = Depends(require_admin),
):
    if user_id == admin["id"] and req.role != "admin":
        raise HTTPException(status_code=400, detail="You cannot remove your own admin role")
    if not update_user_role(user_id, req.role):
        raise HTTPException(status_code=404, detail="User not found")
    log_action(admin["id"], "admin_user_role", {"target_user_id": user_id, "role": req.role}, _client_ip(request))
    return {"updated": True, "user_id": user_id, "role": req.role}


@app.delete("/api/v1/admin/users/{user_id}")
def admin_delete_user(
    user_id: int,
    request: Request,
    admin: dict = Depends(require_admin),
):
    if user_id == admin["id"]:
        raise HTTPException(status_code=400, detail="You cannot delete your own admin account")
    if not delete_user(user_id):
        raise HTTPException(status_code=404, detail="User not found")
    log_action(admin["id"], "admin_user_deleted", {"target_user_id": user_id}, _client_ip(request), "warning")
    return {"deleted": True, "user_id": user_id}


@app.get("/api/v1/admin/analytics")
def admin_analytics(days: int = 14, admin: dict = Depends(require_admin)):
    return get_system_analytics(days=days)


@app.get("/api/v1/admin/analytics/export")
def admin_export_csv(request: Request, admin: dict = Depends(require_admin)):
    csv_text = export_checks_csv()
    log_action(admin["id"], "admin_csv_export", {}, _client_ip(request))
    filename = f"truthlens_report_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}.csv"
    return PlainTextResponse(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.get("/api/v1/admin/config")
def admin_get_config(admin: dict = Depends(require_admin)):
    return load_video_config()


@app.put("/api/v1/admin/config")
def admin_update_config(
    req: ModelConfigUpdate,
    request: Request,
    admin: dict = Depends(require_admin),
):
    cfg = load_video_config()
    cfg.update(req.model_dump())
    CONFIG_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(CONFIG_PATH, "w", encoding="utf-8") as f:
        json.dump(cfg, f, indent=2)
    video_service.num_frames = cfg["num_frames"]
    log_action(admin["id"], "admin_config_updated", req.model_dump(), _client_ip(request))
    return cfg


@app.get("/api/v1/admin/reports")
def admin_list_reports(admin: dict = Depends(require_admin)):
    return {"items": list_reports()}


@app.put("/api/v1/admin/reports/{report_id}")
def admin_update_report(
    report_id: int,
    req: AdminReportUpdate,
    request: Request,
    admin: dict = Depends(require_admin),
):
    if not update_report_status(report_id, req.status):
        raise HTTPException(status_code=404, detail="Report not found")
    log_action(admin["id"], "admin_report_updated", {"report_id": report_id, "status": req.status}, _client_ip(request))
    return {"updated": True, "report_id": report_id, "status": req.status}


@app.get("/api/v1/admin/logs")
def admin_logs(limit: int = 100, admin: dict = Depends(require_admin)):
    return {"items": list_system_logs(limit=limit)}


@app.get("/api/v1/admin/backup")
def admin_backup_db(request: Request, admin: dict = Depends(require_admin)):
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=".db")
    tmp.close()
    with sqlite3.connect(DB_PATH) as src, sqlite3.connect(tmp.name) as dst:
        src.backup(dst)
    log_action(admin["id"], "admin_db_backup", {}, _client_ip(request))
    filename = f"truthlens_backup_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}.db"
    return FileResponse(
        path=tmp.name,
        media_type="application/octet-stream",
        filename=filename,
        background=BackgroundTask(os.remove, tmp.name),
    )