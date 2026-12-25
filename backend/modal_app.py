import sys
from pathlib import Path
import modal

APP_NAME = "truthlens-ai-backend"
BACKEND_DIR = Path(__file__).resolve().parent

app = modal.App(APP_NAME)

models_vol = modal.Volume.from_name("truthlens-models", create_if_missing=True, version=2)
data_vol = modal.Volume.from_name("truthlens-data", create_if_missing=True, version=2)

image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("libgl1", "libglib2.0-0")
    .pip_install(
        "fastapi[standard]",
        "python-multipart",
        "pydantic",
        "torch",
        "torchvision",
        "timm",
        "transformers",
        "opencv-python-headless",
        "Pillow",
        "numpy",
    )
    .run_commands("pip install --no-deps facenet-pytorch")
    .env(
        {
            "HF_HOME": "/data/hf_cache",
            "TRUTHLENS_DB_PATH": "/data/verification_history.db",
        }
    )
    .add_local_dir(
        BACKEND_DIR,
        remote_path="/app",
        ignore=[
            "models/**",
            "val_videos/**",
            ".venv/**",
            "**/__pycache__/**",
            "**/*.pyc",
            "*.db",
            "scripts/**",
        ],
    )
)


@app.function(
    image=image,
    gpu="T4",              # Fast GPU inference; remove this line for CPU-only
    cpu=2.0,
    memory=8192,           # 8 GB RAM for all 4 models
    timeout=300,
    scaledown_window=60,   # Sleeps 60s after idle to preserve free credits
    max_containers=1,      # Keeps SQLite single-writer safe
    volumes={
        "/app/models": models_vol,
        "/data": data_vol,
    },
)
@modal.concurrent(max_inputs=10)
@modal.asgi_app()
def fastapi_app():
    if "/app" not in sys.path:
        sys.path.insert(0, "/app")

    from main import app as web_app

    @web_app.middleware("http")
    async def commit_sqlite_after_writes(request, call_next):
        response = await call_next(request)
        if request.method in ("POST", "DELETE") and response.status_code < 400:
            try:
                data_vol.commit()
            except Exception:
                pass
        return response

    return web_app