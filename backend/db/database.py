import csv
import io
import json
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = BASE_DIR / "verification_history.db"
CANONICAL_VERDICTS = ("REAL", "FAKE", "SCENE_SUSPECTED_AI", "UNVERIFIED")


def _normalize_verdict(raw: str | None) -> str:
    val = (raw or "").strip().upper()
    if val in ("REAL", "FAKE"):
        return val
    if val in ("SCENE_SUSPECTED_AI", "BACKGROUND_FAKE"):
        return "SCENE_SUSPECTED_AI"
    return "UNVERIFIED"


def init_db():
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'user',
                status TEXT NOT NULL DEFAULT 'active',
                created_at TEXT NOT NULL
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS checks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                modality TEXT NOT NULL,
                language TEXT,
                input_preview TEXT,
                verdict TEXT NOT NULL,
                confidence REAL NOT NULL,
                model_used TEXT NOT NULL,
                inference_time_ms INTEGER DEFAULT 0,
                details_json TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS password_resets (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                token TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                used INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS reports (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                check_id INTEGER NOT NULL,
                user_id INTEGER NOT NULL,
                report_type TEXT NOT NULL,
                description TEXT,
                status TEXT NOT NULL DEFAULT 'pending',
                created_at TEXT NOT NULL,
                FOREIGN KEY (check_id) REFERENCES checks(id) ON DELETE CASCADE,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS feedback (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                check_id INTEGER,
                rating INTEGER NOT NULL,
                comment TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS system_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                action TEXT NOT NULL,
                details TEXT,
                ip_address TEXT,
                severity TEXT NOT NULL DEFAULT 'info',
                created_at TEXT NOT NULL
            )
        """)

        # Safe column migrations for existing databases
        cols = [r[1] for r in conn.execute("PRAGMA table_info(checks)").fetchall()]
        if "user_id" not in cols:
            conn.execute("ALTER TABLE checks ADD COLUMN user_id INTEGER")
        if "inference_time_ms" not in cols:
            conn.execute("ALTER TABLE checks ADD COLUMN inference_time_ms INTEGER DEFAULT 0")


# --- Audit Logging ---

def log_action(
    user_id: int | None,
    action: str,
    details: dict | str | None = None,
    ip_address: str = "unknown",
    severity: str = "info",
):
    ts = datetime.now(timezone.utc).isoformat()
    details_str = json.dumps(details) if isinstance(details, dict) else (details or "")
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute(
            """INSERT INTO system_logs (user_id, action, details, ip_address, severity, created_at)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (user_id, action, details_str, ip_address, severity, ts),
        )


def list_system_logs(limit: int = 100):
    with sqlite3.connect(DB_PATH) as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute(
            """SELECT l.*, u.email AS user_email
               FROM system_logs l
               LEFT JOIN users u ON u.id = l.user_id
               ORDER BY l.id DESC LIMIT ?""",
            (limit,),
        ).fetchall()
        return [dict(r) for r in rows]


# --- User & Profile Helpers ---

def create_user(username: str, email: str, password_hash: str, role: str = "user"):
    ts = datetime.now(timezone.utc).isoformat()
    with sqlite3.connect(DB_PATH) as conn:
        cur = conn.execute(
            """INSERT INTO users (username, email, password_hash, role, status, created_at)
               VALUES (?, ?, ?, ?, 'active', ?)""",
            (username.strip(), email.strip().lower(), password_hash, role, ts),
        )
        return {
            "id": cur.lastrowid,
            "username": username.strip(),
            "email": email.strip().lower(),
            "role": role,
            "status": "active",
            "created_at": ts,
        }


def get_user_by_email(email: str):
    with sqlite3.connect(DB_PATH) as conn:
        conn.row_factory = sqlite3.Row
        row = conn.execute(
            "SELECT * FROM users WHERE email = ?", (email.strip().lower(),)
        ).fetchone()
        return dict(row) if row else None


def get_user_by_id(user_id: int, include_hash: bool = False):
    cols = "*" if include_hash else "id, username, email, role, status, created_at"
    with sqlite3.connect(DB_PATH) as conn:
        conn.row_factory = sqlite3.Row
        row = conn.execute(
            f"SELECT {cols} FROM users WHERE id = ?", (user_id,)
        ).fetchone()
        return dict(row) if row else None


def update_user_profile(user_id: int, username: str, email: str):
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute(
            "UPDATE users SET username = ?, email = ? WHERE id = ?",
            (username.strip(), email.strip().lower(), user_id),
        )
    return get_user_by_id(user_id)


def update_user_password(user_id: int, new_password_hash: str):
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute(
            "UPDATE users SET password_hash = ? WHERE id = ?",
            (new_password_hash, user_id),
        )


# --- Password Reset (1-Hour Expiry Code) ---

def create_password_reset_token(user_id: int) -> str:
    code = f"{secrets.randbelow(1_000_000):06d}"
    now = datetime.now(timezone.utc)
    expires = now + timedelta(hours=1)
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute(
            "UPDATE password_resets SET used = 1 WHERE user_id = ? AND used = 0",
            (user_id,),
        )
        conn.execute(
            """INSERT INTO password_resets (user_id, token, expires_at, used, created_at)
               VALUES (?, ?, ?, 0, ?)""",
            (user_id, code, expires.isoformat(), now.isoformat()),
        )
    return code


def consume_password_reset_token(email: str, token: str):
    user = get_user_by_email(email)
    if not user:
        return None
    now_iso = datetime.now(timezone.utc).isoformat()
    with sqlite3.connect(DB_PATH) as conn:
        conn.row_factory = sqlite3.Row
        row = conn.execute(
            """SELECT id, expires_at FROM password_resets
               WHERE user_id = ? AND token = ? AND used = 0
               ORDER BY id DESC LIMIT 1""",
            (user["id"], token.strip()),
        ).fetchone()
        if not row or row["expires_at"] < now_iso:
            return None
        conn.execute("UPDATE password_resets SET used = 1 WHERE id = ?", (row["id"],))
    return user


# --- Admin User Management ---

def list_users(search: str = "", limit: int = 200):
    with sqlite3.connect(DB_PATH) as conn:
        conn.row_factory = sqlite3.Row
        q = f"%{search.strip().lower()}%"
        rows = conn.execute(
            """SELECT u.id, u.username, u.email, u.role, u.status, u.created_at,
                      COUNT(c.id) AS total_submissions
               FROM users u
               LEFT JOIN checks c ON c.user_id = u.id
               WHERE (? = '%%' OR LOWER(u.username) LIKE ? OR LOWER(u.email) LIKE ?)
               GROUP BY u.id
               ORDER BY u.id DESC
               LIMIT ?""",
            (q, q, q, limit),
        ).fetchall()
        return [dict(r) for r in rows]


def update_user_status(user_id: int, status: str) -> bool:
    with sqlite3.connect(DB_PATH) as conn:
        cur = conn.execute("UPDATE users SET status = ? WHERE id = ?", (status, user_id))
        return cur.rowcount > 0


def update_user_role(user_id: int, role: str) -> bool:
    with sqlite3.connect(DB_PATH) as conn:
        cur = conn.execute("UPDATE users SET role = ? WHERE id = ?", (role, user_id))
        return cur.rowcount > 0


def delete_user(user_id: int) -> bool:
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute("PRAGMA foreign_keys = ON")
        cur = conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
        return cur.rowcount > 0


# --- Per-User Checks & Quota ---

def count_today_checks(user_id: int) -> int:
    today_prefix = datetime.now(timezone.utc).date().isoformat()
    with sqlite3.connect(DB_PATH) as conn:
        row = conn.execute(
            "SELECT COUNT(*) FROM checks WHERE user_id = ? AND created_at LIKE ?",
            (user_id, f"{today_prefix}%"),
        ).fetchone()
        return int(row[0] if row else 0)


def log_check(
    modality,
    language,
    input_preview,
    verdict,
    confidence,
    model_used,
    details=None,
    user_id=None,
    inference_time_ms: int = 0,
):
    ts = datetime.now(timezone.utc).isoformat()
    norm_verdict = _normalize_verdict(verdict)
    with sqlite3.connect(DB_PATH) as conn:
        cur = conn.execute(
            """INSERT INTO checks
               (user_id, modality, language, input_preview, verdict, confidence, model_used, inference_time_ms, details_json, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                user_id,
                modality,
                language,
                (input_preview or "")[:200],
                norm_verdict,
                float(confidence or 0.0),
                model_used,
                int(inference_time_ms or 0),
                json.dumps(details or {}),
                ts,
            ),
        )
        return cur.lastrowid, ts


def list_checks(user_id: int, limit: int = 100):
    with sqlite3.connect(DB_PATH) as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute(
            "SELECT * FROM checks WHERE user_id = ? ORDER BY id DESC LIMIT ?",
            (user_id, limit),
        ).fetchall()
        items = []
        for r in rows:
            item = dict(r)
            item["verdict"] = _normalize_verdict(item.get("verdict"))
            items.append(item)
        return items


def get_check_by_id(check_id: int, user_id: int):
    with sqlite3.connect(DB_PATH) as conn:
        conn.row_factory = sqlite3.Row
        row = conn.execute(
            "SELECT * FROM checks WHERE id = ? AND user_id = ?",
            (check_id, user_id),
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


def delete_check(check_id: int, user_id: int) -> bool:
    with sqlite3.connect(DB_PATH) as conn:
        cur = conn.execute(
            "DELETE FROM checks WHERE id = ? AND user_id = ?",
            (check_id, user_id),
        )
        return cur.rowcount > 0


def get_stats(user_id: int):
    analytics = get_analytics(user_id=user_id, days=7)
    return {
        "total_checks": analytics["total_checks"],
        "by_verdict": analytics["by_verdict"],
        "by_modality": analytics["by_modality"],
    }


def _aggregate_analytics(rows, days: int):
    by_verdict = {k: 0 for k in CANONICAL_VERDICTS}
    by_modality = {"text": 0, "video": 0}
    by_language = {"en": 0, "ur": 0, "video": 0}
    text_times, video_times = [], []

    today_utc = datetime.now(timezone.utc).date()
    day_keys = [
        (today_utc - timedelta(days=offset)).isoformat()
        for offset in range(days - 1, -1, -1)
    ]
    daily_counts = {k: 0 for k in day_keys}

    for r in rows:
        by_verdict[_normalize_verdict(r["verdict"])] += 1
        mod = (r["modality"] or "").strip().lower()
        t_ms = r["inference_time_ms"] or 0
        if mod == "video":
            by_modality["video"] += 1
            by_language["video"] += 1
            if t_ms > 0:
                video_times.append(t_ms)
        else:
            by_modality["text"] += 1
            lang = (r["language"] or "en").strip().lower()
            by_language["ur" if lang == "ur" else "en"] += 1
            if t_ms > 0:
                text_times.append(t_ms)

        created = (r["created_at"] or "")[:10]
        if created in daily_counts:
            daily_counts[created] += 1

    daily_checks = [
        {
            "date": iso_day,
            "label": datetime.fromisoformat(iso_day).strftime("%a"),
            "count": daily_counts[iso_day],
        }
        for iso_day in day_keys
    ]

    return {
        "total_checks": len(rows),
        "by_verdict": by_verdict,
        "by_modality": by_modality,
        "by_language": by_language,
        "daily_checks": daily_checks,
        "avg_text_inference_ms": round(sum(text_times) / len(text_times)) if text_times else 0,
        "avg_video_inference_ms": round(sum(video_times) / len(video_times)) if video_times else 0,
    }


def get_analytics(user_id: int, days: int = 7):
    days = max(1, min(90, int(days)))
    with sqlite3.connect(DB_PATH) as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute(
            "SELECT modality, language, verdict, inference_time_ms, created_at FROM checks WHERE user_id = ?",
            (user_id,),
        ).fetchall()
    return _aggregate_analytics(rows, days)


def get_system_analytics(days: int = 14):
    days = max(1, min(90, int(days)))
    with sqlite3.connect(DB_PATH) as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute(
            "SELECT modality, language, verdict, inference_time_ms, created_at FROM checks"
        ).fetchall()
        total_users = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        active_users = conn.execute("SELECT COUNT(*) FROM users WHERE status = 'active'").fetchone()[0]
        suspended_users = conn.execute("SELECT COUNT(*) FROM users WHERE status != 'active'").fetchone()[0]
        pending_reports = conn.execute("SELECT COUNT(*) FROM reports WHERE status = 'pending'").fetchone()[0]
        avg_rating_row = conn.execute("SELECT AVG(rating), COUNT(*) FROM feedback").fetchone()

    data = _aggregate_analytics(rows, days)
    data.update({
        "total_users": total_users,
        "active_users": active_users,
        "suspended_users": suspended_users,
        "pending_reports": pending_reports,
        "avg_feedback_rating": round(float(avg_rating_row[0]), 2) if avg_rating_row[0] else 0.0,
        "total_feedback": int(avg_rating_row[1] or 0),
    })
    return data


def export_checks_csv() -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "id", "user_email", "modality", "language", "verdict",
        "confidence", "model_used", "inference_time_ms", "input_preview", "created_at"
    ])
    with sqlite3.connect(DB_PATH) as conn:
        rows = conn.execute(
            """SELECT c.id, COALESCE(u.email, 'anonymous'), c.modality, c.language,
                      c.verdict, c.confidence, c.model_used, c.inference_time_ms,
                      c.input_preview, c.created_at
               FROM checks c
               LEFT JOIN users u ON u.id = c.user_id
               ORDER BY c.id DESC"""
        ).fetchall()
    for r in rows:
        writer.writerow(r)
    return buf.getvalue()


# --- Reports & Feedback ---

def create_report(check_id: int, user_id: int, report_type: str, description: str):
    ts = datetime.now(timezone.utc).isoformat()
    with sqlite3.connect(DB_PATH) as conn:
        cur = conn.execute(
            """INSERT INTO reports (check_id, user_id, report_type, description, status, created_at)
               VALUES (?, ?, ?, ?, 'pending', ?)""",
            (check_id, user_id, report_type, (description or "").strip(), ts),
        )
        return {"id": cur.lastrowid, "status": "pending", "created_at": ts}


def list_reports(limit: int = 100):
    with sqlite3.connect(DB_PATH) as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute(
            """SELECT r.*, u.email AS user_email, u.username AS user_name,
                      c.modality, c.verdict, c.confidence, c.input_preview
               FROM reports r
               JOIN users u ON u.id = r.user_id
               LEFT JOIN checks c ON c.id = r.check_id
               ORDER BY r.id DESC LIMIT ?""",
            (limit,),
        ).fetchall()
        return [dict(r) for r in rows]


def update_report_status(report_id: int, status: str) -> bool:
    with sqlite3.connect(DB_PATH) as conn:
        cur = conn.execute("UPDATE reports SET status = ? WHERE id = ?", (status, report_id))
        return cur.rowcount > 0


def create_feedback(user_id: int, rating: int, comment: str = "", check_id: int | None = None):
    ts = datetime.now(timezone.utc).isoformat()
    with sqlite3.connect(DB_PATH) as conn:
        cur = conn.execute(
            """INSERT INTO feedback (user_id, check_id, rating, comment, created_at)
               VALUES (?, ?, ?, ?, ?)""",
            (user_id, check_id, int(rating), (comment or "").strip(), ts),
        )
        return {"id": cur.lastrowid, "rating": int(rating), "created_at": ts}