"""
main.py — RT-ADS 파일 업로드·추론 FastAPI 서비스 (포트 8001)

실행:
  cd Backend/process_data
  python -m uvicorn main:app --port 8001 --reload
"""

import csv
import io
import json
import shutil
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote

from fastapi import FastAPI, File, UploadFile, BackgroundTasks, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse

# ── process_data 폴더를 import 경로에 추가 ───────────────────────
sys.path.insert(0, str(Path(__file__).parent))

import db
from inference import analyze_file, estimate_eta, get_models
from typing import Optional

# ── 업로드 저장 디렉터리 ─────────────────────────────────────────
UPLOAD_DIR = Path(__file__).parent.parent / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

ALLOWED_SUFFIXES = {".csv", ".xlsx", ".xls", ".parquet", ".zip"}

app = FastAPI(title="RT-ADS 분석 API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)


@app.on_event("startup")
def startup():
    db.init_db()
    # 모델을 앱 시작 시 미리 로드
    try:
        get_models()
        print("✅ 모델 로드 완료")
    except Exception as e:
        print(f"⚠️  모델 로드 실패: {e}")


# ── 백그라운드 추론 작업 ─────────────────────────────────────────
# /api/upload 가 즉시 응답을 반환한 뒤, FastAPI BackgroundTasks 가 이 함수를
# 별도로 실행한다. 즉 "업로드 요청 ↔ 실제 분석"이 비동기로 분리되어 있어,
# 프론트엔드는 분석이 끝날 때까지 GET /api/sessions/{id} 를 폴링하며 진행률을 본다.

def _run_analysis(session_id: int, file_path: Path, total_rows_est: int):
    # 초기 ETA(예상 소요 시간): 행 수 추정치를 처리 속도(약 3만 행/초)로 나눈 값.
    start_eta = max(3, total_rows_est // 30_000)
    start_time = time.time()

    # inference.analyze_file 이 단계별로 호출하는 진행률 콜백.
    #   pct: 0~100 진행률, eta: 무시(여기서 경과시간 기반으로 재계산)
    # 경과 시간과 현재 진행률로 남은 시간을 선형 추정해 DB에 기록 → 프론트가 폴링으로 읽음.
    def on_progress(pct: int, eta: int = 0):
        if pct > 0:
            elapsed = time.time() - start_time
            remaining = int(elapsed / pct * (100 - pct))   # (경과/진행률)×남은비율
        else:
            remaining = start_eta
        db.update_progress(session_id, pct, max(0, remaining))

    try:
        db.update_progress(session_id, 5, start_eta)         # 시작 표시(status→RUNNING)
        result = analyze_file(file_path, on_progress=on_progress)  # ← 핵심 추론(inference.py)
        db.save_results(session_id, result)                  # 완료 결과를 4개 테이블에 저장(status→DONE)
    except Exception as e:
        db.save_error(session_id, str(e))                    # 실패 시 status→ERROR + 메시지 기록


# ── 엔드포인트 ───────────────────────────────────────────────────

@app.post("/api/upload")
async def upload_file(background_tasks: BackgroundTasks, file: UploadFile = File(...)):
    """[POST /api/upload] 프론트 handleFileChange() 가 호출.

    요청 : multipart/form-data 의 'file' 필드 (csv/xlsx/parquet/zip)
    응답 : {session_id, filename, estimated_seconds}
    동작 : 파일을 uploads/ 에 저장 → 세션 생성 → 백그라운드 분석 예약 후 '즉시' 반환.
           (실제 분석은 _run_analysis 가 비동기로 수행 → 프론트는 session_id 로 폴링)
    """
    # 1) 확장자 화이트리스트 검증 (허용 외 형식은 400)
    suffix = Path(file.filename).suffix.lower()
    if suffix not in ALLOWED_SUFFIXES:
        raise HTTPException(
            status_code=400,
            detail=f"지원하지 않는 파일 형식입니다. 허용: {', '.join(ALLOWED_SUFFIXES)}",
        )

    # 2) 업로드 스트림을 디스크(uploads/)에 그대로 복사 저장
    save_path = UPLOAD_DIR / file.filename
    with open(save_path, "wb") as f:
        shutil.copyfileobj(file.file, f)

    # 3) 파일 크기로 ETA 추정 후 DB에 PENDING 세션 1건 생성 → session_id 확보
    file_size  = save_path.stat().st_size
    eta        = estimate_eta(save_path)
    session_id = db.create_session(file.filename, file_size, eta)

    # 행 수 추정 (ETA 계산용) — 평균 1행 ≈ 200바이트 가정
    estimated_rows = file_size // 200

    # 4) 무거운 추론은 백그라운드로 넘기고(논블로킹) 곧바로 응답.
    background_tasks.add_task(_run_analysis, session_id, save_path, estimated_rows)

    # 5) 프론트는 이 session_id 로 이후 진행률/결과를 조회한다.
    return JSONResponse({
        "session_id":        session_id,
        "filename":          file.filename,
        "estimated_seconds": eta,
    })


@app.get("/api/sessions/{session_id}")
def get_session(session_id: int):
    """[GET /api/sessions/{id}] 프론트 startPolling() 이 1.5초 주기로 호출.

    응답 : 세션 메타 + {status, progress(0~100), eta_seconds, ...}
    용도 : 진행률 바/ETA 갱신. status=='DONE' 이면 프론트가 /results 를 추가 호출한다.
    """
    s = db.get_session(session_id)
    if not s:
        raise HTTPException(status_code=404, detail="세션을 찾을 수 없습니다.")
    # JSON 직렬화 위해 datetime → 문자열 변환
    for key in ("created_at", "finished_at"):
        if s.get(key):
            s[key] = str(s[key])
    return JSONResponse(s)


@app.get("/api/sessions/{session_id}/results")
def get_results(session_id: int):
    """[GET /api/sessions/{id}/results] 분석 완료 시 프론트가 1회 호출(폴링/이력에서).

    응답 : {session, class_dist[], timeline[], confusion, metrics}
    제약 : status!='DONE' 이면 202 반환(아직 결과 없음). → 프론트는 폴링 계속.
    """
    s = db.get_session(session_id)
    if not s:
        raise HTTPException(status_code=404, detail="세션을 찾을 수 없습니다.")
    if s["status"] != "DONE":
        raise HTTPException(status_code=202, detail="분석이 아직 완료되지 않았습니다.")
    data = db.get_results(session_id)   # ← db.py 에서 4개 테이블을 조립해 반환
    # datetime → str
    for key in ("created_at", "finished_at"):
        if data.get("session", {}).get(key):
            data["session"][key] = str(data["session"][key])
    return JSONResponse(data)


@app.get("/api/sessions")
def list_sessions():
    """[GET /api/sessions] 프론트 '분석 이력' 탭 진입 시 호출. 최근 50건 요약 목록."""
    rows = db.get_all_sessions()
    for r in rows:
        for key in ("created_at", "finished_at"):
            if r.get(key):
                r[key] = str(r[key])
    return JSONResponse(rows)


@app.delete("/api/sessions/{session_id}")
def delete_session(session_id: int):
    s = db.get_session(session_id)
    if not s:
        raise HTTPException(status_code=404, detail="세션을 찾을 수 없습니다.")
    db.delete_session(session_id)
    return JSONResponse({"ok": True})


@app.get("/api/sessions/{session_id}/anomalies")
def get_anomalies(
    session_id: int,
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    attack_type: Optional[str] = Query(None),
):
    """[GET /api/sessions/{id}/anomalies] 프론트 loadAnomalies() 가 호출.

    쿼리 : limit(페이지 크기), offset(건너뛸 수), attack_type(유형 필터, 선택)
    응답 : {total, items[]} — 이상 패킷을 페이지 단위로 잘라 반환(목록이 클 수 있어 페이징).
    """
    s = db.get_session(session_id)
    if not s:
        raise HTTPException(status_code=404, detail="세션을 찾을 수 없습니다.")
    if s["status"] != "DONE":
        raise HTTPException(status_code=202, detail="분석이 아직 완료되지 않았습니다.")
    data = db.get_anomaly_packets(session_id, limit=limit, offset=offset, attack_type=attack_type)
    return JSONResponse(data)


# ── Export 엔드포인트 ────────────────────────────────────────────

def _check_done(session_id: int) -> dict:
    """세션 존재 + DONE 상태 공통 검증. 실패 시 HTTPException 발생."""
    s = db.get_session(session_id)
    if not s:
        raise HTTPException(status_code=404, detail="세션을 찾을 수 없습니다.")
    if s["status"] != "DONE":
        raise HTTPException(status_code=202, detail="분석이 아직 완료되지 않았습니다.")
    return s


def _content_disposition(filename: str) -> str:
    """한글 파일명을 RFC 5987 방식으로 인코딩한 Content-Disposition 헤더 값 반환."""
    ascii_name = filename.encode("ascii", errors="replace").decode()
    utf8_name = quote(filename, safe="")
    return f"attachment; filename=\"{ascii_name}\"; filename*=UTF-8''{utf8_name}"


def _build_export_payload(session_id: int, role: str, packet_limit: int = None) -> dict:
    """세 export 포맷이 공유하는 공통 페이로드를 조립한다.

    role == 'admin' 이면 성능지표·혼동행렬을 포함, 그 외에는 제외한다.
    packet_limit: None이면 전량 반환, 정수면 해당 건수만 반환 (PDF용).
    """
    data = db.get_results(session_id)

    # Top CAN ID는 SQL 집계로 계산 — 전량 로드 불필요
    top_can_ids_raw = db.get_top_can_ids(session_id, limit=10)
    top_can_ids = [
        {
            "can_id": r["can_id"],
            "count": r["count"],
            "dominant_attack": r.get("dominant_attack") or "-",
        }
        for r in top_can_ids_raw
    ]

    # 패킷: packet_limit 지정 시 해당 건수만, 아니면 전량
    if packet_limit is not None:
        packets = db.get_anomaly_packets(session_id, limit=packet_limit, offset=0)["items"]
    else:
        packets = db.get_all_anomaly_packets(session_id)

    sess = data.get("session") or {}
    total  = sess.get("total_frames") or 0
    attack = sess.get("attack_frames") or 0
    normal = sess.get("normal_frames") or 0

    # datetime → str
    for key in ("created_at", "finished_at"):
        if sess.get(key):
            sess[key] = str(sess[key])

    # 유형별 비율: pct_total = count/total*100, pct_attack = count/attack*100
    attack_types = ["DoS", "Fuzzy", "Gear", "RPM"]
    raw_dist = {r["label"]: r["count"] for r in (data.get("class_dist") or [])}
    class_dist_with_pct = []
    for label in attack_types:
        count = raw_dist.get(label, 0)
        pct_total  = round(count / total  * 100, 2) if total  > 0 else 0.0
        pct_attack = round(count / attack * 100, 2) if attack > 0 else 0.0
        class_dist_with_pct.append({
            "label": label,
            "count": count,
            "pct_of_total": pct_total,
            "pct_of_attack": pct_attack,
        })

    # 시간대별 공격 분포 (기존 timeline 재사용)
    timeline = data.get("timeline") or []

    payload = {
        "meta": {
            "filename": sess.get("filename", "-"),
            "session_id": session_id,
            "file_size_bytes": sess.get("file_size", 0),
            "created_at": sess.get("created_at", ""),
            "finished_at": sess.get("finished_at", ""),
            "mean_conf": sess.get("mean_conf") or 0.0,
        },
        "summary": {
            "total_frames": total,
            "normal_frames": normal,
            "attack_frames": attack,
            "detection_rate_pct": round(sess.get("detection_rate") or 0.0, 2),
        },
        "class_dist": class_dist_with_pct,
        "top_can_ids": top_can_ids,
        "timeline": timeline,
        "anomaly_packets": [
            {
                "timestamp_sec": p["timestamp_sec"],
                "can_id": p["can_id"],
                "attack_type": p["attack_type"],
                "source_file": Path(str(p["source_file"])).name,
            }
            for p in packets
        ],
    }

    if role == "admin":
        payload["metrics"]   = data.get("metrics")
        payload["confusion"] = data.get("confusion")

    return payload


@app.get("/api/sessions/{session_id}/export/csv")
def export_csv(session_id: int, role: str = Query("user")):
    """분석 요약 + 이상 패킷 목록을 섹션형 CSV로 다운로드.
    role=admin 이면 성능지표 섹션 추가.
    """
    _check_done(session_id)
    p = _build_export_payload(session_id, role)

    buf = io.StringIO()
    w = csv.writer(buf)

    # ① 메타
    w.writerow(["[분석 메타정보]"])
    w.writerow(["파일명", p["meta"]["filename"]])
    w.writerow(["세션 ID", p["meta"]["session_id"]])
    w.writerow(["파일 크기(bytes)", p["meta"]["file_size_bytes"]])
    w.writerow(["분석 시작", p["meta"]["created_at"]])
    w.writerow(["분석 완료", p["meta"]["finished_at"]])
    w.writerow(["평균 신뢰도", p["meta"]["mean_conf"]])
    w.writerow([])

    # ② 탐지 요약
    w.writerow(["[탐지 요약]"])
    w.writerow(["항목", "건수"])
    s = p["summary"]
    w.writerow(["전체 패킷", s["total_frames"]])
    w.writerow(["정상 패킷", s["normal_frames"]])
    w.writerow(["공격 패킷", s["attack_frames"]])
    w.writerow(["탐지율(%)", s["detection_rate_pct"]])
    w.writerow([])

    # ③ 공격 유형별 분포 (비율 포함)
    w.writerow(["[공격 유형별 분포]"])
    w.writerow(["공격 유형", "건수", "전체 대비(%)", "공격 중(%)"])
    for r in p["class_dist"]:
        w.writerow([r["label"], r["count"], r["pct_of_total"], r["pct_of_attack"]])
    w.writerow([])

    # ④ 공격 다수 CAN ID Top 10
    w.writerow(["[공격 다수 CAN ID Top 10]"])
    w.writerow(["CAN ID", "공격 건수", "주요 공격 유형"])
    for r in p["top_can_ids"]:
        w.writerow([r["can_id"], r["count"], r["dominant_attack"]])
    w.writerow([])

    # ⑤ 시간대별 공격 분포 (공격 발생 구간만)
    tl_attack = [t for t in p["timeline"] if t.get("attack_count", 0) > 0]
    if tl_attack:
        w.writerow(["[시간대별 공격 분포 (공격 발생 구간)]"])
        w.writerow(["시각(초)", "전체", "공격", "DoS", "Fuzzy", "Gear", "RPM"])
        for t in tl_attack:
            w.writerow([
                t.get("timestamp_sec", ""),
                t.get("total_count", ""),
                t.get("attack_count", ""),
                t.get("dos_count", t.get("dos", 0)),
                t.get("fuzzy_count", t.get("fuzzy", 0)),
                t.get("gear_count", t.get("gear", 0)),
                t.get("rpm_count", t.get("rpm", 0)),
            ])
        w.writerow([])

    # ⑥ 성능 지표 (admin 전용)
    if role == "admin" and p.get("metrics"):
        mt = p["metrics"]
        w.writerow(["[성능 지표 (관리자 전용)]"])
        for key, label in [("accuracy","정확도"), ("macro_f1","Macro F1"), ("fpr","FPR(오탐율)"), ("fnr","FNR(미탐율)")]:
            if key in mt:
                w.writerow([label, mt[key]])
        per_class = mt.get("per_class") or []
        if per_class:
            w.writerow([])
            w.writerow(["클래스", "Precision", "Recall", "F1"])
            for pc in per_class:
                w.writerow([pc.get("label",""), pc.get("precision",0), pc.get("recall",0), pc.get("f1",0)])
        w.writerow([])

    # ⑦ 이상 패킷 목록
    pkts = p["anomaly_packets"]
    w.writerow([f"[이상 패킷 목록 (전체 {len(pkts):,}건)]"])
    w.writerow(["시각(초)", "CAN ID", "공격 유형", "파일명"])
    for pkt in pkts:
        w.writerow([pkt["timestamp_sec"], pkt["can_id"], pkt["attack_type"], pkt["source_file"]])

    buf.seek(0)
    filename = f"report_session{session_id}.csv"
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": _content_disposition(filename)},
    )


@app.get("/api/sessions/{session_id}/export/json")
def export_json(session_id: int, role: str = Query("user")):
    """분석 요약 + 비율 + 이상 패킷 목록을 JSON으로 다운로드.
    role=admin 이면 성능지표·혼동행렬 포함.
    """
    _check_done(session_id)
    payload = _build_export_payload(session_id, role)
    content = json.dumps(payload, ensure_ascii=False, indent=2)
    filename = f"report_session{session_id}.json"
    return StreamingResponse(
        iter([content]),
        media_type="application/json; charset=utf-8",
        headers={"Content-Disposition": _content_disposition(filename)},
    )


@app.get("/api/sessions/{session_id}/export/report.pdf")
def export_pdf(session_id: int, role: str = Query("user")):
    """보안 분석 리포트를 PDF로 다운로드 (reportlab 필요).
    role=admin 이면 성능지표·혼동행렬 섹션 포함.
    """
    try:
        from reportlab.lib import colors
        from reportlab.lib.pagesizes import A4
        from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
        from reportlab.lib.units import mm
        from reportlab.platypus import (
            SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable
        )
        from reportlab.pdfbase import pdfmetrics
        from reportlab.pdfbase.ttfonts import TTFont
    except ImportError:
        raise HTTPException(
            status_code=501,
            detail="PDF 생성을 위해 'pip install reportlab'을 실행하세요.",
        )

    _check_done(session_id)
    # PDF는 이상 패킷 상위 100건만 — 전량 로드 불필요
    p = _build_export_payload(session_id, role, packet_limit=100)

    # 한글 폰트 등록 시도
    font_name = "Helvetica"
    for font_path in [
        "C:/Windows/Fonts/malgun.ttf",
        "C:/Windows/Fonts/NanumGothic.ttf",
        "/usr/share/fonts/truetype/nanum/NanumGothic.ttf",
    ]:
        if Path(font_path).exists():
            try:
                pdfmetrics.registerFont(TTFont("Korean", font_path))
                font_name = "Korean"
            except Exception:
                pass
            break

    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4,
                            leftMargin=20*mm, rightMargin=20*mm,
                            topMargin=20*mm, bottomMargin=20*mm)
    title_style = ParagraphStyle("title", fontName=font_name, fontSize=16, leading=20, spaceAfter=6)
    h2_style    = ParagraphStyle("h2",    fontName=font_name, fontSize=12, leading=16, spaceAfter=4,
                                 textColor=colors.HexColor("#002c5f"))
    body_style  = ParagraphStyle("body",  fontName=font_name, fontSize=9,  leading=13)

    def tbl(data_rows, col_widths, header_color=colors.HexColor("#002c5f")):
        return Table(data_rows, colWidths=col_widths, style=TableStyle([
            ("BACKGROUND",   (0, 0), (-1, 0), header_color),
            ("TEXTCOLOR",    (0, 0), (-1, 0), colors.white),
            ("FONTNAME",     (0, 0), (-1, -1), font_name),
            ("FONTSIZE",     (0, 0), (-1, 0), 9),
            ("FONTSIZE",     (0, 1), (-1, -1), 8),
            ("ROWBACKGROUNDS",(0, 1), (-1, -1), [colors.white, colors.HexColor("#f1f5f9")]),
            ("GRID",         (0, 0), (-1, -1), 0.3, colors.HexColor("#cbd5e1")),
            ("ALIGN",        (1, 1), (-1, -1), "CENTER"),
            ("TOPPADDING",   (0, 0), (-1, -1), 4),
            ("BOTTOMPADDING",(0, 0), (-1, -1), 4),
        ]))

    story = []
    sp = lambda n=6: Spacer(1, n*mm)

    # ① 헤더
    story.append(Paragraph("RT-ADS 보안 분석 리포트", title_style))
    story.append(HRFlowable(width="100%", thickness=1, color=colors.HexColor("#00aad2")))
    story.append(sp(4))
    m = p["meta"]
    story.append(Paragraph(
        f"파일명: {m['filename']}  |  세션 ID: {m['session_id']}  |"
        f"  분석 시작: {str(m['created_at'])[:19]}  |  완료: {str(m['finished_at'])[:19]}  |"
        f"  평균 신뢰도: {m['mean_conf']:.4f}",
        body_style,
    ))
    story.append(sp())

    # ② 탐지 요약
    story.append(Paragraph("탐지 요약", h2_style))
    s = p["summary"]
    story.append(tbl(
        [["항목", "건수"],
         ["전체 패킷",  f"{s['total_frames']:,}"],
         ["정상 패킷",  f"{s['normal_frames']:,}"],
         ["공격 패킷",  f"{s['attack_frames']:,}"],
         ["탐지율",     f"{s['detection_rate_pct']:.2f}%"]],
        [80*mm, 80*mm],
    ))
    story.append(sp())

    # ③ 공격 유형별 분포 (비율 포함)
    story.append(Paragraph("공격 유형별 분포", h2_style))
    cd_rows = [["공격 유형", "건수", "전체 대비(%)", "공격 중(%)"]]
    for r in p["class_dist"]:
        cd_rows.append([r["label"], f"{r['count']:,}", f"{r['pct_of_total']:.2f}%", f"{r['pct_of_attack']:.2f}%"])
    story.append(tbl(cd_rows, [40*mm, 40*mm, 40*mm, 40*mm]))
    story.append(sp())

    # ④ 공격 다수 CAN ID Top 10
    if p["top_can_ids"]:
        story.append(Paragraph("공격 다수 CAN ID Top 10", h2_style))
        cid_rows = [["CAN ID", "공격 건수", "주요 공격 유형"]]
        for r in p["top_can_ids"]:
            cid_rows.append([r["can_id"], f"{r['count']:,}", r["dominant_attack"]])
        story.append(tbl(cid_rows, [60*mm, 40*mm, 60*mm]))
        story.append(sp())

    # ⑤ 시간대별 공격 분포 (공격 발생 구간 상위 20개)
    tl_attack = sorted(
        [t for t in p["timeline"] if t.get("attack_count", 0) > 0],
        key=lambda x: x.get("attack_count", 0), reverse=True
    )[:20]
    if tl_attack:
        story.append(Paragraph("시간대별 공격 분포 (공격 집중 구간 상위 20개)", h2_style))
        tl_rows = [["시각(초)", "전체", "공격", "DoS", "Fuzzy", "Gear", "RPM"]]
        for t in sorted(tl_attack, key=lambda x: x.get("timestamp_sec", 0)):
            tl_rows.append([
                f"{t.get('timestamp_sec', 0):.1f}",
                str(t.get("total_count", "")),
                str(t.get("attack_count", "")),
                str(t.get("dos_count", t.get("dos", 0))),
                str(t.get("fuzzy_count", t.get("fuzzy", 0))),
                str(t.get("gear_count", t.get("gear", 0))),
                str(t.get("rpm_count", t.get("rpm", 0))),
            ])
        story.append(tbl(tl_rows, [22*mm, 20*mm, 20*mm, 20*mm, 20*mm, 20*mm, 20*mm]))
        story.append(sp())

    # ⑥ 성능 지표 (admin 전용)
    if role == "admin" and p.get("metrics"):
        mt = p["metrics"]
        story.append(Paragraph("성능 지표 (관리자 전용)", h2_style))
        mt_rows = [["지표", "값"]]
        for key, label in [("accuracy","정확도"), ("macro_f1","Macro F1"), ("fpr","FPR (오탐율)"), ("fnr","FNR (미탐율)")]:
            if key in mt:
                mt_rows.append([label, f"{mt[key]:.4f}"])
        story.append(tbl(mt_rows, [80*mm, 80*mm]))
        per_class = mt.get("per_class") or []
        if per_class:
            story.append(sp(3))
            pc_rows = [["클래스", "Precision", "Recall", "F1"]]
            for pc in per_class:
                pc_rows.append([pc.get("label",""), f"{pc.get('precision',0):.4f}",
                                 f"{pc.get('recall',0):.4f}", f"{pc.get('f1',0):.4f}"])
            story.append(tbl(pc_rows, [40*mm, 40*mm, 40*mm, 40*mm]))
        story.append(sp())

    # ⑦ 혼동행렬 (admin 전용)
    if role == "admin" and p.get("confusion") and p["confusion"].get("matrix"):
        cf = p["confusion"]
        story.append(Paragraph("혼동행렬 (관리자 전용)", h2_style))
        labels = cf.get("labels") or []
        matrix = cf.get("matrix") or []
        if labels and matrix:
            cm_rows = [["실제\\예측"] + labels]
            for lbl, row in zip(labels, matrix):
                cm_rows.append([lbl] + [str(v) for v in row])
            col_w = 160 / (len(labels) + 1)
            story.append(tbl(cm_rows, [col_w*mm] * (len(labels) + 1)))
        story.append(sp())

    # ⑧ 이상 패킷 목록 (상위 100건)
    pkts = p["anomaly_packets"]
    story.append(Paragraph(f"이상 패킷 목록 (상위 {min(100, len(pkts))}건 / 전체 {len(pkts):,}건)", h2_style))
    if pkts:
        pkt_rows = [["시각(초)", "CAN ID", "공격 유형", "파일명"]]
        for pkt in pkts[:100]:
            pkt_rows.append([
                f"{pkt['timestamp_sec']:.3f}",
                str(pkt["can_id"]),
                str(pkt["attack_type"]),
                str(pkt["source_file"]),
            ])
        story.append(tbl(pkt_rows, [25*mm, 30*mm, 30*mm, 75*mm]))
    else:
        story.append(Paragraph("이상 패킷이 없습니다.", body_style))

    doc.build(story)
    buf.seek(0)

    filename = f"report_session{session_id}.pdf"
    return StreamingResponse(
        buf,
        media_type="application/pdf",
        headers={"Content-Disposition": _content_disposition(filename)},
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8001, reload=False)
