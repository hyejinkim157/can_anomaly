"""
inference.py — 업로드 파일 → 피처 추출 → 앙상블 추론 → 결과 집계
지원 포맷: .csv / .xlsx / .parquet / .zip(내부 파일 재귀 처리)
라벨 컬럼: attack(0/1), label(0~4), Flag(R/T) 또는 없음 모두 허용
클래스: 0=Normal 1=DoS 2=Fuzzy 3=Gear 4=RPM
"""

import pickle
import tempfile
import zipfile
from pathlib import Path
from typing import Callable, Optional

import numpy as np
import pandas as pd
import torch
from torch.utils.data import DataLoader, Dataset

from can_features import (
    FEATURE_COLS, LABEL_NAMES, N_CLASSES,
    add_features, parse_hex_str, hex_byte_to_int,
    BYTE_COLS,
)
from can_models import CANAttackLSTM

# ── 경로 ─────────────────────────────────────────────────────────
BASE_DIR  = Path(__file__).parent
MODEL_DIR = BASE_DIR / "models"

BATCH_SIZE   = 2048
# rows당 처리 시간 추정치 (초) — ETA 계산용
ROWS_PER_SEC = 30_000


# ── 모델 전역 캐시 (앱 시작 시 1회 로드) ─────────────────────────
_cache: dict = {}


def get_models():
    if _cache:
        return _cache["xgb"], _cache["lstm"], _cache["scaler"], _cache["cfg"]

    import xgboost as xgb

    with open(MODEL_DIR / "model_config.pkl", "rb") as f:
        cfg = pickle.load(f)
    with open(MODEL_DIR / "scaler.pkl", "rb") as f:
        scaler = pickle.load(f)

    xgb_model = xgb.XGBClassifier()
    xgb_model.load_model(str(MODEL_DIR / "xgb_model.json"))

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    lstm_model = CANAttackLSTM(
        cfg["n_features"], cfg["hidden"], cfg["n_layers"],
        cfg["n_classes"], cfg["dropout"],
    )
    lstm_model.load_state_dict(
        torch.load(str(MODEL_DIR / "lstm_model.pth"), map_location=device)
    )
    lstm_model.to(device).eval()

    _cache["xgb"]    = xgb_model
    _cache["lstm"]   = lstm_model
    _cache["scaler"] = scaler
    _cache["cfg"]    = cfg
    return xgb_model, lstm_model, scaler, cfg


# ── LSTM 추론 ─────────────────────────────────────────────────────

class _SeqDataset(Dataset):
    def __init__(self, X, window):
        self.X = torch.tensor(X, dtype=torch.float32)
        self.w = window

    def __len__(self):
        return max(0, len(self.X) - self.w + 1)

    def __getitem__(self, idx):
        return self.X[idx: idx + self.w]


def _lstm_predict_proba(model, scaler, X, window_size, on_progress=None):
    device = next(model.parameters()).device
    X_s = scaler.transform(X).astype(np.float32)
    ds  = _SeqDataset(X_s, window_size)
    dl  = DataLoader(ds, batch_size=BATCH_SIZE, shuffle=False, num_workers=0)

    probs_list = []
    total_batches = len(dl)
    with torch.no_grad():
        for batch_idx, xb in enumerate(dl):
            logits = model(xb.to(device))
            probs_list.append(torch.softmax(logits, dim=1).cpu().numpy())
            if on_progress and total_batches > 0:
                on_progress(int((batch_idx + 1) / total_batches * 100))

    if not probs_list:
        return np.full((len(X), N_CLASSES), 1.0 / N_CLASSES, dtype=np.float32)

    probs_seq = np.concatenate(probs_list, axis=0)
    pad = np.tile(probs_seq[0], (window_size - 1, 1))
    return np.concatenate([pad, probs_seq], axis=0)


def _ensemble_predict(xgb_model, lstm_model, scaler, X, xgb_w, lstm_w, window_size, on_progress=None):
    n = len(X)
    # XGBoost 청크 추론 (전체 진행률의 0→40%)
    chunk = max(10_000, n // 20)
    xgb_parts = []
    for i in range(0, n, chunk):
        xgb_parts.append(xgb_model.predict_proba(X[i:i + chunk]))
        if on_progress:
            on_progress(min(40, int((i + chunk) / n * 40)))
    xgb_proba = np.concatenate(xgb_parts, axis=0)

    # LSTM 추론 (전체 진행률의 40→100%)
    def _lstm_prog(sub_pct):
        if on_progress:
            on_progress(40 + int(sub_pct * 0.6))

    lstm_proba = _lstm_predict_proba(lstm_model, scaler, X, window_size, on_progress=_lstm_prog)
    ens_proba  = xgb_w * xgb_proba + lstm_w * lstm_proba
    return ens_proba.argmax(axis=1), ens_proba.max(axis=1)


# ── 라벨 표시명 / 혼동행렬·지표 계산 ─────────────────────────────
# 모델 내부 class 3 = ForceNeutral(gear 스푸핑) → 화면 표시는 "Gear"
_DISPLAY_LABEL = {"ForceNeutral": "Gear"}


def _display_label(name: str) -> str:
    return _DISPLAY_LABEL.get(name, name)


def _compute_confusion(y_true, y_pred, label_names: list) -> tuple[dict, dict]:
    """
    y_true: None | np.ndarray(0~N-1 완전라벨, 또는 0/-1 이진라벨; -1=공격(클래스불명))
    반환: (confusion, metrics)
      confusion = {mode, labels, matrix(5x5|None), binary{tn,fp,fn,tp}, labeled_frames}
      metrics   = {accuracy, macro_f1, fpr, fnr, per_class[]}
    라벨이 없으면 mode='none' 이고 행렬/지표는 비어 있음.
    """
    n = len(label_names)
    disp = [_display_label(x) for x in label_names]

    if y_true is None:
        return ({"mode": "none", "labels": disp, "matrix": None,
                 "binary": None, "labeled_frames": 0},
                {"accuracy": None, "macro_f1": None, "fpr": None,
                 "fnr": None, "per_class": []})

    y_true = np.asarray(y_true).astype(int)
    y_pred = np.asarray(y_pred).astype(int)

    # mode 판정: -1(공격 클래스불명)이 하나라도 있으면 이진, 아니면 완전라벨
    mode = "binary" if (y_true == -1).any() else "full"

    # 2x2 (정상 vs 공격) — 두 모드 공통
    true_atk = (y_true != 0).astype(int)   # -1 또는 1~4 → 공격
    pred_atk = (y_pred > 0).astype(int)
    tn = int(((true_atk == 0) & (pred_atk == 0)).sum())
    fp = int(((true_atk == 0) & (pred_atk == 1)).sum())
    fn = int(((true_atk == 1) & (pred_atk == 0)).sum())
    tp = int(((true_atk == 1) & (pred_atk == 1)).sum())
    binary = {"tn": tn, "fp": fp, "fn": fn, "tp": tp}

    fpr = round(fp / (fp + tn) * 100, 3) if (fp + tn) > 0 else 0.0
    fnr = round(fn / (fn + tp) * 100, 3) if (fn + tp) > 0 else 0.0

    matrix = None
    per_class: list = []
    accuracy = None
    macro_f1 = None

    if mode == "full":
        mask = y_true >= 0
        yt = np.clip(y_true[mask], 0, n - 1)
        yp = np.clip(y_pred[mask], 0, n - 1)
        m = np.bincount(yt * n + yp, minlength=n * n).reshape(n, n)
        matrix = m.tolist()

        total   = int(m.sum())
        correct = int(np.trace(m))
        accuracy = round(correct / total, 4) if total > 0 else 0.0

        f1s = []
        for k in range(n):
            tp_k = int(m[k, k])
            fp_k = int(m[:, k].sum() - tp_k)
            fn_k = int(m[k, :].sum() - tp_k)
            prec = tp_k / (tp_k + fp_k) if (tp_k + fp_k) > 0 else 0.0
            rec  = tp_k / (tp_k + fn_k) if (tp_k + fn_k) > 0 else 0.0
            f1   = 2 * prec * rec / (prec + rec) if (prec + rec) > 0 else 0.0
            support = int(m[k, :].sum())
            per_class.append({
                "label": disp[k],
                "precision": round(prec, 4),
                "recall": round(rec, 4),
                "f1": round(f1, 4),
                "support": support,
            })
            if support > 0:
                f1s.append(f1)
        macro_f1 = round(float(np.mean(f1s)), 4) if f1s else 0.0

    labeled_frames = int((y_true >= 0).sum()) if mode == "full" else int(len(y_true))

    confusion = {
        "mode": mode,
        "labels": disp,
        "matrix": matrix,
        "binary": binary,
        "labeled_frames": labeled_frames,
    }
    metrics = {
        "accuracy": accuracy,
        "macro_f1": macro_f1,
        "fpr": fpr,
        "fnr": fnr,
        "per_class": per_class,
    }
    return confusion, metrics


# ── 파일 읽기 ─────────────────────────────────────────────────────

def _read_file(path: Path) -> pd.DataFrame:
    ext = path.suffix.lower()
    if ext == ".csv":
        return pd.read_csv(path, dtype=str, low_memory=False)
    elif ext in (".xlsx", ".xls"):
        return pd.read_excel(path, dtype=str)
    elif ext == ".parquet":
        return pd.read_parquet(path)
    else:
        raise ValueError(f"지원하지 않는 파일 형식: {ext}")


# ── 스키마 정규화 ─────────────────────────────────────────────────

def _normalize(df: pd.DataFrame) -> tuple[pd.DataFrame, Optional[np.ndarray]]:
    """
    다양한 포맷의 DataFrame을 피처 계산에 필요한 내부 스키마로 변환.
    반환: (정규화된 df, y_true | None)
    """
    cols_lower = {c.lower(): c for c in df.columns}

    # ── Timestamp ───────────────────────────────────────────────
    ts_candidates = ["timestamp", "Timestamp"]
    ts_col = next((c for c in ts_candidates if c in df.columns), None)
    if ts_col is None:
        raise ValueError("timestamp 컬럼을 찾을 수 없습니다.")
    df = df.rename(columns={ts_col: "__ts"})
    df["__ts"] = pd.to_numeric(df["__ts"], errors="coerce").fillna(0.0)

    # ── CAN ID ──────────────────────────────────────────────────
    id_candidates = ["arbitration_id", "CAN_ID", "CAN ID", "can_id", "CANID"]
    id_col = next((c for c in id_candidates if c in df.columns), None)
    if id_col is None:
        id_col = next((cols_lower[k] for k in cols_lower if "id" in k), None)
    if id_col is None:
        raise ValueError("CAN ID 컬럼을 찾을 수 없습니다.")
    df["__can_id"] = df[id_col].astype(str).str.strip().str.upper()

    # ── Payload → byte_0~byte_7 ─────────────────────────────────
    if "data_field" in df.columns:
        # 통합 hex string (DoS-3 포맷)
        df["data_field"] = df["data_field"].astype(str).str.strip().str.upper().fillna("")
        df["DLC"] = (df["data_field"].str.len() // 2).clip(0, 8).astype(np.int8)
        byte_arr = np.stack(df["data_field"].apply(parse_hex_str).values)
        for i in range(8):
            df[f"byte_{i}"] = byte_arr[:, i]
    elif any(f"DATA[{i}]" in df.columns for i in range(8)):
        # HCRL 분리 포맷: DATA[0]~DATA[7]
        byte_arr = np.zeros((len(df), 8), dtype=np.uint8)
        for i in range(8):
            col = f"DATA[{i}]"
            if col in df.columns:
                byte_arr[:, i] = df[col].apply(hex_byte_to_int).values
        for i in range(8):
            df[f"byte_{i}"] = byte_arr[:, i]
        if "DLC" not in df.columns:
            df["DLC"] = np.int8(8)
    elif any(f"byte_{i}" in df.columns for i in range(8)):
        # 이미 byte_0~byte_7 분리된 포맷 (parquet 등)
        for i in range(8):
            col = f"byte_{i}"
            if col not in df.columns:
                df[col] = np.uint8(0)
            else:
                df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0).astype(np.uint8)
        if "DLC" not in df.columns:
            df["DLC"] = np.int8(8)
    elif any(f"data_{i}" in df.columns for i in range(8)):
        # HCRL 원본 포맷: data_0~data_7 (정수값)
        for i in range(8):
            col = f"data_{i}"
            if col in df.columns:
                df[f"byte_{i}"] = pd.to_numeric(df[col], errors="coerce").fillna(0).astype(np.uint8)
            else:
                df[f"byte_{i}"] = np.uint8(0)
        if "DLC" not in df.columns:
            df["DLC"] = np.int8(8)
    else:
        raise ValueError("페이로드 컬럼(data_field / DATA[0]~DATA[7] / byte_0~byte_7)을 찾을 수 없습니다.")

    # ── 정렬 ────────────────────────────────────────────────────
    df = df.sort_values("__ts").reset_index(drop=True)

    # ── 피처 계산 ────────────────────────────────────────────────
    dlc_col = "DLC" if "DLC" in df.columns else None
    df = add_features(df, ts_col="__ts", id_col="__can_id",
                      byte_cols=BYTE_COLS, dlc_col=dlc_col)

    # ── 라벨 감지 ────────────────────────────────────────────────
    y_true = None

    if "label" in df.columns:
        # 다중 클래스 레이블 (0=Normal 1=DoS 2=Fuzzy 3=Gear 4=RPM)
        y_true = pd.to_numeric(df["label"], errors="coerce").fillna(-1).astype(int).values
    elif "attack" in df.columns:
        # 이진 플래그 (0=정상 1=공격, 공격 클래스는 unknown → -1로 표시)
        atk = pd.to_numeric(df["attack"], errors="coerce").fillna(0).astype(int).values
        y_true = np.where(atk == 1, -1, 0).astype(int)  # -1=공격(클래스불명)
    elif "Flag" in df.columns or "flag" in df.columns:
        flag_col = "Flag" if "Flag" in df.columns else "flag"
        flag_map = {"R": 0, "T": -1}  # T=공격(클래스불명)
        y_true = df[flag_col].astype(str).str.strip().str.upper().map(flag_map).fillna(-1).astype(int).values

    return df, y_true


# ── 단일 DataFrame 추론 ───────────────────────────────────────────

def _analyze_df(df: pd.DataFrame, cfg: dict, xgb_model, lstm_model, scaler,
                ts_col_name: str = "__ts", y_true=None, source_file: str = "",
                on_progress=None) -> dict:
    """피처가 계산된 df를 받아 추론 결과 dict를 반환.

    y_true가 주어지면 혼동행렬/지표(confusion, metrics)도 함께 계산한다.
    on_progress(absolute_pct) 콜백이 있으면 45→90% 구간을 세분화 보고한다.
    """
    feature_cols = cfg["feature_cols"]
    label_names  = cfg.get("label_names", LABEL_NAMES)
    xgb_w        = cfg["xgb_weight"]
    lstm_w       = cfg["lstm_weight"]
    window_size  = cfg["window_size"]

    # 추론 진행률을 전체 45→90% 구간에 매핑
    def _inner_prog(sub_pct):
        if on_progress:
            on_progress(45 + int(sub_pct * 0.45))

    X = df[feature_cols].values.astype(np.float32)
    y_pred, conf = _ensemble_predict(xgb_model, lstm_model, scaler, X, xgb_w, lstm_w, window_size,
                                     on_progress=_inner_prog)

    total        = len(y_pred)
    attack_frames = int((y_pred > 0).sum())
    normal_frames = total - attack_frames
    detection_rate = attack_frames / total * 100 if total > 0 else 0.0
    mean_conf    = float(conf.mean())

    class_dist = {_display_label(name): int((y_pred == i).sum())
                  for i, name in enumerate(label_names)}

    # Timestamp 1초 bin별 유형별 패킷 수
    ts_vals = df[ts_col_name].values.astype(np.float64) if ts_col_name in df.columns else np.arange(total, dtype=np.float64)
    ts_rel  = ts_vals - ts_vals.min()
    if len(ts_rel) > 0 and ts_rel.max() > 0:
        bins = np.arange(0, ts_rel.max() + 1.0, 1.0)
    else:
        bins = np.array([0.0, 1.0])
    bin_centers = (bins[:-1] + bins[1:]) / 2

    # 클래스 인덱스별 1초 bin 히스토그램 (0=Normal 1=DoS 2=Fuzzy 3=Gear 4=RPM)
    n_cls = len(label_names)
    per_cls_counts = [np.histogram(ts_rel[y_pred == k], bins=bins)[0] for k in range(n_cls)]
    total_counts, _ = np.histogram(ts_rel, bins=bins)

    def _cls(k, i):
        return int(per_cls_counts[k][i]) if k < n_cls else 0

    timeline = []
    for i, t in enumerate(bin_centers):
        dos, fuzzy, gear, rpm = _cls(1, i), _cls(2, i), _cls(3, i), _cls(4, i)
        atk = dos + fuzzy + gear + rpm
        tc  = int(total_counts[i])
        timeline.append({
            "timestamp_sec": round(float(t), 2),
            "normal":        _cls(0, i),
            "dos":           dos,
            "fuzzy":         fuzzy,
            "gear":          gear,
            "rpm":           rpm,
            "attack_count":  atk,
            "total_count":   tc,
            "attack_pct":    round(atk / tc * 100, 2) if tc > 0 else 0.0,
        })

    confusion, metrics = _compute_confusion(y_true, y_pred, label_names)

    # 공격 프레임 추출 (전량)
    attack_mask = y_pred > 0
    ts_vals_full = df[ts_col_name].values.astype(np.float64) if ts_col_name in df.columns else np.arange(total, dtype=np.float64)
    can_ids = df["__can_id"].values if "__can_id" in df.columns else np.full(total, "")
    anomaly_packets = []
    if attack_mask.any():
        atk_idx = np.where(attack_mask)[0]
        atk_ts  = ts_vals_full[atk_idx]
        atk_ids = can_ids[atk_idx]
        atk_lbls = np.array([_display_label(label_names[k]) for k in y_pred[atk_idx]])
        fname = source_file or ""
        anomaly_packets = [
            {
                "timestamp_sec": round(float(atk_ts[i]), 4),
                "can_id":        str(atk_ids[i]),
                "attack_type":   str(atk_lbls[i]),
                "source_file":   fname,
            }
            for i in range(len(atk_idx))
        ]

    return {
        "total_frames":    total,
        "normal_frames":   normal_frames,
        "attack_frames":   attack_frames,
        "detection_rate":  round(detection_rate, 3),
        "mean_conf":       round(mean_conf, 4),
        "class_dist":      class_dist,
        "timeline":        timeline,
        "confusion":       confusion,
        "metrics":         metrics,
        "anomaly_packets": anomaly_packets,
    }


def _merge_confusion(results: list) -> tuple[dict, dict]:
    """여러 파일의 혼동행렬/지표를 합산해 하나로 재계산."""
    confs = [r.get("confusion") for r in results if r.get("confusion")]
    if not confs:
        return ({"mode": "none", "labels": [], "matrix": None,
                 "binary": None, "labeled_frames": 0},
                {"accuracy": None, "macro_f1": None, "fpr": None,
                 "fnr": None, "per_class": []})

    labels = next((c["labels"] for c in confs if c.get("labels")), [])
    n = len(labels)

    # mode 우선순위: full > binary > none
    rank = {"none": 0, "binary": 1, "full": 2}
    mode = max((c["mode"] for c in confs), key=lambda m: rank.get(m, 0))

    # 2x2 합산
    bin_sum = {"tn": 0, "fp": 0, "fn": 0, "tp": 0}
    for c in confs:
        b = c.get("binary")
        if b:
            for k in bin_sum:
                bin_sum[k] += int(b.get(k, 0))
    has_binary = any(c.get("binary") for c in confs)

    # 5x5 합산 (full 행렬을 가진 결과만)
    matrix = None
    mats = [np.array(c["matrix"]) for c in confs if c.get("matrix") is not None]
    if mode == "full" and mats:
        m = np.zeros((n, n), dtype=int)
        for mm in mats:
            if mm.shape == (n, n):
                m += mm
        matrix = m.tolist()

    labeled_frames = sum(c.get("labeled_frames", 0) for c in confs)

    fpr = round(bin_sum["fp"] / (bin_sum["fp"] + bin_sum["tn"]) * 100, 3) \
        if (bin_sum["fp"] + bin_sum["tn"]) > 0 else 0.0
    fnr = round(bin_sum["fn"] / (bin_sum["fn"] + bin_sum["tp"]) * 100, 3) \
        if (bin_sum["fn"] + bin_sum["tp"]) > 0 else 0.0

    per_class: list = []
    accuracy = None
    macro_f1 = None
    if matrix is not None:
        m = np.array(matrix)
        total   = int(m.sum())
        accuracy = round(int(np.trace(m)) / total, 4) if total > 0 else 0.0
        f1s = []
        for k in range(n):
            tp_k = int(m[k, k]); fp_k = int(m[:, k].sum() - tp_k); fn_k = int(m[k, :].sum() - tp_k)
            prec = tp_k / (tp_k + fp_k) if (tp_k + fp_k) > 0 else 0.0
            rec  = tp_k / (tp_k + fn_k) if (tp_k + fn_k) > 0 else 0.0
            f1   = 2 * prec * rec / (prec + rec) if (prec + rec) > 0 else 0.0
            support = int(m[k, :].sum())
            per_class.append({"label": labels[k], "precision": round(prec, 4),
                              "recall": round(rec, 4), "f1": round(f1, 4), "support": support})
            if support > 0:
                f1s.append(f1)
        macro_f1 = round(float(np.mean(f1s)), 4) if f1s else 0.0

    confusion = {
        "mode": mode,
        "labels": labels,
        "matrix": matrix,
        "binary": bin_sum if has_binary else None,
        "labeled_frames": labeled_frames,
    }
    metrics = {
        "accuracy": accuracy,
        "macro_f1": macro_f1,
        "fpr": fpr if has_binary else None,
        "fnr": fnr if has_binary else None,
        "per_class": per_class,
    }
    return confusion, metrics


def _merge_results(results: list) -> dict:
    """여러 파일 결과를 합산."""
    if len(results) == 1:
        return results[0]

    total  = sum(r["total_frames"]  for r in results)
    attack = sum(r["attack_frames"] for r in results)
    normal = sum(r["normal_frames"] for r in results)

    # 클래스 분포 합산
    all_labels = results[0]["class_dist"].keys()
    class_dist = {lbl: sum(r["class_dist"].get(lbl, 0) for r in results) for lbl in all_labels}

    # 타임라인 합산 (동일 timestamp_sec 이면 합산)
    _cls_keys = ("normal", "dos", "fuzzy", "gear", "rpm")
    timeline_map: dict = {}
    for r in results:
        for pt in r["timeline"]:
            sec = round(pt["timestamp_sec"], 2)
            if sec not in timeline_map:
                timeline_map[sec] = {"timestamp_sec": sec, "attack_count": 0, "total_count": 0,
                                     **{k: 0 for k in _cls_keys}}
            agg = timeline_map[sec]
            agg["attack_count"] += pt.get("attack_count", 0)
            agg["total_count"]  += pt.get("total_count", 0)
            for k in _cls_keys:
                agg[k] += pt.get(k, 0)
    timeline = sorted(timeline_map.values(), key=lambda x: x["timestamp_sec"])
    for pt in timeline:
        tc = pt["total_count"]
        pt["attack_pct"] = round(pt["attack_count"] / tc * 100, 2) if tc > 0 else 0.0

    mean_conf = sum(r["mean_conf"] * r["total_frames"] for r in results) / total if total > 0 else 0.0
    det_rate  = attack / total * 100 if total > 0 else 0.0

    confusion, metrics = _merge_confusion(results)

    anomaly_packets = []
    for r in results:
        anomaly_packets.extend(r.get("anomaly_packets") or [])

    return {
        "total_frames":    total,
        "normal_frames":   normal,
        "attack_frames":   attack,
        "detection_rate":  round(det_rate, 3),
        "mean_conf":       round(mean_conf, 4),
        "class_dist":      class_dist,
        "timeline":        timeline,
        "confusion":       confusion,
        "metrics":         metrics,
        "anomaly_packets": anomaly_packets,
    }


# ── 공개 API ─────────────────────────────────────────────────────

def estimate_eta(file_path: Path) -> int:
    """파일 크기 기반 ETA(초) 추정."""
    try:
        size_bytes = file_path.stat().st_size
        # 대략 1MB ≈ 5000행 (CSV 기준)
        estimated_rows = size_bytes / 200
        return max(3, int(estimated_rows / ROWS_PER_SEC))
    except Exception:
        return 10


def analyze_file(
    file_path: Path,
    on_progress: Optional[Callable[[int, int], None]] = None,
) -> dict:
    """
    업로드된 파일을 읽고 추론하여 결과 dict 반환.
    on_progress(progress_pct, eta_remaining_sec) 콜백으로 진행률 전달.
    """
    xgb_model, lstm_model, scaler, cfg = get_models()

    def _prog(pct, eta=0):
        if on_progress:
            on_progress(pct, eta)

    _prog(5)

    suffix = file_path.suffix.lower()

    if suffix == ".zip":
        results = []
        with tempfile.TemporaryDirectory() as tmp:
            with zipfile.ZipFile(file_path, "r") as zf:
                members = [m for m in zf.namelist()
                           if Path(m).suffix.lower() in (".csv", ".xlsx", ".xls", ".parquet")
                           and not m.startswith("__MACOSX")]
                if not members:
                    raise ValueError("zip 내에 처리 가능한 파일(.csv/.xlsx/.parquet)이 없습니다.")
                zf.extractall(tmp)

            _prog(10)
            for idx, member in enumerate(members):
                part_path = Path(tmp) / member
                if not part_path.exists():
                    continue
                try:
                    raw_df = _read_file(part_path)
                    feat_df, y_true = _normalize(raw_df)
                    r = _analyze_df(feat_df, cfg, xgb_model, lstm_model, scaler,
                                    y_true=y_true, source_file=member)
                    results.append(r)
                except Exception as e:
                    print(f"  [zip 내부 파일 오류] {member}: {e}")
                pct = 10 + int((idx + 1) / len(members) * 80)
                _prog(pct)

        if not results:
            raise ValueError("zip 내 모든 파일 처리에 실패했습니다.")
        _prog(95)
        return _merge_results(results)

    else:
        _prog(10)
        raw_df = _read_file(file_path)
        _prog(30)
        feat_df, y_true = _normalize(raw_df)
        _prog(45)
        result = _analyze_df(feat_df, cfg, xgb_model, lstm_model, scaler,
                             y_true=y_true, source_file=file_path.name,
                             on_progress=_prog)
        _prog(95)
        return result
