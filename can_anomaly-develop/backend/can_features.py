"""
can_features.py
===============
CAN 버스 피처 추출 공통 모듈.
can-train-and-test, hcrl_comparison, hcrl_dataset_origin 세 포맷 모두를
통일된 인터페이스로 처리한다.

피처 (7개):
  1. DLC                 : 프레임 데이터 길이 (0~8)
  2. id_delta_t          : 동일 CAN ID 패킷 간 시간차 (초)
  3. window_frame_count  : 100ms 슬라이딩 윈도우 내 전체 패킷 수
  4. delta_payload_mean  : 직전 동일 ID 대비 페이로드 평균 절대 변화량
  5. delta_payload_max   : 직전 동일 ID 대비 페이로드 최대 절대 변화량
  6. hamming_distance    : 직전 동일 ID 대비 비트 반전 횟수 (0~64, raw)
  7. window_id_entropy   : 최근 100개 메시지의 ID 분포 Shannon 엔트로피
"""

import numpy as np
import pandas as pd
from collections import deque, Counter
from pathlib import Path

WINDOW_MS      = 100   # window_frame_count 슬라이딩 윈도우 (밀리초)
WINDOW_ENTROPY = 100   # window_id_entropy 슬라이딩 윈도우 (메시지 수)

FEATURE_COLS = [
    "DLC",
    "id_delta_t", "window_frame_count",
    "delta_payload_mean", "delta_payload_max",
    "hamming_distance", "window_id_entropy",
]

# 학습 클래스 정의 (5-class: 3번 데이터셋 기준)
N_CLASSES   = 5
LABEL_NAMES = ["Normal", "DoS", "Fuzzy", "ForceNeutral", "RPM"]

# 3번 데이터셋 attack_type → 학습 레이블
# set_01/train_01: attack-free, DoS, force-neutral, rpm
# set_02/train_01: attack-free, fuzzing
TRAIN_LABEL_MAP = {
    "attack-free"  : 0,
    "DoS"          : 1,
    "fuzzing"      : 2,
    "force-neutral": 3,
    "rpm"          : 4,
}

# hcrl_dataset_origin Flag → 학습 레이블 (파일별 지정)
# gear 공격은 force-neutral(3)과 동일 클래스로 취급
HCRL_ORIGIN_LABEL_MAPS = {
    "normal_run_data"  : {"R": 0, "T": 0},
    "DoS_dataset"      : {"R": 0, "T": 1},
    "Fuzzy_dataset"    : {"R": 0, "T": 2},
    "gear_dataset"     : {"R": 0, "T": 3},
    "RPM_dataset"      : {"R": 0, "T": 4},
}

# ── 포맷 변환 유틸 ──────────────────────────────────────────────

def parse_hex_str(hex_str: str) -> np.ndarray:
    """단일 hex string → 8바이트 ndarray (zero-padding)"""
    try:
        padded = str(hex_str).strip().upper().ljust(16, "0")[:16]
        return np.array([int(padded[i:i+2], 16) for i in range(0, 16, 2)], dtype=np.uint8)
    except Exception:
        return np.zeros(8, dtype=np.uint8)


def hex_byte_to_int(val) -> int:
    """단일 hex 바이트 문자열 → 0~255 정수"""
    try:
        s = str(val).strip()
        if s in ("nan", "", "None"):
            return 0
        return int(s, 16) & 0xFF
    except (ValueError, TypeError):
        return 0


# ── 피처 계산 ───────────────────────────────────────────────────

def _compute_id_delta_t(timestamps: np.ndarray, can_ids) -> np.ndarray:
    """동일 CAN ID 기준 직전 패킷 시간차 (초). 첫 등장은 0.0."""
    n = len(timestamps)
    result = np.zeros(n, dtype=np.float32)
    last_ts: dict = {}
    for i in range(n):
        cid = can_ids[i]
        if cid in last_ts:
            result[i] = float(timestamps[i]) - last_ts[cid]
        last_ts[cid] = float(timestamps[i])
    return result


def _compute_window_frame_count(timestamps: np.ndarray,
                                 window_ms: int = WINDOW_MS) -> np.ndarray:
    """100ms 슬라이딩 윈도우 내 전체 프레임 수 (two-pointer O(n))"""
    n = len(timestamps)
    counts = np.zeros(n, dtype=np.int32)
    window_sec = window_ms / 1000.0
    left = 0
    for right in range(n):
        while float(timestamps[right]) - float(timestamps[left]) > window_sec:
            left += 1
        counts[right] = right - left + 1
    return counts


def _compute_delta_payload(byte_matrix: np.ndarray, can_ids):
    """직전 동일 ID 대비 페이로드 평균/최대 절대 변화량 (0~255)"""
    n = len(byte_matrix)
    prev_mat = np.zeros_like(byte_matrix, dtype=np.int16)
    last_bytes: dict = {}
    for i in range(n):
        cid = can_ids[i]
        if cid in last_bytes:
            prev_mat[i] = last_bytes[cid]
        last_bytes[cid] = byte_matrix[i].astype(np.int16)
    abs_diff = np.abs(byte_matrix.astype(np.int16) - prev_mat)
    return (
        abs_diff.mean(axis=1).astype(np.float32),
        abs_diff.max(axis=1).astype(np.float32),
    )


def _compute_hamming_distance(byte_matrix: np.ndarray, can_ids) -> np.ndarray:
    """직전 동일 ID 대비 비트 반전 횟수 (0~64, raw bit count)"""
    n = len(byte_matrix)
    result = np.zeros(n, dtype=np.float32)
    last_iv: dict = {}
    for i in range(n):
        cid = can_ids[i]
        iv = int.from_bytes(byte_matrix[i].astype(np.uint8).tobytes(), "big")
        if cid in last_iv:
            xor = iv ^ last_iv[cid]
            result[i] = float(bin(xor).count("1"))
        last_iv[cid] = iv
    return result


def _compute_window_id_entropy(can_ids, window: int = WINDOW_ENTROPY) -> np.ndarray:
    """최근 N개 메시지의 CAN ID 분포 Shannon 엔트로피"""
    n = len(can_ids)
    ent = np.zeros(n, dtype=np.float32)
    buf = deque()
    ctr: Counter = Counter()
    for i in range(n):
        v = can_ids[i]
        buf.append(v)
        ctr[v] += 1
        if len(buf) > window:
            old = buf.popleft()
            ctr[old] -= 1
            if ctr[old] == 0:
                del ctr[old]
        tot = len(buf)
        if tot > 1:
            ent[i] = -sum((c / tot) * np.log2(c / tot) for c in ctr.values())
    return ent


# ── 통합 피처 계산 ──────────────────────────────────────────────

def add_features(df: pd.DataFrame,
                 ts_col: str,
                 id_col: str,
                 byte_cols: list,
                 dlc_col: str = None) -> pd.DataFrame:
    """
    df에 7개 피처 컬럼(DLC 포함)을 추가해 반환.

    Parameters
    ----------
    df       : 이미 timestamp 기준으로 정렬된 DataFrame
    ts_col   : timestamp 컬럼명
    id_col   : CAN ID 컬럼명 (str 타입 기대)
    byte_cols: 8바이트 정수 컬럼 이름 리스트 (순서대로 byte0~byte7)
    dlc_col  : DLC 컬럼명 (None이면 byte_cols 수로 대체)
    """
    ts      = df[ts_col].values.astype(np.float64)
    can_ids = df[id_col].values.astype(str)
    byte_mat = df[byte_cols].values.astype(np.uint8)  # (N, 8)

    df = df.copy()
    if dlc_col and dlc_col in df.columns:
        df["DLC"] = df[dlc_col].fillna(0).astype(np.int8)
    elif "DLC" not in df.columns:
        df["DLC"] = np.int8(len(byte_cols))
    df["id_delta_t"]         = _compute_id_delta_t(ts, can_ids)
    df["window_frame_count"] = _compute_window_frame_count(ts, WINDOW_MS)
    d_mean, d_max            = _compute_delta_payload(byte_mat, can_ids)
    df["delta_payload_mean"] = d_mean
    df["delta_payload_max"]  = d_max
    df["hamming_distance"]   = _compute_hamming_distance(byte_mat, can_ids)
    df["window_id_entropy"]  = _compute_window_id_entropy(can_ids, WINDOW_ENTROPY)
    return df


# ── 포맷별 로더 ─────────────────────────────────────────────────

BYTE_COLS = [f"byte_{i}" for i in range(8)]   # 정규화 내부 컬럼명


def load_can_train_test(csv_path: Path, attack_type_filter: set = None) -> pd.DataFrame:
    """
    can-train-and-test 형식 단일 CSV를 로드하고 피처를 계산한다.

    포맷: timestamp, arbitration_id (hex str), data_field (hex str), attack (0/1)
    공격 유형은 파일명에서 추출한다 (예: "DoS-1" -> "DoS").
    파일을 독립적으로 처리한다 (timestamp가 파일마다 동일하게 시작하기 때문).

    레이블 부여 규칙:
      - 공격 파일에도 정상 프레임(attack=0)이 섞여 있으므로 행별 attack 플래그로 결정한다.
        attack == 0  -> 0 (Normal)
        attack == 1  -> 파일 공격 유형의 학습 레이블 (TRAIN_LABEL_MAP)
      - attack 컬럼이 없으면 파일 전체를 공격 유형 레이블로 간주한다(fallback).
    """
    import re

    csv_path = Path(csv_path)
    stem = csv_path.stem                        # e.g. "DoS-1"
    attack_type = re.sub(r"-\d+$", "", stem)   # e.g. "DoS"

    if attack_type_filter and attack_type not in attack_type_filter:
        return pd.DataFrame()

    attack_label_val = TRAIN_LABEL_MAP.get(attack_type, -1)
    if attack_label_val == -1:
        return pd.DataFrame()

    try:
        df = pd.read_csv(
            csv_path,
            dtype={"arbitration_id": str, "data_field": str, "attack": "int8"},
            low_memory=False,
        )
    except Exception as e:
        print(f"  [오류] {csv_path.name}: {e}")
        return pd.DataFrame()

    df["arbitration_id"] = df["arbitration_id"].str.strip().str.upper()
    df["data_field"]     = df["data_field"].str.strip().str.upper().fillna("")
    df = df.sort_values("timestamp").reset_index(drop=True)

    # data_field → DLC + 8 bytes
    # DLC = hex 문자열 길이 / 2 (각 바이트 = 2 hex chars), 최대 8
    df["DLC"] = (df["data_field"].str.len() // 2).clip(0, 8).astype(np.int8)
    byte_arr = np.stack(df["data_field"].apply(parse_hex_str).values)  # (N, 8)
    for i in range(8):
        df[f"byte_{i}"] = byte_arr[:, i]

    # 피처 계산
    df = add_features(df, ts_col="timestamp", id_col="arbitration_id",
                      byte_cols=BYTE_COLS)

    # 행별 attack 플래그로 레이블 결정 (정상 프레임은 0, 공격 프레임만 공격 레이블)
    if "attack" in df.columns:
        atk = pd.to_numeric(df["attack"], errors="coerce").fillna(0).astype(int).values
        labels = np.where(atk == 1, attack_label_val, 0).astype(np.int8)
    else:
        labels = np.full(len(df), attack_label_val, dtype=np.int8)

    df["attack_label"] = labels
    df["attack_type"]  = attack_type

    # 프레임 고유 해시 (train/test 중복=데이터 누수 검사용)
    # 원본 프레임 식별자(timestamp + ID + payload + attack)로 만들어,
    # 피처가 같아도 다른 프레임이면 구분되도록 한다.
    df["frame_hash"] = _frame_hash(
        df["timestamp"], df["arbitration_id"], df["data_field"],
        df["attack"] if "attack" in df.columns else None)

    keep = ["timestamp", "attack_label", "attack_type", "frame_hash"] + FEATURE_COLS
    return df[[c for c in keep if c in df.columns]]


def _frame_hash(ts, can_id, payload, attack=None) -> np.ndarray:
    """원본 프레임 필드를 결합해 행별 uint64 해시를 만든다."""
    sig = (ts.astype(str) + "|" + can_id.astype(str) + "|" + payload.astype(str))
    if attack is not None:
        sig = sig + "|" + attack.astype(str)
    return pd.util.hash_pandas_object(sig, index=False).to_numpy(dtype="uint64")


def load_hcrl_csv(csv_path: Path,
                   label_map: dict,
                   cache_dir: Path = None) -> pd.DataFrame:
    """
    HCRL 형식 CSV (hcrl_comparison 또는 hcrl_dataset_origin)를 로드하고
    피처를 계산한다.

    포맷: Timestamp, CAN_ID (or CAN ID), DLC, DATA[0]~DATA[7], Flag(optional)
    label_map: {"R": int, "T": int} — Flag 컬럼이 없으면 레이블 없이 반환
    cache_dir: parquet 캐시 저장 경로 (None이면 캐시 사용 안 함)
    """
    csv_path = Path(csv_path)
    _DATA_COLS = [f"DATA[{i}]" for i in range(8)]
    _DTYPE = {col: str for col in _DATA_COLS + ["CAN_ID", "CAN ID"]}

    # parquet 캐시
    if cache_dir:
        cache_dir = Path(cache_dir)
        cache_dir.mkdir(parents=True, exist_ok=True)
        parquet_path = cache_dir / csv_path.with_suffix(".parquet").name
        if parquet_path.exists():
            df = pd.read_parquet(parquet_path, engine="pyarrow")
        else:
            df = pd.read_csv(csv_path, dtype=_DTYPE, low_memory=False)
            df.to_parquet(parquet_path, index=False, engine="pyarrow")
    else:
        df = pd.read_csv(csv_path, dtype=_DTYPE, low_memory=False)

    # 컬럼 정규화
    df = df.rename(columns={"CAN_ID": "CAN ID"})
    if "Timestamp" not in df.columns and "timestamp" in df.columns:
        df = df.rename(columns={"timestamp": "Timestamp"})

    df = df.sort_values("Timestamp").reset_index(drop=True)

    # DATA[0]~DATA[7] → byte_0~byte_7
    byte_arr = np.zeros((len(df), 8), dtype=np.uint8)
    for i in range(8):
        col = f"DATA[{i}]"
        if col in df.columns:
            byte_arr[:, i] = df[col].apply(hex_byte_to_int).values

    df["__can_id_str"] = df["CAN ID"].apply(
        lambda v: str(v).strip().upper() if pd.notna(v) else "000"
    )
    for i in range(8):
        df[f"byte_{i}"] = byte_arr[:, i]

    # 피처 계산 (DLC 컬럼이 있으면 전달)
    dlc_col = "DLC" if "DLC" in df.columns else None
    df = add_features(df, ts_col="Timestamp", id_col="__can_id_str",
                      byte_cols=BYTE_COLS, dlc_col=dlc_col)

    result = df[FEATURE_COLS].copy()

    # 레이블 추가
    flag_col = next((c for c in ["Flag", "flag"] if c in df.columns), None)
    if flag_col and label_map:
        result["attack_label"] = df[flag_col].map(label_map).fillna(-1).astype(int)

    return result


def load_hcrl_origin_csv(csv_path: Path, label_map: dict,
                         cache_dir: Path = None) -> pd.DataFrame:
    """
    hcrl_dataset_origin 원본 HCRL Car-Hacking CSV 로드 (헤더 없음, 가변 컬럼).

    포맷 (예): 1478198376.389427,0316,8,05,21,68,09,21,21,00,6f,R
      col0   = timestamp
      col1   = CAN ID (hex)
      col2   = DLC
      col3.. = DLC개의 데이터 바이트 (DLC<8이면 컬럼 수가 줄어듦)
      마지막  = Flag (R=정상 / T=공격)
    DLC<8 행은 Flag가 중간 컬럼에 위치하므로 DLC 그룹별로 처리한다.
    """
    csv_path = Path(csv_path)

    # parquet 캐시 (정수/피처 변환 전 raw 12컬럼 상태로 캐시)
    parquet_path = None
    if cache_dir:
        cache_dir = Path(cache_dir)
        cache_dir.mkdir(parents=True, exist_ok=True)
        parquet_path = cache_dir / (csv_path.stem + "_raw.parquet")

    if parquet_path and parquet_path.exists():
        raw = pd.read_parquet(parquet_path, engine="pyarrow")
        # pyarrow는 정수형 컬럼명을 문자열로 복원하므로 다시 int로 변환
        raw.columns = [int(c) for c in raw.columns]
    else:
        # 최대 12컬럼 (ts, id, dlc, 8 bytes, flag) 강제
        raw = pd.read_csv(
            csv_path, header=None, names=list(range(12)),
            dtype=str, low_memory=False, on_bad_lines="skip",
        )
        if parquet_path:
            raw.to_parquet(parquet_path, index=False, engine="pyarrow")

    n = len(raw)
    ts  = raw[0].astype(np.float64).values
    cid = raw[1].astype(str).str.strip().str.upper().values
    dlc = pd.to_numeric(raw[2], errors="coerce").fillna(0).astype(int).clip(0, 8).values

    byte_mat = np.zeros((n, 8), dtype=np.uint8)
    flag     = np.empty(n, dtype=object)

    # 컬럼 3~11을 문자열 배열로 (data 후보 + flag)
    col_vals = raw[list(range(3, 12))].values  # (n, 9)

    for d in range(0, 9):
        idx = np.where(dlc == d)[0]
        if len(idx) == 0:
            continue
        # 데이터 바이트: 컬럼 3..(2+d) → col_vals[:, 0..d-1]
        for b in range(d):
            byte_mat[idx, b] = np.array(
                [hex_byte_to_int(v) for v in col_vals[idx, b]], dtype=np.uint8)
        # Flag: 컬럼 (3+d) → col_vals[:, d]
        flag[idx] = col_vals[idx, d] if d < 9 else None

    df = pd.DataFrame({"Timestamp": ts, "__can_id_str": cid, "DLC": dlc.astype(np.int8)})
    for i in range(8):
        df[f"byte_{i}"] = byte_mat[:, i]
    df["__flag"] = pd.Series(flag).astype(str).str.strip().str.upper().values

    df = df.sort_values("Timestamp").reset_index(drop=True)
    df = add_features(df, ts_col="Timestamp", id_col="__can_id_str",
                      byte_cols=BYTE_COLS, dlc_col="DLC")

    result = df[FEATURE_COLS].copy()
    if label_map:
        result["attack_label"] = df["__flag"].map(label_map).fillna(-1).astype(int)
    return result


def load_hcrl_origin_txt(txt_path: Path, label_map: dict,
                         cache_dir: Path = None) -> pd.DataFrame:
    """
    normal_run_data.txt 로드 (모두 정상).

    포맷 (예):
      Timestamp: 1479121434.850202    ID: 0350    000    DLC: 8    05 28 84 66 6d 00 00 a2
    정규식으로 timestamp / ID / DLC / 데이터 바이트를 추출한다.
    cache_dir 가 주어지면 raw df를 parquet으로 캐싱 (피처 계산 전 단계).
    """
    import re

    txt_path = Path(txt_path)

    # parquet 캐시
    parquet_path = None
    if cache_dir:
        cache_dir = Path(cache_dir)
        cache_dir.mkdir(parents=True, exist_ok=True)
        parquet_path = cache_dir / (txt_path.stem + "_raw.parquet")

    if parquet_path and parquet_path.exists():
        df = pd.read_parquet(parquet_path, engine="pyarrow")
    else:
        pat = re.compile(
            r"Timestamp:\s*([\d.]+)\s+ID:\s*([0-9a-fA-F]+)\s+\d+\s+DLC:\s*(\d+)\s+(.*)"
        )
        ts_list, id_list, dlc_list, byte_rows = [], [], [], []
        with open(txt_path, "r", encoding="utf-8", errors="ignore") as fh:
            for line in fh:
                m = pat.match(line.strip())
                if not m:
                    continue
                ts_list.append(float(m.group(1)))
                id_list.append(m.group(2).strip().upper())
                dlc_list.append(int(m.group(3)))
                tokens = m.group(4).split()
                row = np.zeros(8, dtype=np.uint8)
                for b, tok in enumerate(tokens[:8]):
                    row[b] = hex_byte_to_int(tok)
                byte_rows.append(row)

        if not ts_list:
            return pd.DataFrame()

        byte_mat = np.stack(byte_rows)
        df = pd.DataFrame({"Timestamp": np.array(ts_list, dtype=np.float64),
                           "__can_id_str": id_list,
                           "DLC": np.array(dlc_list, dtype=np.int8)})
        for i in range(8):
            df[f"byte_{i}"] = byte_mat[:, i]

        if parquet_path:
            df.to_parquet(parquet_path, index=False, engine="pyarrow")

    df = df.sort_values("Timestamp").reset_index(drop=True)
    df = add_features(df, ts_col="Timestamp", id_col="__can_id_str",
                      byte_cols=BYTE_COLS, dlc_col="DLC")

    result = df[FEATURE_COLS].copy()
    # normal_run_data는 전부 정상 → label 0
    result["attack_label"] = 0
    return result
