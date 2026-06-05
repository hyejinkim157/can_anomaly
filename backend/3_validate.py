"""
3_validate.py
=============
학습된 앙상블 모델을 두 검증 데이터셋으로 평가한다.

[검증 1] hcrl_comparison  (정상 데이터만 → FPR 측정)
  경로: hcrl_comparison/*.csv
  목표: 다양한 차량/시나리오에서 오탐지율(FPR) 측정

[검증 2] hcrl_dataset_origin  (정상 + 공격 데이터 → 탐지율/정밀도 측정)
  경로: dataset_origin/hcrl_dataset_origin/
  파일:
    normal_run_data.txt / *.csv  -> Normal (label 0)
    DoS_dataset.csv              -> Normal + DoS
    Fuzzy_dataset.csv            -> Normal + Fuzzy
    gear_dataset.csv             -> Normal + Gear  [미학습 공격 -- 전이 성능 측정]
    RPM_dataset.csv              -> Normal + RPM

클래스 매핑:
  학습: 0=Normal  1=DoS  2=Fuzzy  3=ForceNeutral(Gear)  4=RPM  (5클래스)
  HCRL: R=0(정상) T=1(DoS)/2(Fuzzy)/3(Gear→ForceNeutral)/4(RPM)

출력:
  validation_comparison.csv    (hcrl_comparison 파일별 FPR 보고)
  validation_hcrl_origin.csv   (hcrl_dataset_origin 파일별 결과)
  plots/val_comparison_*.png
  plots/val_origin_*.png
"""

import json
import os
import pickle
import sys
from datetime import datetime, timezone
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.gridspec as gridspec
matplotlib.rcParams["font.family"] = "Malgun Gothic"
matplotlib.rcParams["axes.unicode_minus"] = False
from pathlib import Path
from torch.utils.data import DataLoader, Dataset
import torch

try:
    from can_features import (
        FEATURE_COLS, LABEL_NAMES, N_CLASSES,
        HCRL_ORIGIN_LABEL_MAPS,
        load_hcrl_csv, load_hcrl_origin_csv, load_hcrl_origin_txt,
    )
    from can_models import CANAttackLSTM
except ImportError as _e:
    print(f"[오류] 필수 모듈을 찾을 수 없습니다: {_e}")
    print("  can_features.py 와 can_models.py 를 3_validate.py 와 같은 폴더에 두세요.")
    sys.exit(1)

# ── 경로 설정 ───────────────────────────────────────────────────
BASE_DIR    = Path(__file__).parent
MODEL_DIR   = BASE_DIR / "models"
PLOT_DIR    = BASE_DIR / "plots"
CACHE_DIR   = BASE_DIR / "parquet_cache"   # hcrl_comparison parquet 캐시

COMPARE_DIR = Path(r"C:\Users\user\Desktop\lsm_material\teamproject\hcrl_comparison")
ORIGIN_DIR  = Path(r"C:\Users\user\Desktop\lsm_material\teamproject\dataset_origin\hcrl_dataset_origin")

PLOT_DIR.mkdir(exist_ok=True)
CACHE_DIR.mkdir(exist_ok=True)
WEB_DATA_DIR = BASE_DIR / "web_data"
WEB_DATA_DIR.mkdir(exist_ok=True)

BATCH_SIZE = 2048


# ── 모델 로드 ────────────────────────────────────────────────────

def load_models():
    import xgboost as xgb

    with open(MODEL_DIR / "model_config.pkl", "rb") as f:
        cfg = pickle.load(f)
    with open(MODEL_DIR / "scaler.pkl", "rb") as f:
        scaler = pickle.load(f)

    xgb_model = xgb.XGBClassifier()
    xgb_model.load_model(str(MODEL_DIR / "xgb_model.json"))

    lstm_model = CANAttackLSTM(
        cfg["n_features"], cfg["hidden"], cfg["n_layers"],
        cfg["n_classes"], cfg["dropout"])
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    lstm_model.load_state_dict(
        torch.load(str(MODEL_DIR / "lstm_model.pth"), map_location=device))
    lstm_model.to(device).eval()

    return xgb_model, lstm_model, scaler, cfg


# ── LSTM 추론 ────────────────────────────────────────────────────

class _SeqDataset(Dataset):
    def __init__(self, X, window):
        self.X = torch.tensor(X, dtype=torch.float32)
        self.w = window

    def __len__(self):
        return max(0, len(self.X) - self.w + 1)

    def __getitem__(self, idx):
        return self.X[idx: idx + self.w]


def lstm_predict_proba(model, scaler, X, window_size):
    device = next(model.parameters()).device
    X_s = scaler.transform(X).astype(np.float32)
    ds  = _SeqDataset(X_s, window_size)
    dl  = DataLoader(ds, batch_size=BATCH_SIZE, shuffle=False, num_workers=0)

    probs_list = []
    model.eval()
    with torch.no_grad():
        for xb in dl:
            logits = model(xb.to(device))
            probs_list.append(torch.softmax(logits, dim=1).cpu().numpy())

    if not probs_list:
        return np.full((len(X), N_CLASSES), 1.0 / N_CLASSES, dtype=np.float32)

    probs_seq = np.concatenate(probs_list, axis=0)
    pad = np.tile(probs_seq[0], (window_size - 1, 1))
    return np.concatenate([pad, probs_seq], axis=0)


def ensemble_predict(xgb_model, lstm_model, scaler, X, xgb_w, lstm_w, window_size):
    xgb_proba  = xgb_model.predict_proba(X)
    lstm_proba = lstm_predict_proba(lstm_model, scaler, X, window_size)
    ens_proba  = xgb_w * xgb_proba + lstm_w * lstm_proba
    return ens_proba.argmax(axis=1), ens_proba.max(axis=1), ens_proba


# ════════════════════════════════════════════════════════════════
# 검증 1: hcrl_comparison (정상 데이터 → FPR)
# ════════════════════════════════════════════════════════════════

def validate_comparison(xgb_model, lstm_model, scaler, cfg) -> list:
    """
    hcrl_comparison 디렉터리의 모든 CSV를 정상 데이터로 처리하여 FPR을 측정한다.
    모든 행의 정답은 0(Normal)이므로 공격으로 예측된 비율 = FPR.
    """
    feature_cols = cfg["feature_cols"]
    xgb_w        = cfg["xgb_weight"]
    lstm_w       = cfg["lstm_weight"]
    window_size  = cfg["window_size"]
    label_names  = cfg["label_names"]

    csv_files = sorted(COMPARE_DIR.glob("*.csv")) if COMPARE_DIR.exists() else []
    if not csv_files:
        parquet_files = sorted(CACHE_DIR.glob("*_CAN_hcrl.parquet"))
        if not parquet_files:
            print("\n[검증 1] hcrl_comparison  CSV/캐시 파일 없음, 건너뜀")
            return []
        csv_files = [Path(p.stem + ".csv") for p in parquet_files]
        print(f"\n[검증 1] hcrl_comparison  (parquet 캐시 {len(csv_files)}개 파일)")
    else:
        print(f"\n[검증 1] hcrl_comparison  ({len(csv_files)}개 파일)")

    results = []
    for i, fpath in enumerate(csv_files, 1):
        print(f"  [{i:2d}/{len(csv_files)}] {fpath.name}", end=" ... ", flush=True)
        try:
            df = load_hcrl_csv(fpath, label_map=None, cache_dir=CACHE_DIR)
            X  = df[feature_cols].values.astype(np.float32)

            y_pred, conf, _ = ensemble_predict(
                xgb_model, lstm_model, scaler, X, xgb_w, lstm_w, window_size)

            total  = len(y_pred)
            normal = int((y_pred == 0).sum())
            attack = total - normal
            fpr    = attack / total * 100 if total > 0 else 0.0
            dist   = {label_names[k]: int((y_pred == k).sum()) for k in range(len(label_names))}
            print(f"행:{total:,}  FPR:{fpr:.2f}%")

            results.append({
                "file"        : fpath.name,
                "total"       : total,
                "normal_pred" : normal,
                "attack_pred" : attack,
                "fpr_pct"     : round(fpr, 3),
                "mean_conf"   : round(float(conf.mean()), 4),
                "validated_at": datetime.now(timezone.utc).isoformat(),
                **{f"pred_{k}": v for k, v in dist.items()},
            })
        except Exception as e:
            print(f"오류: {e}")

    return results


def plot_comparison_results(results: list, path_prefix: Path):
    if not results:
        return

    sorted_r = sorted(results, key=lambda x: x["fpr_pct"], reverse=True)
    names = [r["file"].replace("_CAN_hcrl.csv", "")
                       .replace("_hcrl.csv", "")
             for r in sorted_r]
    fprs  = [r["fpr_pct"] for r in sorted_r]
    colors = ["#e74c3c" if f > 10 else "#e67e22" if f > 5 else "#2ecc71" for f in fprs]

    # FPR 막대 그래프
    fig, ax = plt.subplots(figsize=(14, max(6, len(names) * 0.22)))
    bars = ax.barh(names, fprs, color=colors)
    ax.axvline(5,  color="orange", linestyle="--", lw=1, label="5% 기준")
    ax.axvline(10, color="red",    linestyle="--", lw=1, label="10% 기준")
    ax.set_xlabel("FPR (%)"); ax.set_title("hcrl_comparison 파일별 오탐지율(FPR)")
    ax.legend(); ax.grid(axis="x", alpha=0.3)
    for bar, v in zip(bars, fprs):
        ax.text(bar.get_width() + 0.1,
                bar.get_y() + bar.get_height() / 2,
                f"{v:.1f}%", va="center", fontsize=7)
    plt.tight_layout()
    p = path_prefix.parent / (path_prefix.name + "_fpr_by_file.png")
    fig.savefig(p, dpi=150); plt.close(fig)
    print(f"  저장: {p}")

    # 차량별 FPR 박스플롯
    vehicle_fpr: dict = {}
    for r in results:
        v = r["file"].split("_")[0]
        vehicle_fpr.setdefault(v, []).append(r["fpr_pct"])
    vehicles = sorted(vehicle_fpr.keys(), key=lambda x: (len(x), x))

    fig, ax = plt.subplots(figsize=(10, 5))
    data_list = [vehicle_fpr[v] for v in vehicles]
    bp = ax.boxplot(data_list, tick_labels=vehicles, patch_artist=True)
    for patch in bp["boxes"]:
        patch.set_facecolor("#AED6F1")
    ax.axhline(5,  color="orange", linestyle="--", lw=1, label="5% 기준")
    ax.axhline(10, color="red",    linestyle="--", lw=1, label="10% 기준")
    ax.set_xlabel("차량 번호"); ax.set_ylabel("FPR (%)")
    ax.set_title("hcrl_comparison 차량별 FPR 박스플롯")
    ax.legend(); ax.grid(axis="y", alpha=0.3)
    plt.tight_layout()
    p = path_prefix.parent / (path_prefix.name + "_fpr_by_vehicle.png")
    fig.savefig(p, dpi=150); plt.close(fig)
    print(f"  저장: {p}")

    # 요약 대시보드
    total_rows   = sum(r["total"] for r in results)
    total_attack = sum(r["attack_pred"] for r in results)
    overall_fpr  = total_attack / total_rows * 100 if total_rows > 0 else 0
    mean_conf    = float(np.mean([r["mean_conf"] for r in results]))

    fig = plt.figure(figsize=(13, 6))
    gs  = gridspec.GridSpec(1, 3, figure=fig)

    ax1 = fig.add_subplot(gs[0, :2])
    ax1.hist(fprs, bins=20, color="#3498db", edgecolor="white", alpha=0.8)
    ax1.axvline(np.mean(fprs), color="red", linestyle="--",
                label=f"평균 {np.mean(fprs):.1f}%")
    ax1.axvline(5, color="orange", linestyle=":", label="5% 기준")
    ax1.set_xlabel("FPR (%)"); ax1.set_ylabel("파일 수")
    ax1.set_title("FPR 분포 히스토그램"); ax1.legend(); ax1.grid(alpha=0.3)

    ax2 = fig.add_subplot(gs[0, 2])
    ax2.axis("off")
    summary = (
        f"총 프레임: {total_rows:,}\n"
        f"오탐 프레임: {total_attack:,}\n"
        f"전체 FPR: {overall_fpr:.2f}%\n"
        f"평균 신뢰도: {mean_conf:.4f}\n"
        f"검증 파일 수: {len(results)}\n"
        f"최저 FPR: {min(fprs):.2f}%\n"
        f"최고 FPR: {max(fprs):.2f}%"
    )
    verdict = (
        "[양호] FPR ≤ 5%" if overall_fpr <= 5
        else "[주의] FPR 5~10%" if overall_fpr <= 10
        else "[경고] FPR > 10%"
    )
    ax2.text(0.05, 0.5, summary + f"\n평가: {verdict}",
             transform=ax2.transAxes, fontsize=11, va="center",
             family="monospace",
             bbox=dict(boxstyle="round", facecolor="lightyellow", alpha=0.8))
    ax2.set_title("hcrl_comparison 검증 요약")

    plt.suptitle("hcrl_comparison 검증 대시보드", fontsize=13, fontweight="bold")
    plt.tight_layout()
    p = path_prefix.parent / (path_prefix.name + "_dashboard.png")
    fig.savefig(p, dpi=150); plt.close(fig)
    print(f"  저장: {p}")


# ════════════════════════════════════════════════════════════════
# 검증 2: hcrl_dataset_origin (정상 + 공격 → 탐지율 측정)
# ════════════════════════════════════════════════════════════════

# hcrl_dataset_origin 파일 목록 및 레이블 매핑
ORIGIN_FILES = [
    # (파일명, 키(HCRL_ORIGIN_LABEL_MAPS의 키), 표시명, R/T 여부)
    ("DoS_dataset.csv",   "DoS_dataset",   "DoS",         True),
    ("Fuzzy_dataset.csv", "Fuzzy_dataset", "Fuzzy",       True),
    ("gear_dataset.csv",  "gear_dataset",  "Gear(label3)", True),
    ("RPM_dataset.csv",   "RPM_dataset",   "RPM",         True),
]
# normal_run_data는 txt 또는 csv로 별도 처리

ATTACK_NAME_REMAP = {
    "DoS_dataset"  : "DoS_dataset",
    "Fuzzy_dataset": "Fuzzy_dataset",
    "gear_dataset" : "gear_dataset",
    "RPM_dataset"  : "RPM_dataset",
}


def validate_hcrl_origin(xgb_model, lstm_model, scaler, cfg) -> list:
    """
    hcrl_dataset_origin의 각 파일에 대해 탐지율을 측정한다.

    - 정상 프레임(label=0): FPR 계산
    - 공격 프레임(label>0): Detection Rate (Recall) 계산
    - Gear(label=-1): 미학습 공격 → 어떤 클래스로 예측하는지 분포 확인
    """
    feature_cols = cfg["feature_cols"]
    xgb_w        = cfg["xgb_weight"]
    lstm_w       = cfg["lstm_weight"]
    window_size  = cfg["window_size"]
    label_names  = cfg["label_names"]

    print(f"\n[검증 2] hcrl_dataset_origin  ({ORIGIN_DIR})")

    results = []
    all_y_true: list       = []
    all_y_pred: list       = []
    all_timestamps: list   = []
    all_attack_types: list = []

    # ── normal_run_data 처리 ────────────────────────────────
    # normal_run_data.txt 는 ORIGIN_DIR 또는 그 하위 normal_run_data/ 에 존재
    # 원본이 없으면 parquet_cache 의 캐시로 폴백
    normal_candidates = []
    if ORIGIN_DIR.exists():
        normal_candidates = list(ORIGIN_DIR.glob("normal_run_data.txt"))
        sub = ORIGIN_DIR / "normal_run_data"
        if sub.is_dir():
            normal_candidates += list(sub.glob("*.txt"))
    if not normal_candidates and (CACHE_DIR / "normal_run_data_raw.parquet").exists():
        normal_candidates = [Path("normal_run_data.txt")]  # 가짜 경로 — 캐시에서 로드

    for nc in normal_candidates[:1]:   # 첫 번째만 처리
        print(f"  정상 데이터: {nc.name}", end=" ... ", flush=True)
        try:
            df = load_hcrl_origin_txt(nc, {"R": 0, "T": 0}, cache_dir=CACHE_DIR)

            if df.empty or len(df) == 0:
                print("데이터 없음")
                continue

            X = df[feature_cols].values.astype(np.float32)
            y_pred, conf, _ = ensemble_predict(
                xgb_model, lstm_model, scaler, X, xgb_w, lstm_w, window_size)

            total  = len(y_pred)
            normal = int((y_pred == 0).sum())
            fpr    = (total - normal) / total * 100 if total > 0 else 0.0
            print(f"행:{total:,}  FPR:{fpr:.2f}%")

            results.append({
                "file"          : nc.name,
                "attack_type"   : "Normal",
                "train_label"   : 0,
                "total"         : total,
                "normal_frames" : total,
                "attack_frames" : 0,
                "fpr_pct"       : round(fpr, 3),
                "detection_pct" : None,
                "mean_conf"     : round(float(conf.mean()), 4),
                "pred_dist"     : json.dumps({label_names[k]: int((y_pred==k).sum()) for k in range(len(label_names))}),
                "note"          : "정상 데이터만 (FPR 측정)",
                "validated_at"  : datetime.now(timezone.utc).isoformat(),
            })
        except Exception as e:
            print(f"오류: {e}")

    # ── 공격 파일 처리 ──────────────────────────────────────
    for fname, map_key, display_name, has_rt in ORIGIN_FILES:
        fpath = ORIGIN_DIR / fname
        cache_parquet = CACHE_DIR / (Path(fname).stem + "_raw.parquet")
        if not fpath.exists():
            if not cache_parquet.exists():
                print(f"  [없음] {fname} (CSV/캐시 모두 없음)")
                continue
            fpath = Path(fname)  # 가짜 경로 — load_hcrl_origin_csv가 캐시에서 로드

        print(f"  {display_name:15s} ({fname})", end=" ... ", flush=True)
        try:
            lmap = HCRL_ORIGIN_LABEL_MAPS[map_key]
            df   = load_hcrl_origin_csv(fpath, label_map=lmap, cache_dir=CACHE_DIR)

            if "attack_label" not in df.columns:
                print("레이블 컬럼 없음")
                continue

            X = df[feature_cols].values.astype(np.float32)
            y_true = df["attack_label"].values.astype(int)

            y_pred, conf, _ = ensemble_predict(
                xgb_model, lstm_model, scaler, X, xgb_w, lstm_w, window_size)

            # 시계열/이진CM용 배열 누적
            all_y_true.append(y_true)
            all_y_pred.append(y_pred)
            ts_col = ("Timestamp" if "Timestamp" in df.columns
                      else "timestamp" if "timestamp" in df.columns else None)
            ts_arr = (df[ts_col].values.astype(np.float64) if ts_col
                      else np.arange(len(y_true), dtype=np.float64))
            all_timestamps.append(ts_arr)
            all_attack_types.extend([display_name] * len(y_true))

            # 정상/공격 프레임 분리
            normal_mask = y_true == 0

            # FPR (정상 프레임에서의 오탐)
            norm_total  = normal_mask.sum()
            norm_fp     = ((y_pred != 0) & normal_mask).sum()
            fpr         = norm_fp / norm_total * 100 if norm_total > 0 else 0.0

            # Detection Rate (공격 프레임에서의 탐지)
            atk_mask_pos = y_true > 0
            atk_total    = atk_mask_pos.sum()
            train_lbl    = lmap.get("T", -1)
            detected     = ((y_pred == train_lbl) & atk_mask_pos).sum() if train_lbl >= 0 else 0
            note         = f"학습 레이블: {train_lbl}"

            det_rate = detected / atk_total * 100 if atk_total > 0 else 0.0
            print(f"행:{len(X):,}  FPR:{fpr:.2f}%  탐지율:{det_rate:.2f}%")

            pred_dist = {label_names[k]: int((y_pred==k).sum()) for k in range(len(label_names))}
            results.append({
                "file"          : fname,
                "attack_type"   : display_name,
                "train_label"   : lmap.get("T", -1),
                "total"         : len(X),
                "normal_frames" : int(norm_total),
                "attack_frames" : int(atk_total),
                "fpr_pct"       : round(fpr, 3),
                "detection_pct" : round(det_rate, 3),
                "mean_conf"     : round(float(conf.mean()), 4),
                "pred_dist"     : json.dumps(pred_dist),
                "note"          : note,
                "validated_at"  : datetime.now(timezone.utc).isoformat(),
            })
        except Exception as e:
            print(f"오류: {e}")

    y_true_all = np.concatenate(all_y_true)     if all_y_true     else np.array([], dtype=int)
    y_pred_all = np.concatenate(all_y_pred)     if all_y_pred     else np.array([], dtype=int)
    ts_all     = np.concatenate(all_timestamps) if all_timestamps  else np.array([], dtype=np.float64)
    atypes_all = np.array(all_attack_types)

    return results, y_true_all, y_pred_all, ts_all, atypes_all


def plot_origin_results(results: list, path_prefix: Path, label_names: list):
    if not results:
        return

    attack_rows = [r for r in results if r["detection_pct"] is not None]
    normal_rows = [r for r in results if r["detection_pct"] is None]

    fig, axes = plt.subplots(1, 2, figsize=(13, 5))

    # FPR 막대
    if attack_rows:
        names  = [r["attack_type"] for r in attack_rows]
        fprs   = [r["fpr_pct"] for r in attack_rows]
        det    = [float(r["detection_pct"]) for r in attack_rows]

        ax = axes[0]
        x  = np.arange(len(names))
        w  = 0.35
        b1 = ax.bar(x - w/2, fprs, w, label="FPR (정상 오탐)", color="#e74c3c", alpha=0.8)
        b2 = ax.bar(x + w/2, det,  w, label="탐지율 (Detection%)", color="#2ecc71", alpha=0.8)
        ax.set_xticks(x); ax.set_xticklabels(names, rotation=15)
        ax.set_ylim(0, 110); ax.set_ylabel("비율 (%)")
        ax.set_title("hcrl_dataset_origin 공격별 FPR / 탐지율")
        ax.legend(); ax.grid(axis="y", alpha=0.3)
        for bar, v in zip(b1, fprs):
            ax.text(bar.get_x() + bar.get_width()/2, bar.get_height() + 1,
                    f"{v:.1f}%", ha="center", fontsize=8)
        for bar, v in zip(b2, det):
            ax.text(bar.get_x() + bar.get_width()/2, bar.get_height() + 1,
                    f"{v:.1f}%", ha="center", fontsize=8)

    # 예측 분포 누적 막대
    ax2 = axes[1]
    colors_map = ["#2ecc71", "#e74c3c", "#e67e22", "#9b59b6", "#3498db"]
    bottoms = np.zeros(len(results))
    import ast
    for k, lname in enumerate(label_names):
        vals = []
        for r in results:
            try:
                d = ast.literal_eval(r["pred_dist"])
                vals.append(d.get(lname, 0) / r["total"] * 100 if r["total"] > 0 else 0)
            except Exception:
                vals.append(0)
        vals = np.array(vals)
        ax2.bar(range(len(results)), vals, bottom=bottoms,
                label=lname, color=colors_map[k % len(colors_map)], alpha=0.8)
        bottoms += vals

    ax2.set_xticks(range(len(results)))
    ax2.set_xticklabels([r["attack_type"] for r in results], rotation=20, ha="right")
    ax2.set_ylabel("예측 비율 (%)"); ax2.set_ylim(0, 105)
    ax2.set_title("파일별 예측 클래스 분포")
    ax2.legend(loc="lower right", fontsize=8)
    ax2.grid(axis="y", alpha=0.3)

    plt.suptitle("hcrl_dataset_origin 검증 결과", fontsize=13, fontweight="bold")
    plt.tight_layout()
    p = path_prefix.parent / (path_prefix.name + "_results.png")
    fig.savefig(p, dpi=150); plt.close(fig)
    print(f"  저장: {p}")


# ════════════════════════════════════════════════════════════════
# 개발자용: 이진 혼동행렬 (origin 검증셋, PNG만)
# ════════════════════════════════════════════════════════════════

def _fpr_from_cm2(cm2):
    tn, fp = int(cm2[0, 0]), int(cm2[0, 1])
    fn, tp = int(cm2[1, 0]), int(cm2[1, 1])
    fpr  = fp / (fp + tn) * 100 if (fp + tn) > 0 else 0.0
    tpr  = tp / (tp + fn) * 100 if (tp + fn) > 0 else 0.0
    prec = tp / (tp + fp) * 100 if (tp + fp) > 0 else 0.0
    return fpr, tpr, prec


def plot_binary_confusion_matrix_origin(y_true_all, y_pred_all, path):
    """origin 검증셋 이진 혼동행렬. (개발자용 PNG만)"""
    from sklearn.metrics import confusion_matrix as sk_cm
    if len(y_true_all) == 0:
        return
    y_true_b = (y_true_all > 0).astype(int)
    y_pred_b = (y_pred_all > 0).astype(int)
    cm2 = sk_cm(y_true_b, y_pred_b, labels=[0, 1])
    fpr, tpr, prec = _fpr_from_cm2(cm2)

    labels = ["Normal", "Attack"]
    fig, ax = plt.subplots(figsize=(5, 4))
    im = ax.imshow(cm2, interpolation="nearest", cmap="Blues")
    plt.colorbar(im, ax=ax)
    ax.set_xticks([0, 1]); ax.set_xticklabels(labels)
    ax.set_yticks([0, 1]); ax.set_yticklabels(labels)
    thresh = cm2.max() / 2 if cm2.max() > 0 else 1
    for i in range(2):
        for j in range(2):
            ax.text(j, i, f"{cm2[i, j]:,}",
                    ha="center", va="center",
                    color="white" if cm2[i, j] > thresh else "black", fontsize=10)
    ax.set_xlabel("Predicted"); ax.set_ylabel("Actual")
    ax.set_title(
        f"Binary Confusion Matrix (Origin 검증셋)\n"
        f"FPR={fpr:.2f}%  TPR={tpr:.2f}%  Precision={prec:.2f}%")
    plt.tight_layout()
    fig.savefig(path, dpi=150); plt.close(fig)
    print(f"  저장: {path}  (FPR={fpr:.2f}%  TPR={tpr:.2f}%  Precision={prec:.2f}%)")


# ════════════════════════════════════════════════════════════════
# 사용자용: 총 데이터 수 + 공격 탐지 수 (PNG + JSON)
# ════════════════════════════════════════════════════════════════

def plot_user_detection_counts(origin_results, plot_path, json_path):
    """총 데이터 수 및 탐지된 공격 수 차트. (사용자용 PNG + JSON)"""
    attack_rows = [r for r in origin_results if r.get("detection_pct") is not None]
    if not attack_rows:
        return None

    names        = [r["attack_type"] for r in attack_rows]
    totals       = [r["total"] for r in attack_rows]
    detected_cnt = []
    for r in attack_rows:
        try:
            dist = json.loads(r["pred_dist"])
            normal_pred = dist.get("Normal", 0)
            detected_cnt.append(r["total"] - normal_pred)
        except Exception:
            detected_cnt.append(0)

    fig, axes = plt.subplots(1, 2, figsize=(13, 5))

    x = np.arange(len(names))
    w = 0.35
    b1 = axes[0].bar(x - w/2, totals,       w, label="총 프레임 수",   color="#3498db", alpha=0.8)
    b2 = axes[0].bar(x + w/2, detected_cnt, w, label="탐지된 공격 수", color="#e74c3c", alpha=0.8)
    axes[0].set_xticks(x); axes[0].set_xticklabels(names, rotation=15)
    axes[0].set_ylabel("프레임 수 (개)")
    axes[0].set_title("공격 유형별 총 프레임 vs 탐지된 공격 수")
    axes[0].legend(); axes[0].grid(axis="y", alpha=0.3)
    for bar, v in zip(b1, totals):
        axes[0].text(bar.get_x() + bar.get_width() / 2, bar.get_height() * 1.01,
                     f"{v:,}", ha="center", fontsize=7, rotation=45)
    for bar, v in zip(b2, detected_cnt):
        axes[0].text(bar.get_x() + bar.get_width() / 2, bar.get_height() * 1.01,
                     f"{v:,}", ha="center", fontsize=7, rotation=45)

    total_frames   = sum(totals)
    total_detected = sum(detected_cnt)
    total_rest     = total_frames - total_detected
    axes[1].pie(
        [total_rest, total_detected],
        labels=[f"정상/미탐 ({total_rest:,})", f"탐지된 공격 ({total_detected:,})"],
        colors=["#2ecc71", "#e74c3c"],
        autopct="%1.1f%%",
        startangle=90,
    )
    axes[1].set_title(f"전체 공격 탐지 비율\n총 {total_frames:,} 프레임")

    plt.suptitle("공격 탐지 현황 (사용자 대시보드)", fontsize=13, fontweight="bold")
    plt.tight_layout()
    fig.savefig(plot_path, dpi=150); plt.close(fig)
    print(f"  저장: {plot_path}")

    summary = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "total_frames": total_frames,
        "detected_attack_frames": total_detected,
        "detection_rate_pct": round(total_detected / total_frames * 100, 3) if total_frames > 0 else 0,
        "by_attack_type": [
            {
                "attack_type": names[i],
                "total_frames": totals[i],
                "detected_attack": detected_cnt[i],
                "detection_pct": r["detection_pct"],
                "fpr_pct": r["fpr_pct"],
            }
            for i, r in enumerate(attack_rows)
        ],
    }
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(summary, f, ensure_ascii=False, indent=2)
    print(f"  저장: {json_path}")
    return summary


# ════════════════════════════════════════════════════════════════
# 사용자용: Timestamp 시계열 (예측 기준 PNG + JSON)
# 개발자용: Timestamp 시계열 (정답 기준 PNG만)
# ════════════════════════════════════════════════════════════════

def plot_attack_timeline(ts_all, y_pred_all, y_true_all, atypes_all,
                         plot_dir, web_data_dir):
    """
    Timestamp 흐름에 따른 공격 수 시계열.
    사용자용(예측 기준): PNG + JSON  /  개발자용(정답 기준): PNG만
    """
    if len(ts_all) == 0:
        return None

    BIN_SEC      = 1.0
    unique_types = list(dict.fromkeys(atypes_all.tolist()))
    n_types      = len(unique_types)

    timeline_data = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "bin_seconds": BIN_SEC,
        "by_attack_type": [],
    }

    fig_pred,  axes_pred  = plt.subplots(n_types, 1, figsize=(12, 3 * n_types), squeeze=False)
    fig_truth, axes_truth = plt.subplots(n_types, 1, figsize=(12, 3 * n_types), squeeze=False)

    for idx, atype in enumerate(unique_types):
        mask   = atypes_all == atype
        ts     = ts_all[mask]
        yp     = y_pred_all[mask]
        yt     = y_true_all[mask]

        if len(ts) == 0:
            continue

        ts_rel = ts - ts.min()
        bins   = np.arange(0, ts_rel.max() + BIN_SEC, BIN_SEC)
        if len(bins) < 2:
            bins = np.array([0.0, BIN_SEC])
        bin_centers = (bins[:-1] + bins[1:]) / 2

        pred_counts,  _ = np.histogram(ts_rel[yp > 0],  bins=bins)
        truth_counts, _ = np.histogram(ts_rel[yt > 0], bins=bins)

        # 사용자용: 예측 기준
        ax = axes_pred[idx, 0]
        ax.fill_between(bin_centers, pred_counts, alpha=0.6, color="#e74c3c")
        ax.plot(bin_centers, pred_counts, color="#c0392b", lw=0.8)
        ax.set_title(f"{atype} — 탐지된 공격 수 (예측)")
        ax.set_xlabel("시간 (초)"); ax.set_ylabel("공격 프레임 수")
        ax.grid(alpha=0.3)

        # 개발자용: 정답 기준
        ax2 = axes_truth[idx, 0]
        ax2.fill_between(bin_centers, truth_counts, alpha=0.6, color="#2980b9")
        ax2.plot(bin_centers, truth_counts, color="#1a5276", lw=0.8)
        ax2.set_title(f"{atype} — 실제 공격 수 (정답)")
        ax2.set_xlabel("시간 (초)"); ax2.set_ylabel("공격 프레임 수")
        ax2.grid(alpha=0.3)

        timeline_data["by_attack_type"].append({
            "attack_type": atype,
            "bin_centers_sec": bin_centers.tolist(),
            "predicted_attack_counts": pred_counts.tolist(),
        })

    fig_pred.suptitle("Timestamp 흐름에 따른 탐지 공격 수 (사용자)", fontsize=13, fontweight="bold")
    fig_pred.tight_layout()
    pred_path = plot_dir / "user_attack_timeline_predicted.png"
    fig_pred.savefig(pred_path, dpi=150); plt.close(fig_pred)
    print(f"  저장: {pred_path}")

    fig_truth.suptitle("Timestamp 흐름에 따른 실제 공격 수 (개발자)", fontsize=13, fontweight="bold")
    fig_truth.tight_layout()
    truth_path = plot_dir / "dev_attack_timeline_truth.png"
    fig_truth.savefig(truth_path, dpi=150); plt.close(fig_truth)
    print(f"  저장: {truth_path}")

    json_path = web_data_dir / "attack_timeline.json"
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(timeline_data, f, ensure_ascii=False, indent=2)
    print(f"  저장: {json_path}")

    return timeline_data


# ── 콘솔 요약 출력 ──────────────────────────────────────────────

def print_comparison_summary(results: list):
    total_rows   = sum(r["total"] for r in results)
    total_attack = sum(r["attack_pred"] for r in results)
    overall_fpr  = total_attack / total_rows * 100 if total_rows > 0 else 0

    fprs = [r["fpr_pct"] for r in results]
    print("\n" + "=" * 65)
    print(" [검증 1] hcrl_comparison 요약")
    print("=" * 65)
    print(f"  검증 파일 수     : {len(results)}")
    print(f"  총 프레임        : {total_rows:,}")
    print(f"  오탐 프레임      : {total_attack:,}")
    print(f"  전체 FPR         : {overall_fpr:.2f}%")
    print(f"  FPR 범위         : {min(fprs):.2f}% ~ {max(fprs):.2f}%")
    print(f"  FPR 평균         : {np.mean(fprs):.2f}%  중앙값: {np.median(fprs):.2f}%")
    verdict = (
        "[양호] FPR ≤ 5%" if overall_fpr <= 5
        else "[주의] FPR 5~10%" if overall_fpr <= 10
        else "[경고] FPR > 10%"
    )
    print(f"  평가             : {verdict}")

    top5 = sorted(results, key=lambda x: x["fpr_pct"], reverse=True)[:5]
    print("\n  FPR 상위 5개 파일:")
    for r in top5:
        print(f"    {r['file']:<48}  FPR:{r['fpr_pct']:5.2f}%")


def print_origin_summary(results: list):
    print("\n" + "=" * 65)
    print(" [검증 2] hcrl_dataset_origin 요약")
    print("=" * 65)
    print(f"  {'공격유형':<18} {'프레임':>10} {'정상프레임':>10} {'공격프레임':>10} {'FPR%':>8} {'탐지율%':>9}")
    print(f"  {'-'*68}")
    for r in results:
        det = f"{r['detection_pct']:.3f}" if r["detection_pct"] is not None else "   N/A"
        print(f"  {r['attack_type']:<18} {r['total']:>10,} {r['normal_frames']:>10,} "
              f"{r['attack_frames']:>10,} {r['fpr_pct']:>8.2f} {str(det):>9}")


# ── PostgreSQL 저장 ─────────────────────────────────────────────

def save_to_postgres(comp_df, origin_df, conn_str, detection_df=None, timeline_df=None):
    """
    검증 결과를 PostgreSQL에 저장한다.

    conn_str 예시:
      postgresql://user:password@localhost:5432/dbname

    환경 변수 PG_CONN_STR 으로도 지정 가능.
    테이블이 없으면 자동 생성 (if_exists="append"), 이미 있으면 행 추가.
    """
    try:
        from sqlalchemy import create_engine, text
    except ImportError:
        print("  [PostgreSQL] sqlalchemy 미설치 — conda install -c conda-forge sqlalchemy psycopg2")
        return

    engine = create_engine(conn_str, future=True)

    # pred_dist 컬럼을 JSONB로 저장하기 위해 DB 수준 캐스팅
    # (sqlalchemy는 TEXT로 삽입 → PostgreSQL에서 ::jsonb 로 변환 가능)
    try:
        with engine.begin() as con:
            # validation_comparison 테이블
            if comp_df is not None and not comp_df.empty:
                comp_df.to_sql(
                    "validation_comparison",
                    con,
                    if_exists="append",
                    index=False,
                    method="multi",
                )
                print(f"  [PostgreSQL] validation_comparison  {len(comp_df)}행 저장 완료")

            # validation_hcrl_origin 테이블
            if origin_df is not None and not origin_df.empty:
                origin_df.to_sql(
                    "validation_hcrl_origin",
                    con,
                    if_exists="append",
                    index=False,
                    method="multi",
                )
                print(f"  [PostgreSQL] validation_hcrl_origin {len(origin_df)}행 저장 완료")

            # detection_summary 테이블 (사용자용 탐지 카운트)
            if detection_df is not None and not detection_df.empty:
                detection_df.to_sql(
                    "detection_summary",
                    con,
                    if_exists="append",
                    index=False,
                    method="multi",
                )
                print(f"  [PostgreSQL] detection_summary      {len(detection_df)}행 저장 완료")

            # attack_timeline 테이블 (사용자용 시계열)
            if timeline_df is not None and not timeline_df.empty:
                timeline_df.to_sql(
                    "attack_timeline",
                    con,
                    if_exists="append",
                    index=False,
                    method="multi",
                )
                print(f"  [PostgreSQL] attack_timeline        {len(timeline_df)}행 저장 완료")
    except Exception as e:
        print(f"  [PostgreSQL] 저장 실패: {e}")
    finally:
        engine.dispose()


# ── 메인 ────────────────────────────────────────────────────────

def main():
    print("=" * 65)
    print(" 모델 로드 중...")

    _required_models = ["model_config.pkl", "scaler.pkl", "xgb_model.json", "lstm_model.pth"]
    _missing = [f for f in _required_models if not (MODEL_DIR / f).exists()]
    if _missing:
        print(f"[오류] models/ 폴더에 다음 파일이 없습니다: {', '.join(_missing)}")
        print("  2_merge_train.py 를 먼저 실행하거나, models/ 폴더를 함께 받으세요.")
        sys.exit(1)

    xgb_model, lstm_model, scaler, cfg = load_models()
    feature_cols = cfg["feature_cols"]
    label_names  = cfg["label_names"]
    print(f"  피처: {feature_cols}")
    print(f"  클래스: {label_names}")
    print(f"  앙상블: XGBoost {cfg['xgb_weight']:.0%} + LSTM {cfg['lstm_weight']:.0%}")

    comp_df   = None
    origin_df = None

    # ── 검증 1: hcrl_comparison ─────────────────────────────
    comp_results = validate_comparison(xgb_model, lstm_model, scaler, cfg)
    if comp_results:
        print_comparison_summary(comp_results)
        comp_df = pd.DataFrame(comp_results)
        out = BASE_DIR / "validation_comparison.csv"
        comp_df.to_csv(out, index=False)
        print(f"\n  상세 결과: {out}")
        plot_comparison_results(comp_results, PLOT_DIR / "val_comparison")

    # ── 검증 2: hcrl_dataset_origin ─────────────────────────
    origin_results, y_true_all, y_pred_all, ts_all, atypes_all = \
        validate_hcrl_origin(xgb_model, lstm_model, scaler, cfg)
    detection_df = None
    timeline_df  = None
    if origin_results:
        print_origin_summary(origin_results)
        origin_df = pd.DataFrame(origin_results)
        out = BASE_DIR / "validation_hcrl_origin.csv"
        origin_df.to_csv(out, index=False)
        print(f"\n  상세 결과: {out}")
        plot_origin_results(origin_results, PLOT_DIR / "val_origin", label_names)

        if len(y_true_all) > 0:
            print("\n추가 시각화 저장 중...")
            # 개발자용: 이진 혼동행렬 (PNG만)
            plot_binary_confusion_matrix_origin(
                y_true_all, y_pred_all,
                PLOT_DIR / "val_origin_confusion_binary.png")
            # 사용자용: 탐지 카운트 차트 + JSON
            detection_summary = plot_user_detection_counts(
                origin_results,
                PLOT_DIR / "user_detection_counts.png",
                WEB_DATA_DIR / "detection_summary.json")
            # 사용자용(예측 PNG+JSON) + 개발자용(정답 PNG만)
            timeline_data = plot_attack_timeline(
                ts_all, y_pred_all, y_true_all, atypes_all,
                PLOT_DIR, WEB_DATA_DIR)

            # DB용 DataFrame 생성
            if detection_summary:
                gen_at = detection_summary["generated_at"]
                detection_df = pd.DataFrame([
                    {
                        "attack_type"    : item["attack_type"],
                        "total_frames"   : item["total_frames"],
                        "detected_attack": item["detected_attack"],
                        "detection_pct"  : item["detection_pct"],
                        "fpr_pct"        : item["fpr_pct"],
                        "generated_at"   : gen_at,
                    }
                    for item in detection_summary["by_attack_type"]
                ])
            if timeline_data:
                gen_at = timeline_data["generated_at"]
                timeline_rows = []
                for type_data in timeline_data["by_attack_type"]:
                    atype = type_data["attack_type"]
                    for sec, cnt in zip(type_data["bin_centers_sec"],
                                        type_data["predicted_attack_counts"]):
                        timeline_rows.append({
                            "attack_type"    : atype,
                            "timestamp_sec"  : sec,
                            "predicted_count": int(cnt),
                            "generated_at"   : gen_at,
                        })
                timeline_df = pd.DataFrame(timeline_rows)

    # ── PostgreSQL 저장 ──────────────────────────────────────
    pg_conn = os.environ.get("PG_CONN_STR", "")
    if pg_conn:
        print("\n  PostgreSQL 저장 중...")
        save_to_postgres(comp_df, origin_df, pg_conn, detection_df, timeline_df)
    else:
        print("\n  [PostgreSQL] PG_CONN_STR 환경 변수 미설정 — DB 저장 건너뜀")
        print("  설정 예시: $env:PG_CONN_STR='postgresql://user:pw@localhost:5432/dbname'")

    print("\n" + "=" * 65)
    print(" 검증 완료.")
    print("=" * 65)


if __name__ == "__main__":
    main()
