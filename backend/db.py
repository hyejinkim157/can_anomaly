"""
db.py — PostgreSQL 세션·결과 저장 레이어
"""

from datetime import datetime, timezone
from pathlib import Path
import json

from sqlalchemy import (
    create_engine, text,
    Column, Integer, String, Float, DateTime, ForeignKey, Text
)
from sqlalchemy.orm import declarative_base, sessionmaker

# ── 연결 설정 (server.js와 동일한 test_db) ───────────────────────
DB_URL = "postgresql://postgres:1234@localhost:5432/test_db"

engine = create_engine(DB_URL, pool_pre_ping=True, future=True)
SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)
Base = declarative_base()


# ── ORM 모델 ─────────────────────────────────────────────────────

class AnalysisSession(Base):
    __tablename__ = "analysis_sessions"

    id            = Column(Integer, primary_key=True, autoincrement=True)
    filename      = Column(String(512))
    file_size     = Column(Integer)
    status        = Column(String(16), default="PENDING")   # PENDING/RUNNING/DONE/ERROR
    progress      = Column(Integer, default=0)              # 0~100
    eta_seconds   = Column(Integer, default=0)
    total_frames  = Column(Integer, default=0)
    normal_frames = Column(Integer, default=0)
    attack_frames = Column(Integer, default=0)
    detection_rate = Column(Float, default=0.0)
    mean_conf     = Column(Float, default=0.0)
    confusion_json = Column(Text, default="")   # 혼동행렬 {mode,labels,matrix,binary,labeled_frames}
    metrics_json   = Column(Text, default="")   # 지표 {accuracy,macro_f1,fpr,fnr,per_class[]}
    error_msg     = Column(Text, default="")
    created_at    = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    finished_at   = Column(DateTime, nullable=True)


class AnalysisClassDist(Base):
    __tablename__ = "analysis_class_dist"

    id         = Column(Integer, primary_key=True, autoincrement=True)
    session_id = Column(Integer, ForeignKey("analysis_sessions.id", ondelete="CASCADE"))
    label      = Column(String(32))   # Normal / DoS / Fuzzy / Gear / RPM
    count      = Column(Integer, default=0)


class AnalysisTimeline(Base):
    __tablename__ = "analysis_timeline"

    id            = Column(Integer, primary_key=True, autoincrement=True)
    session_id    = Column(Integer, ForeignKey("analysis_sessions.id", ondelete="CASCADE"))
    timestamp_sec = Column(Float)    # 파일 내 상대 시각 (초)
    attack_count  = Column(Integer, default=0)   # 공격 합계 (dos+fuzzy+gear+rpm)
    total_count   = Column(Integer, default=0)   # 해당 초 전체 패킷 수
    normal_count  = Column(Integer, default=0)
    dos_count     = Column(Integer, default=0)
    fuzzy_count   = Column(Integer, default=0)
    gear_count    = Column(Integer, default=0)   # 모델 class3 ForceNeutral
    rpm_count     = Column(Integer, default=0)


class AnalysisAnomalyPacket(Base):
    __tablename__ = "analysis_anomaly_packets"

    id            = Column(Integer, primary_key=True, autoincrement=True)
    session_id    = Column(Integer, ForeignKey("analysis_sessions.id", ondelete="CASCADE"))
    timestamp_sec = Column(Float)
    can_id        = Column(String(16))
    attack_type   = Column(String(32))
    source_file   = Column(String(512))


# 기존 DB 무중단 확장용 컬럼 정의 (PostgreSQL ADD COLUMN IF NOT EXISTS)
_MIGRATIONS = [
    "ALTER TABLE analysis_sessions ADD COLUMN IF NOT EXISTS confusion_json TEXT DEFAULT ''",
    "ALTER TABLE analysis_sessions ADD COLUMN IF NOT EXISTS metrics_json TEXT DEFAULT ''",
    "ALTER TABLE analysis_timeline ADD COLUMN IF NOT EXISTS total_count INTEGER DEFAULT 0",
    "ALTER TABLE analysis_timeline ADD COLUMN IF NOT EXISTS normal_count INTEGER DEFAULT 0",
    "ALTER TABLE analysis_timeline ADD COLUMN IF NOT EXISTS dos_count INTEGER DEFAULT 0",
    "ALTER TABLE analysis_timeline ADD COLUMN IF NOT EXISTS fuzzy_count INTEGER DEFAULT 0",
    "ALTER TABLE analysis_timeline ADD COLUMN IF NOT EXISTS gear_count INTEGER DEFAULT 0",
    "ALTER TABLE analysis_timeline ADD COLUMN IF NOT EXISTS rpm_count INTEGER DEFAULT 0",
    "CREATE INDEX IF NOT EXISTS ix_anomaly_session ON analysis_anomaly_packets(session_id, id)",
]


def init_db():
    """앱 시작 시 테이블 없으면 자동 생성하고, 신규 컬럼을 무중단 추가."""
    Base.metadata.create_all(bind=engine)
    with engine.begin() as conn:
        for stmt in _MIGRATIONS:
            try:
                conn.execute(text(stmt))
            except Exception as e:
                print(f"⚠️  마이그레이션 건너뜀: {stmt} ({e})")


# ── CRUD ─────────────────────────────────────────────────────────

def create_session(filename: str, file_size: int, eta_seconds: int) -> int:
    with SessionLocal() as db:
        s = AnalysisSession(
            filename=filename,
            file_size=file_size,
            status="PENDING",
            progress=0,
            eta_seconds=eta_seconds,
        )
        db.add(s)
        db.commit()
        db.refresh(s)
        return s.id


def update_progress(session_id: int, progress: int, eta_seconds: int):
    with SessionLocal() as db:
        db.execute(
            text("UPDATE analysis_sessions SET progress=:p, eta_seconds=:e, status='RUNNING' WHERE id=:id"),
            {"p": progress, "e": eta_seconds, "id": session_id},
        )
        db.commit()


def save_results(session_id: int, result: dict):
    """추론 완료 후 결과 전체를 저장."""
    with SessionLocal() as db:
        db.execute(
            text("""
                UPDATE analysis_sessions SET
                    status='DONE', progress=100, eta_seconds=0,
                    total_frames=:total, normal_frames=:normal, attack_frames=:attack,
                    detection_rate=:det, mean_conf=:conf,
                    confusion_json=:cm, metrics_json=:mt,
                    finished_at=:fin
                WHERE id=:id
            """),
            {
                "total":  result["total_frames"],
                "normal": result["normal_frames"],
                "attack": result["attack_frames"],
                "det":    result["detection_rate"],
                "conf":   result["mean_conf"],
                "cm":     json.dumps(result.get("confusion"), ensure_ascii=False),
                "mt":     json.dumps(result.get("metrics"), ensure_ascii=False),
                "fin":    datetime.now(timezone.utc),
                "id":     session_id,
            },
        )

        # 클래스 분포
        for label, count in result["class_dist"].items():
            db.add(AnalysisClassDist(session_id=session_id, label=label, count=int(count)))

        # 타임라인 (유형별)
        for point in result["timeline"]:
            db.add(AnalysisTimeline(
                session_id=session_id,
                timestamp_sec=float(point["timestamp_sec"]),
                attack_count=int(point.get("attack_count", 0)),
                total_count=int(point.get("total_count", 0)),
                normal_count=int(point.get("normal", 0)),
                dos_count=int(point.get("dos", 0)),
                fuzzy_count=int(point.get("fuzzy", 0)),
                gear_count=int(point.get("gear", 0)),
                rpm_count=int(point.get("rpm", 0)),
            ))

        # 이상 패킷 전량 (bulk insert)
        packets = result.get("anomaly_packets") or []
        if packets:
            db.bulk_insert_mappings(AnalysisAnomalyPacket, [
                {
                    "session_id":    session_id,
                    "timestamp_sec": float(p["timestamp_sec"]),
                    "can_id":        str(p["can_id"]),
                    "attack_type":   str(p["attack_type"]),
                    "source_file":   str(p["source_file"]),
                }
                for p in packets
            ])

        db.commit()


def save_error(session_id: int, msg: str):
    with SessionLocal() as db:
        db.execute(
            text("UPDATE analysis_sessions SET status='ERROR', error_msg=:m, finished_at=:f WHERE id=:id"),
            {"m": msg[:1000], "f": datetime.now(timezone.utc), "id": session_id},
        )
        db.commit()


def get_session(session_id: int) -> dict | None:
    with SessionLocal() as db:
        row = db.execute(
            text("SELECT * FROM analysis_sessions WHERE id=:id"),
            {"id": session_id},
        ).mappings().first()
        return dict(row) if row else None


def get_results(session_id: int) -> dict:
    with SessionLocal() as db:
        session = db.execute(
            text("SELECT * FROM analysis_sessions WHERE id=:id"),
            {"id": session_id},
        ).mappings().first()
        if not session:
            return {}

        class_dist = db.execute(
            text("SELECT label, count FROM analysis_class_dist WHERE session_id=:id ORDER BY label"),
            {"id": session_id},
        ).mappings().all()

        timeline = db.execute(
            text("""SELECT timestamp_sec, attack_count, total_count,
                           normal_count, dos_count, fuzzy_count, gear_count, rpm_count
                    FROM analysis_timeline WHERE session_id=:id ORDER BY timestamp_sec"""),
            {"id": session_id},
        ).mappings().all()

        sess = dict(session)

        def _parse(raw):
            if not raw:
                return None
            try:
                return json.loads(raw)
            except Exception:
                return None

        return {
            "session":    sess,
            "class_dist": [dict(r) for r in class_dist],
            "timeline":   [dict(r) for r in timeline],
            "confusion":  _parse(sess.get("confusion_json")),
            "metrics":    _parse(sess.get("metrics_json")),
        }


def get_all_sessions() -> list:
    with SessionLocal() as db:
        rows = db.execute(
            text("SELECT id, filename, file_size, status, progress, total_frames, attack_frames, detection_rate, created_at, finished_at FROM analysis_sessions ORDER BY id ASC LIMIT 50")
        ).mappings().all()
        return [dict(r) for r in rows]


def delete_session(session_id: int):
    with SessionLocal() as db:
        db.execute(text("DELETE FROM analysis_anomaly_packets WHERE session_id=:id"), {"id": session_id})
        db.execute(text("DELETE FROM analysis_sessions WHERE id=:id"), {"id": session_id})
        db.commit()


def get_all_anomaly_packets(session_id: int, attack_type: str = None) -> list:
    """리포트·CSV export용 — LIMIT 없이 전량 반환."""
    with SessionLocal() as db:
        where = "WHERE session_id=:sid"
        params: dict = {"sid": session_id}
        if attack_type:
            where += " AND attack_type=:at"
            params["at"] = attack_type
        rows = db.execute(
            text(f"""
                SELECT timestamp_sec, can_id, attack_type, source_file
                FROM analysis_anomaly_packets
                {where}
                ORDER BY id
            """),
            params,
        ).mappings().all()
        return [dict(r) for r in rows]


def get_top_can_ids(session_id: int, limit: int = 10) -> list:
    """공격 건수 상위 CAN ID를 SQL GROUP BY로 집계.
    전량 로드 없이 빠르게 계산 — PDF/리포트 요약용.
    """
    with SessionLocal() as db:
        rows = db.execute(
            text("""
                SELECT can_id,
                       COUNT(*) AS count,
                       mode() WITHIN GROUP (ORDER BY attack_type) AS dominant_attack
                FROM analysis_anomaly_packets
                WHERE session_id = :sid
                GROUP BY can_id
                ORDER BY count DESC
                LIMIT :lim
            """),
            {"sid": session_id, "lim": limit},
        ).mappings().all()
        return [dict(r) for r in rows]


def get_anomaly_packets(session_id: int, limit: int = 50, offset: int = 0, attack_type: str = None) -> dict:
    with SessionLocal() as db:
        where = "WHERE session_id=:sid"
        params: dict = {"sid": session_id, "limit": limit, "offset": offset}
        if attack_type:
            where += " AND attack_type=:at"
            params["at"] = attack_type

        total = db.execute(
            text(f"SELECT COUNT(*) FROM analysis_anomaly_packets {where}"),
            params,
        ).scalar()

        rows = db.execute(
            text(f"""
                SELECT timestamp_sec, can_id, attack_type, source_file
                FROM analysis_anomaly_packets
                {where}
                ORDER BY id
                LIMIT :limit OFFSET :offset
            """),
            params,
        ).mappings().all()

        return {"total": int(total or 0), "items": [dict(r) for r in rows]}
