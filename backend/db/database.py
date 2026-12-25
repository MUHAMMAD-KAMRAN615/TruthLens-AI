import os
import json
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = Path(os.getenv("TRUTHLENS_DB_PATH", str(BASE_DIR / "verification_history.db")))
DB_PATH.parent.mkdir(parents=True, exist_ok=True)

CANONICAL_VERDICTS = ("REAL", "FAKE", "SCENE_SUSPECTED_AI", "UNVERIFIED")


def _normalize_verdict(raw: Optional[str]) -> str:
    val = (raw or "").strip().upper()
    if val == "REAL":
        return "REAL"
    if val == "FAKE":
        return "FAKE"
    if val in ("SCENE_SUSPECTED_AI", "BACKGROUND_FAKE"):
        return "SCENE_SUSPECTED_AI"
    return "UNVERIFIED"


def init_db():
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS checks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                modality TEXT NOT NULL,
                language TEXT,
                input_preview TEXT,
                verdict TEXT NOT NULL,
                confidence REAL NOT NULL,
                model_used TEXT NOT NULL,
                details_json TEXT,
                created_at TEXT NOT NULL
            )
        """)


def log_check(modality, language, input_preview, verdict, confidence, model_used, details=None):
    ts = datetime.now(timezone.utc).isoformat()
    norm_verdict = _normalize_verdict(verdict)
    with sqlite3.connect(DB_PATH) as conn:
        cur = conn.execute(
            """INSERT INTO checks (
                   modality, language, input_preview, verdict,
                   confidence, model_used, details_json, created_at
               )
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                modality,
                language,
                (input_preview or "")[:200],
                norm_verdict,
                float(confidence or 0.0),
                model_used,
                json.dumps(details or {}),
                ts,
            ),
        )
        return cur.lastrowid, ts


def list_checks(limit: int = 100):
    with sqlite3.connect(DB_PATH) as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute(
            "SELECT * FROM checks ORDER BY id DESC LIMIT ?", (limit,)
        ).fetchall()
        items = []
        for r in rows:
            item = dict(r)
            item["verdict"] = _normalize_verdict(item.get("verdict"))
            items.append(item)
        return items


def get_check_by_id(check_id: int):
    with sqlite3.connect(DB_PATH) as conn:
        conn.row_factory = sqlite3.Row
        row = conn.execute(
            "SELECT * FROM checks WHERE id = ?", (check_id,)
        ).fetchone()
        if not row:
            return None
        item = dict(row)
        item["verdict"] = _normalize_verdict(item.get("verdict"))
        try:
            item["details"] = json.loads(item.get("details_json") or "{}")
        except json.JSONDecodeError:
            item["details"] = {}
        return item


def delete_check(check_id: int) -> bool:
    with sqlite3.connect(DB_PATH) as conn:
        cur = conn.execute("DELETE FROM checks WHERE id = ?", (check_id,))
        return cur.rowcount > 0


def get_stats():
    analytics = get_analytics(days=7)
    return {
        "total_checks": analytics["total_checks"],
        "by_verdict": analytics["by_verdict"],
        "by_modality": analytics["by_modality"],
    }


def get_analytics(days: int = 7):
    days = max(1, min(90, int(days)))
    by_verdict = {k: 0 for k in CANONICAL_VERDICTS}
    by_modality = {"text": 0, "video": 0}
    by_language = {"en": 0, "ur": 0, "video": 0}

    today_utc = datetime.now(timezone.utc).date()
    day_keys = [
        (today_utc - timedelta(days=offset)).isoformat()
        for offset in range(days - 1, -1, -1)
    ]
    daily_counts = {k: 0 for k in day_keys}

    with sqlite3.connect(DB_PATH) as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute(
            "SELECT modality, language, verdict, created_at FROM checks"
        ).fetchall()

    total = len(rows)
    for r in rows:
        verdict = _normalize_verdict(r["verdict"])
        by_verdict[verdict] += 1

        mod = (r["modality"] or "").strip().lower()
        if mod == "video":
            by_modality["video"] += 1
            by_language["video"] += 1
        else:
            by_modality["text"] += 1
            lang = (r["language"] or "en").strip().lower()
            if lang == "ur":
                by_language["ur"] += 1
            else:
                by_language["en"] += 1

        created = (r["created_at"] or "")[:10]
        if created in daily_counts:
            daily_counts[created] += 1

    daily_checks = []
    for iso_day in day_keys:
        dt = datetime.fromisoformat(iso_day)
        daily_checks.append(
            {
                "date": iso_day,
                "label": dt.strftime("%a"),
                "count": daily_counts[iso_day],
            }
        )

    return {
        "total_checks": total,
        "by_verdict": by_verdict,
        "by_modality": by_modality,
        "by_language": by_language,
        "daily_checks": daily_checks,
    }