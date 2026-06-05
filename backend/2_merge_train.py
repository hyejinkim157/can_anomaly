"""
2_merge_train.py
================
./preprocessed/ 폴더의 parquet 파일을 머지하고
XGBoost + LSTM 앙상블 모델을 학습한다.

입력: ./preprocessed/{set_id}_train.parquet  (1_preprocess.py 출력)
출력: ./models/xgb_model.json
      ./models/lstm_model.pth
      ./models/scaler.pkl
      ./models/model_config.pkl
      ./plots/confusion_matrix.png
      ./plots/class_metrics.png
      ./plots/feature_importance.png
      ./plots/lstm_training.png

클래스 (5개):
  0 = Normal  1 = DoS  2 = Fuzzy  3 = ForceNeutral  4 = RPM

앙상블 비율: XGBoost 60% + LSTM 40%
"""

import sys
import pickle
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use("Agg")          # GUI 없는 서버 환경에서 렌더링 (파일 저장 전용)
import matplotlib.pyplot as plt
matplotlib.rcParams["font.family"] = "Malgun Gothic"   # 한글 폰트 설정
matplotlib.rcParams["axes.unicode_minus"] = False      # 마이너스 기호 깨짐 방지
from pathlib import Path
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import classification_report, confusion_matrix
import xgboost as xgb
import torch
import torch.nn as nn
from torch.utils.data import Dataset, DataLoader

# can_features.py 에서 공유 상수 import
#   FEATURE_COLS  : 학습에 사용할 피처 컬럼 이름 목록 (6개)
#   N_CLASSES     : 분류 클래스 수 (5)
#   LABEL_NAMES   : 클래스 이름 리스트 ["Normal","DoS","Fuzzy","ForceNeutral","RPM"]
from can_features import FEATURE_COLS, N_CLASSES, LABEL_NAMES

# can_models.py 에서 LSTM 모델 클래스 import
from can_models import CANAttackLSTM

# ── 경로 설정 ───────────────────────────────────────────────────
BASE_DIR      = Path(__file__).parent          # 이 스크립트가 위치한 디렉터리
PREPROCESSED  = BASE_DIR / "preprocessed"     # 1_preprocess.py 출력 parquet 폴더
MODEL_DIR     = BASE_DIR / "models"           # 학습된 모델 저장 폴더
PLOT_DIR      = BASE_DIR / "plots"            # 시각화 결과 저장 폴더
MODEL_DIR.mkdir(exist_ok=True)
PLOT_DIR.mkdir(exist_ok=True)

# ── 하이퍼파라미터 ───────────────────────────────────────────────
WINDOW_SIZE  = 20      # LSTM 슬라이딩 윈도우 크기: 연속 20개 프레임을 하나의 시퀀스로 묶음
LSTM_HIDDEN  = 128     # LSTM 은닉층 유닛 수
LSTM_LAYERS  = 2       # LSTM 스택 레이어 수 (깊이)
LSTM_DROPOUT = 0.3     # 드롭아웃 비율 (과적합 방지)
LSTM_EPOCHS         = 50    # 최대 에폭 수 (조기 종료로 실제로는 더 적게 학습될 수 있음)
LSTM_BATCH          = 512   # 미니배치 크기 (메모리와 속도의 균형)
LSTM_LR             = 1e-3  # Adam 옵티마이저 초기 학습률
EARLY_STOP_PATIENCE = 5     # val_loss 개선 없을 때 학습 중단까지 허용할 에폭 수
XGB_WEIGHT   = 0.60    # 앙상블에서 XGBoost 확률 가중치 (60%)
LSTM_WEIGHT  = 0.40    # 앙상블에서 LSTM 확률 가중치 (40%)


# ── Dataset ──────────────────────────────────────────────────────

class CANSequenceDataset(Dataset):
    """
    PyTorch Dataset: LSTM 학습용 슬라이딩 윈도우 시퀀스 데이터셋.

    CAN 버스 데이터는 시간 순서가 중요한 시계열이므로, 단일 프레임이 아닌
    연속 WINDOW_SIZE개 프레임을 하나의 입력 시퀀스로 구성한다.

    예) WINDOW_SIZE=20, 전체 N개 행
      → (N - 20 + 1)개 샘플
      → 각 샘플: X[i : i+20] (shape: 20 × n_features), 정답: y[i+19]
    """

    def __init__(self, X, y, window=WINDOW_SIZE):
        # numpy → torch 텐서 변환
        self.X = torch.tensor(X, dtype=torch.float32)  # (N, n_features)
        self.y = torch.tensor(y, dtype=torch.long)     # (N,) 정수 레이블
        self.w = window

    def __len__(self):
        # 슬라이딩 윈도우로 만들 수 있는 시퀀스 수
        # 윈도우가 데이터보다 크면 0 반환 (빈 데이터셋 방지)
        return max(0, len(self.X) - self.w + 1)

    def __getitem__(self, idx):
        # idx번째 윈도우: X[idx ~ idx+w] 슬라이스 + 윈도우 마지막 프레임의 레이블
        return self.X[idx: idx + self.w], self.y[idx + self.w - 1]


# ── LSTM 학습 ────────────────────────────────────────────────────

def get_class_weights(y: np.ndarray, n_classes: int) -> torch.Tensor:
    """
    클래스 불균형 보정을 위한 가중치를 계산한다.

    CAN 데이터는 정상(Normal) 프레임이 압도적으로 많고 공격 프레임은 소수여서
    가중치 없이 학습하면 모델이 항상 Normal로만 예측하는 경향이 생긴다.
    각 클래스 가중치 = 전체샘플 / (클래스수 × 해당클래스샘플수)
    → 샘플이 적은 공격 클래스에 더 높은 가중치를 부여해 손실에 반영한다.
    """
    counts = np.bincount(y, minlength=n_classes).astype(float)
    counts = np.where(counts == 0, 1, counts)   # 클래스가 0개일 때 0 나눗셈 방지
    weights = counts.sum() / (n_classes * counts)
    return torch.tensor(weights, dtype=torch.float32)


def train_lstm(X_train, y_train, X_val, y_val, n_features):
    """
    LSTM 모델을 학습하고 (모델, 학습이력) 튜플을 반환한다.

    학습 전략:
      - CrossEntropyLoss에 클래스 가중치 적용 (불균형 보정)
      - Adam 옵티마이저 + ReduceLROnPlateau (val_loss 정체 시 lr 자동 감소)
      - val_loss 기반 베스트 가중치 저장 (메모리 내 체크포인트)
      - patience=EARLY_STOP_PATIENCE 에폭 동안 val_loss 미개선 시 조기 종료
    """
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"  LSTM 학습 장치: {device}")

    train_ds = CANSequenceDataset(X_train, y_train)
    val_ds   = CANSequenceDataset(X_val,   y_val)
    train_dl = DataLoader(train_ds, batch_size=LSTM_BATCH, shuffle=True,  num_workers=0)
    val_dl   = DataLoader(val_ds,   batch_size=LSTM_BATCH, shuffle=False, num_workers=0)

    model = CANAttackLSTM(n_features, LSTM_HIDDEN, LSTM_LAYERS, N_CLASSES, LSTM_DROPOUT)
    model.to(device)

    class_weights = get_class_weights(y_train, N_CLASSES).to(device)
    criterion = nn.CrossEntropyLoss(weight=class_weights)
    optimizer = torch.optim.Adam(model.parameters(), lr=LSTM_LR)

    # ReduceLROnPlateau: val_loss가 patience=2 에폭 동안 개선되지 않으면 lr을 절반으로 줄임
    # StepLR과 달리 성능 정체를 감지할 때만 lr을 낮추므로 불필요한 lr 감소를 방지
    scheduler = torch.optim.lr_scheduler.ReduceLROnPlateau(
        optimizer, mode="min", factor=0.5, patience=3)

    history = {"train_loss": [], "train_acc": [], "val_loss": [], "val_acc": []}

    best_val_loss   = float("inf")
    best_state_dict = None   # 메모리 내 베스트 체크포인트 (파일 I/O 없이 빠른 복원)
    no_improve_cnt  = 0

    for epoch in range(1, LSTM_EPOCHS + 1):
        # ── 학습 단계 ──
        model.train()
        total_loss, correct, total = 0.0, 0, 0
        for xb, yb in train_dl:
            xb, yb = xb.to(device), yb.to(device)
            optimizer.zero_grad()
            logits = model(xb)
            loss   = criterion(logits, yb)
            loss.backward()
            optimizer.step()

            total_loss += loss.item() * len(yb)
            correct    += (logits.argmax(1) == yb).sum().item()
            total      += len(yb)

        # ── 검증 단계 ──
        model.eval()
        val_loss_sum, val_correct, val_total = 0.0, 0, 0
        with torch.no_grad():
            for xb, yb in val_dl:
                xb, yb = xb.to(device), yb.to(device)
                logits = model(xb)
                val_loss_sum += criterion(logits, yb).item() * len(yb)
                val_correct  += (logits.argmax(1) == yb).sum().item()
                val_total    += len(yb)

        tl = total_loss  / total     if total     > 0 else 0.0
        ta = correct     / total     if total     > 0 else 0.0
        vl = val_loss_sum / val_total if val_total > 0 else 0.0
        va = val_correct  / val_total if val_total > 0 else 0.0

        history["train_loss"].append(tl)
        history["train_acc"].append(ta)
        history["val_loss"].append(vl)
        history["val_acc"].append(va)

        # ReduceLROnPlateau는 반드시 scheduler.step(val_loss)로 호출
        scheduler.step(vl)

        # ── 베스트 체크포인트 갱신 ──
        if vl < best_val_loss:
            best_val_loss   = vl
            # CPU로 복사해 두면 GPU 메모리를 이중으로 차지하지 않음
            best_state_dict = {k: v.cpu().clone() for k, v in model.state_dict().items()}
            no_improve_cnt  = 0
            marker = " ★ best"
        else:
            no_improve_cnt += 1
            marker = f" (no improve {no_improve_cnt}/{EARLY_STOP_PATIENCE})"

        current_lr = optimizer.param_groups[0]["lr"]
        print(f"    Epoch {epoch:2d}/{LSTM_EPOCHS} | "
              f"loss={tl:.4f} val_loss={vl:.4f} | "
              f"train_acc={ta:.4f} val_acc={va:.4f} | "
              f"lr={current_lr:.2e}{marker}")

        # ── 조기 종료 ──
        if no_improve_cnt >= EARLY_STOP_PATIENCE:
            print(f"  [조기 종료] {EARLY_STOP_PATIENCE}에폭 연속 val_loss 미개선 "
                  f"→ epoch {epoch}에서 중단 (best val_loss={best_val_loss:.4f})")
            break

    # 최종 가중치 대신 베스트 가중치 복원
    if best_state_dict is not None:
        model.load_state_dict({k: v.to(device) for k, v in best_state_dict.items()})
        print(f"  베스트 가중치 복원 완료 (val_loss={best_val_loss:.4f})")

    return model, history


def lstm_predict_proba(model, X, window_size=WINDOW_SIZE, batch_size=LSTM_BATCH):
    """
    LSTM 모델로 각 프레임의 클래스 확률을 반환한다. (shape: N × N_CLASSES)

    슬라이딩 윈도우 방식이므로 앞쪽 (window_size - 1)개 프레임은
    완전한 윈도우를 구성할 수 없다.
    → 첫 번째 윈도우의 확률을 앞부분에 패딩하여 입력과 출력 길이를 맞춘다.

    XGBoost 확률과 동일한 행 수(N)를 맞춰야 가중 합산이 가능하기 때문.
    """
    device = next(model.parameters()).device
    model.eval()

    # 더미 레이블(0)로 Dataset 생성: 추론 시에는 레이블 불필요
    ds = CANSequenceDataset(X, np.zeros(len(X), dtype=int), window=window_size)
    dl = DataLoader(ds, batch_size=batch_size, shuffle=False, num_workers=0)

    probs_list = []
    with torch.no_grad():
        for xb, _ in dl:
            logits = model(xb.to(device))
            # softmax: 로짓 → 합이 1인 확률 분포로 변환
            probs_list.append(torch.softmax(logits, dim=1).cpu().numpy())

    # 시퀀스가 없으면 (데이터 부족) 0으로 채운 배열 반환
    if not probs_list:
        return np.zeros((len(X), N_CLASSES), dtype=np.float32)

    # (N - window_size + 1) × N_CLASSES 확률 배열
    probs_seq = np.concatenate(probs_list, axis=0)

    # 앞쪽 (window_size - 1)행 패딩: 첫 번째 윈도우 확률로 채움
    pad = np.tile(probs_seq[0], (window_size - 1, 1))

    # 패딩 + 시퀀스 결합 → 최종 N × N_CLASSES
    return np.concatenate([pad, probs_seq], axis=0)


# ── 시각화 ───────────────────────────────────────────────────────

def plot_confusion_matrix(cm, labels, path):
    """
    혼동 행렬(Confusion Matrix)을 히트맵으로 시각화한다.

    행 = 실제 클래스(Actual), 열 = 예측 클래스(Predicted)
    셀 색상: 값이 클수록 진한 파란색
    셀 텍스트: 실제 샘플 수 (흰색/검정 자동 전환)
    """
    fig, ax = plt.subplots(figsize=(7, 6))
    im = ax.imshow(cm, interpolation="nearest", cmap="Blues")
    plt.colorbar(im, ax=ax)

    # 축 레이블 설정
    ax.set_xticks(range(len(labels))); ax.set_xticklabels(labels, rotation=45)
    ax.set_yticks(range(len(labels))); ax.set_yticklabels(labels)

    # 셀 값이 최대값의 절반보다 크면 흰 글씨, 작으면 검정 글씨 (가독성)
    thresh = cm.max() / 2 if cm.max() > 0 else 1
    for i in range(len(labels)):
        for j in range(len(labels)):
            ax.text(j, i, f"{cm[i,j]:,}",
                    ha="center", va="center",
                    color="white" if cm[i, j] > thresh else "black", fontsize=8)
    ax.set_xlabel("Predicted"); ax.set_ylabel("Actual")
    ax.set_title("Confusion Matrix (Ensemble)")
    plt.tight_layout()
    fig.savefig(path, dpi=150); plt.close(fig)
    print(f"  저장: {path}")


def fpr_from_cm(cm2):
    """2x2 혼동행렬에서 FPR, TPR, Precision을 반환한다."""
    tn, fp = int(cm2[0, 0]), int(cm2[0, 1])
    fn, tp = int(cm2[1, 0]), int(cm2[1, 1])
    fpr  = fp / (fp + tn) * 100 if (fp + tn) > 0 else 0.0
    tpr  = tp / (tp + fn) * 100 if (tp + fn) > 0 else 0.0
    prec = tp / (tp + fp) * 100 if (tp + fp) > 0 else 0.0
    return fpr, tpr, prec


def plot_binary_confusion_matrix(y_true, y_pred, path):
    """정상(0) / 공격(>0) 이진 혼동행렬을 저장한다. (개발자용 PNG)"""
    y_true_b = (np.asarray(y_true) > 0).astype(int)
    y_pred_b = (np.asarray(y_pred) > 0).astype(int)
    cm2 = confusion_matrix(y_true_b, y_pred_b, labels=[0, 1])
    fpr, tpr, prec = fpr_from_cm(cm2)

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
        f"Binary Confusion Matrix (Normal vs Attack)\n"
        f"FPR={fpr:.2f}%  TPR={tpr:.2f}%  Precision={prec:.2f}%")
    plt.tight_layout()
    fig.savefig(path, dpi=150); plt.close(fig)
    print(f"  저장: {path}  (FPR={fpr:.2f}%  TPR={tpr:.2f}%  Precision={prec:.2f}%)")


def plot_class_metrics(report_dict, labels, path):
    """
    클래스별 Precision / Recall / F1-Score를 묶음 막대 그래프로 시각화한다.

    - Precision(정밀도): 양성 예측 중 실제 양성 비율 (오탐지율과 역관계)
    - Recall(재현율)  : 실제 양성 중 양성으로 예측한 비율 (탐지율)
    - F1-Score        : Precision과 Recall의 조화 평균
    """
    metrics = ["precision", "recall", "f1-score"]
    x = np.arange(len(labels))
    width = 0.25   # 막대 하나의 너비
    fig, ax = plt.subplots(figsize=(10, 5))
    colors = ["#4C72B0", "#DD8452", "#55A868"]   # precision / recall / f1 색상
    for i, m in enumerate(metrics):
        vals = [report_dict.get(l, {}).get(m, 0) for l in labels]
        ax.bar(x + i * width, vals, width, label=m, color=colors[i])
    ax.set_xticks(x + width); ax.set_xticklabels(labels)
    ax.set_ylim(0, 1.1); ax.set_ylabel("Score")
    ax.set_title("Per-Class Metrics (테스트셋)")
    ax.legend(); ax.grid(axis="y", alpha=0.3)
    plt.tight_layout()
    fig.savefig(path, dpi=150); plt.close(fig)
    print(f"  저장: {path}")


def plot_feature_importance(model, feature_cols, path):
    """
    XGBoost 피처 중요도를 수평 막대 그래프로 시각화한다.

    XGBoost는 트리 분기에 각 피처가 얼마나 기여했는지를 내부적으로 집계한다.
    중요도가 높은 피처 = 공격 탐지에 더 결정적인 역할을 하는 신호.
    낮은 순서부터 표시하여 가장 중요한 피처가 위에 오도록 함.
    """
    imp   = model.feature_importances_
    # 중요도 오름차순 정렬 (그래프에서 높은 중요도가 상단에 위치)
    pairs = sorted(zip(feature_cols, imp), key=lambda x: x[1])
    names, vals = zip(*pairs)
    fig, ax = plt.subplots(figsize=(8, 5))
    bars = ax.barh(names, vals, color="#3498db")
    ax.set_xlabel("Feature Importance")
    ax.set_title("XGBoost Feature Importance")
    # 각 막대 끝에 수치 레이블 표시
    for bar, v in zip(bars, vals):
        ax.text(bar.get_width() + 0.002,
                bar.get_y() + bar.get_height() / 2,
                f"{v:.3f}", va="center", fontsize=8)
    plt.tight_layout()
    fig.savefig(path, dpi=150); plt.close(fig)
    print(f"  저장: {path}")


def plot_lstm_training(history, path):
    """
    LSTM 학습 곡선을 두 패널로 시각화한다.

    왼쪽: Train Loss 추이 (감소할수록 정상 학습)
    오른쪽: Train Acc vs Val Acc 추이
      - Train > Val 격차가 크면 과적합 의심
      - 두 곡선이 수렴하면 일반화 양호
    """
    epochs = range(1, len(history["train_loss"]) + 1)
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12, 4))

    # 왼쪽: 손실 곡선 (train + val — 두 곡선의 격차가 커지면 과적합 신호)
    ax1.plot(epochs, history["train_loss"], "b-o", label="Train Loss")
    if "val_loss" in history:
        ax1.plot(epochs, history["val_loss"], "r-o", label="Val Loss")
    ax1.set_title("LSTM Loss"); ax1.set_xlabel("Epoch")
    ax1.legend(); ax1.grid(alpha=0.3)

    # 오른쪽: 정확도 곡선
    ax2.plot(epochs, history["train_acc"], "b-o", label="Train Acc")
    ax2.plot(epochs, history["val_acc"],   "r-o", label="Val Acc")
    ax2.set_title("LSTM Accuracy"); ax2.set_xlabel("Epoch")
    ax2.legend(); ax2.grid(alpha=0.3)

    plt.tight_layout()
    fig.savefig(path, dpi=150); plt.close(fig)
    print(f"  저장: {path}")


# ── XGBoost 추론 헬퍼 ───────────────────────────────────────────

def xgb_predict_proba(model, X):
    """
    DMatrix 경로로 XGBoost 확률을 반환한다. (N × N_CLASSES)

    predict_proba 는 내부적으로 inplace_predict 를 시도하는데,
    모델이 GPU에 있고 입력이 CPU numpy 배열이면 디바이스 불일치 경고가 발생한다.
    DMatrix 를 명시적으로 생성해 booster.predict 를 직접 호출하면
    XGBoost 가 자체적으로 데이터를 GPU 로 올려 처리하므로 경고 없이 GPU 추론이 유지된다.
    """
    dm  = xgb.DMatrix(X)
    raw = model.get_booster().predict(dm)          # multi:softprob → (N×C,) or (N, C)
    return raw if raw.ndim == 2 else raw.reshape(len(X), -1)


# ── Best-Model 게이트 헬퍼 ──────────────────────────────────────

def ensemble_scores(y_true, y_pred):
    """앙상블 예측 결과에서 (macro_f1, fpr) 를 반환한다."""
    rep = classification_report(y_true, y_pred, output_dict=True, zero_division=0)
    macro_f1 = rep["macro avg"]["f1-score"]
    y_true_b = (np.asarray(y_true) > 0).astype(int)
    y_pred_b = (np.asarray(y_pred) > 0).astype(int)
    cm2 = confusion_matrix(y_true_b, y_pred_b, labels=[0, 1])
    fpr, _, _ = fpr_from_cm(cm2)
    return macro_f1, fpr


def evaluate_existing_ensemble(X_test, y_test):
    """
    디스크의 기존 모델 세트를 로드해 현재 테스트셋으로 재평가한다.
    4개 아티팩트가 모두 없거나, 피처 불일치 시 None 반환 → 새 모델 저장.
    """
    required = ["model_config.pkl", "scaler.pkl", "xgb_model.json", "lstm_model.pth"]
    if not all((MODEL_DIR / f).exists() for f in required):
        return None

    try:
        with open(MODEL_DIR / "model_config.pkl", "rb") as f:
            old_cfg = pickle.load(f)

        if list(old_cfg.get("feature_cols", [])) != list(FEATURE_COLS):
            print("  [경고] 기존 model_config의 feature_cols가 현재와 달라 비교 불가 → 새 모델 저장")
            return None

        with open(MODEL_DIR / "scaler.pkl", "rb") as f:
            old_scaler = pickle.load(f)

        old_xgb = xgb.XGBClassifier()
        old_xgb.load_model(str(MODEL_DIR / "xgb_model.json"))

        device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        old_lstm = CANAttackLSTM(
            old_cfg["n_features"], old_cfg["hidden"], old_cfg["n_layers"],
            old_cfg["n_classes"], old_cfg["dropout"])
        old_lstm.load_state_dict(
            torch.load(str(MODEL_DIR / "lstm_model.pth"), map_location=device,
                       weights_only=True))
        old_lstm.to(device).eval()

        X_test_s_old = old_scaler.transform(X_test).astype(np.float32)
        old_xgb_w = old_cfg.get("xgb_weight", XGB_WEIGHT)
        old_lstm_w = old_cfg.get("lstm_weight", LSTM_WEIGHT)
        old_window = old_cfg.get("window_size", WINDOW_SIZE)

        xgb_proba  = xgb_predict_proba(old_xgb, X_test)
        lstm_proba = lstm_predict_proba(old_lstm, X_test_s_old, window_size=old_window)
        ens_proba  = old_xgb_w * xgb_proba + old_lstm_w * lstm_proba
        y_pred_old = ens_proba.argmax(axis=1)

        return ensemble_scores(y_test, y_pred_old)

    except Exception as e:
        print(f"  [경고] 기존 모델 로드/평가 실패: {e} → 새 모델 저장")
        return None


# ── 메인 ────────────────────────────────────────────────────────

def main():
    print("=" * 65)
    print(" 데이터 머지 및 모델 학습")
    print(f" 입력: {PREPROCESSED}")
    print(f" 모델: {MODEL_DIR}")
    print("=" * 65)

    # ── 1. parquet 머지 ──────────────────────────────────────
    # 1_preprocess.py 가 set별로 저장한 *_train.parquet 파일을 모두 읽어 합친다.
    parquet_files = sorted(PREPROCESSED.glob("*_train.parquet"))
    if not parquet_files:
        print(f"[오류] {PREPROCESSED} 에 parquet 파일이 없습니다. 1_preprocess.py를 먼저 실행하세요.")
        sys.exit(1)

    print(f"\n머지 대상 파일 ({len(parquet_files)}개):")
    frames = []
    for pf in parquet_files:
        df = pd.read_parquet(pf, engine="pyarrow")
        print(f"  {pf.name:40s} | {len(df):>8,}행")
        frames.append(df)

    # 모든 set 데이터를 하나의 DataFrame으로 합산
    merged = pd.concat(frames, ignore_index=True)

    # attack_label == -1 은 TRAIN_LABEL_MAP에 없는 공격 유형 (필터 외)
    # 1_preprocess.py 에서 이미 필터링하지만, 안전을 위해 한 번 더 제거
    merged = merged[merged["attack_label"] >= 0].copy()
    merged["attack_label"] = merged["attack_label"].astype(int)

    print(f"\n머지 완료: {len(merged):,}행")
    dist = dict(merged["attack_label"].value_counts().sort_index())
    print(f"레이블 분포: {dist}")

    # 머지된 전체 데이터를 parquet으로 저장 (재실행 시 디버깅/재사용 가능)
    merged_path = BASE_DIR / "merged_dataset.parquet"
    merged.to_parquet(merged_path, index=False, engine="pyarrow")
    print(f"저장: {merged_path}")

    # ── 2. 학습 / 검증 / 테스트 분할 ────────────────────────
    # source_split 컬럼이 있으면 1_preprocess.py 가 정의한 train/test 분할을 그대로 사용.
    # 없으면 (레거시 호환) 랜덤 80/20 분할로 폴백.
    #
    # source_split 기반 분할을 사용하는 이유:
    #   1_preprocess.py 는 train_01 / test_01~04 의 구분이 의미 있도록 설계됨.
    #   랜덤 분할하면 train_01 프레임이 테스트셋에 들어가 데이터 누수 발생 가능.
    if "source_split" in merged.columns:
        # source_split 이 "train"으로 시작하는 행 = 학습 데이터
        # 나머지 (test_01~04) = 테스트 데이터
        is_train = merged["source_split"].str.startswith("train")
        train_df = merged[is_train]
        test_df  = merged[~is_train]

        X_all_train = train_df[FEATURE_COLS].values.astype(np.float32)
        y_all_train = train_df["attack_label"].values.astype(int)
        X_test      = test_df[FEATURE_COLS].values.astype(np.float32)
        y_test      = test_df["attack_label"].values.astype(int)

        # 학습 데이터의 10%를 검증셋으로 분리 (조기 종료·하이퍼파라미터 모니터링용)
        X_train, X_val, y_train, y_val = train_test_split(
            X_all_train, y_all_train,
            test_size=0.1, random_state=42, stratify=y_all_train)
        print(f"\n[split] source_split 컬럼 기준 분할 사용")
    else:
        # 레거시: source_split 컬럼이 없는 이전 버전 parquet 호환
        X = merged[FEATURE_COLS].values.astype(np.float32)
        y = merged["attack_label"].values.astype(int)
        X_train, X_test, y_train, y_test = train_test_split(
            X, y, test_size=0.2, random_state=42, stratify=y)
        X_train, X_val, y_train, y_val = train_test_split(
            X_train, y_train, test_size=0.1, random_state=42, stratify=y_train)
        print(f"\n[split] 랜덤 80/20 분할 사용 (source_split 컬럼 없음)")

    print(f"학습: {len(X_train):,} | 검증: {len(X_val):,} | 테스트: {len(X_test):,}")

    # ── 스케일러 적합 및 정규화 ──────────────────────────────
    # StandardScaler: 각 피처를 (평균=0, 표준편차=1)로 변환
    # LSTM은 피처 스케일에 민감하므로 정규화 필수
    # XGBoost는 트리 기반이라 스케일 무관 → 원본(X_train) 그대로 사용
    # 중요: scaler는 반드시 train 데이터만으로 fit 해야 데이터 누수 없음
    scaler = StandardScaler()
    X_train_s = scaler.fit_transform(X_train)   # train으로 fit 후 변환
    X_val_s   = scaler.transform(X_val)         # train 통계 그대로 적용
    X_test_s  = scaler.transform(X_test)        # train 통계 그대로 적용

    # ── 3. XGBoost 학습 ─────────────────────────────────────
    # XGBoost: 정형 테이블 데이터에서 높은 성능을 보이는 그래디언트 부스팅 트리
    # 프레임 단위 정적 패턴(Gear/RPM 스푸핑 등) 탐지에 강점
    print("\n[1/2] XGBoost 학습 중...")
    xgb_device = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"  XGBoost 학습 장치: {xgb_device}")

    # 클래스별 sample_weight 계산 (LSTM과 동일한 불균형 보정 전략)
    # XGBClassifier는 class_weight 파라미터가 없어 sample_weight로 직접 전달
    counts = np.bincount(y_train, minlength=N_CLASSES).astype(float)
    counts = np.where(counts == 0, 1, counts)
    sample_weight = np.array([counts.sum() / (N_CLASSES * counts[l]) for l in y_train])

    xgb_model = xgb.XGBClassifier(
        n_estimators=500,           # 트리 500개 (앙상블의 멤버 수)
        max_depth=6,                # 트리 최대 깊이 (과적합과 표현력 균형)
        learning_rate=0.05,         # 각 트리의 기여도 축소율 (shrinkage)
        subsample=0.8,              # 각 트리 학습에 사용할 행 샘플링 비율
        colsample_bytree=0.8,       # 각 트리 학습에 사용할 열(피처) 샘플링 비율
        eval_metric="mlogloss",     # 검증셋 평가 지표: 다중 클래스 log loss
        objective="multi:softprob", # 출력: 클래스별 확률 (앙상블 합산에 필요)
        num_class=N_CLASSES,        # 분류 클래스 수
        n_jobs=1 if xgb_device == "cuda" else -1,  # GPU면 단일 스레드, CPU면 전체 코어
        random_state=42,
        tree_method="hist",         # histogram 기반 분기 탐색 (빠른 학습)
        device=xgb_device,
        early_stopping_rounds=50,   # 1.6+ 버전: 생성자에서 지정
    )
    xgb_model.fit(
        X_train, y_train,
        sample_weight=sample_weight,
        eval_set=[(X_val, y_val)],
        verbose=50,
    )

    # ── 4. LSTM 학습 ─────────────────────────────────────────
    # LSTM: 시계열 패턴을 학습하는 순환 신경망
    # 슬라이딩 윈도우로 연속 20개 프레임의 시퀀스를 분석 → DoS 버스트 등 탐지
    # 정규화된 데이터(X_train_s) 사용 필수
    print("\n[2/2] LSTM 학습 중...")
    n_features = X_train_s.shape[1]   # 피처 수 (FEATURE_COLS의 길이)
    lstm_model, history = train_lstm(X_train_s, y_train, X_val_s, y_val, n_features)

    # ── 5. 앙상블 평가 (테스트셋) ───────────────────────────
    # 두 모델의 클래스 확률을 가중 평균으로 합산하여 최종 예측
    # XGBoost 60% + LSTM 40% → XGBoost가 더 신뢰도 높은 데이터셋 기반
    print("\n앙상블 평가 중 (테스트셋)...")
    xgb_proba  = xgb_predict_proba(xgb_model, X_test)      # (N, 5) XGBoost 확률
    lstm_proba = lstm_predict_proba(lstm_model, X_test_s)  # (N, 5) LSTM 확률
    ens_proba  = XGB_WEIGHT * xgb_proba + LSTM_WEIGHT * lstm_proba  # 가중 합산
    y_pred     = ens_proba.argmax(axis=1)   # 최고 확률 클래스를 최종 예측으로 선택

    print(f"\n앙상블: XGBoost {XGB_WEIGHT:.0%} + LSTM {LSTM_WEIGHT:.0%}\n")
    # classification_report: 클래스별 precision/recall/f1 + macro/weighted 평균 출력
    print(classification_report(y_test, y_pred, target_names=LABEL_NAMES))

    # 혼동 행렬: 어떤 클래스끼리 오분류가 발생하는지 파악
    report_dict = classification_report(
        y_test, y_pred, target_names=LABEL_NAMES, output_dict=True)
    cm = confusion_matrix(y_test, y_pred)
    cm_df = pd.DataFrame(cm, index=LABEL_NAMES, columns=LABEL_NAMES)
    print("혼동 행렬:")
    print(cm_df.to_string())

    # ── 6. Best-Model 게이트: 기존 가중치와 비교 후 우수 모델만 저장 ──
    new_f1, new_fpr = ensemble_scores(y_test, y_pred)
    print(f"\n새 모델  Macro-F1={new_f1:.4f}  FPR={new_fpr:.4f}%")

    print("기존 모델 재평가 중...")
    prev = evaluate_existing_ensemble(X_test, y_test)

    if prev is None:
        do_save = True
        save_reason = "기존 가중치 없음 또는 비호환 → 새 모델 저장"
    else:
        old_f1, old_fpr = prev
        print(f"기존 모델  Macro-F1={old_f1:.4f}  FPR={old_fpr:.4f}%")
        if new_f1 > old_f1 or (new_f1 == old_f1 and new_fpr < old_fpr):
            do_save = True
            save_reason = (f"새 모델이 우수 (F1: {old_f1:.4f} → {new_f1:.4f}, "
                           f"FPR: {old_fpr:.4f}% → {new_fpr:.4f}%) → 갱신 저장")
        else:
            do_save = False
            save_reason = (f"기존 모델이 우수 또는 동등 (F1: {old_f1:.4f} vs {new_f1:.4f}, "
                           f"FPR: {old_fpr:.4f}% vs {new_fpr:.4f}%) → 기존 가중치 유지")

    print(f"\n[체크포인트] {save_reason}")

    model_config = {
        "n_features" : n_features,
        "hidden"     : LSTM_HIDDEN,
        "n_layers"   : LSTM_LAYERS,
        "n_classes"  : N_CLASSES,
        "dropout"    : LSTM_DROPOUT,
        "window_size": WINDOW_SIZE,
        "xgb_weight" : XGB_WEIGHT,
        "lstm_weight": LSTM_WEIGHT,
        "feature_cols": FEATURE_COLS,
        "label_names" : LABEL_NAMES,
        "metrics"    : {
            "macro_f1": new_f1,
            "fpr"     : new_fpr,
            "accuracy": float(report_dict.get("accuracy", 0.0)),
        },
    }

    if do_save:
        with open(MODEL_DIR / "scaler.pkl", "wb") as f:
            pickle.dump(scaler, f)
        xgb_model.save_model(str(MODEL_DIR / "xgb_model.json"))
        torch.save(lstm_model.state_dict(), str(MODEL_DIR / "lstm_model.pth"))
        with open(MODEL_DIR / "model_config.pkl", "wb") as f:
            pickle.dump(model_config, f)
        print("  모델 아티팩트 저장 완료 (scaler / XGBoost / LSTM / config)")
    else:
        print("  저장 생략 — 디스크의 기존 가중치가 더 우수하여 보존됨")

    # ── 7. 시각화 저장 ──────────────────────────────────────
    print("\n시각화 저장 중...")
    plot_confusion_matrix(cm, LABEL_NAMES, PLOT_DIR / "confusion_matrix.png")
    plot_binary_confusion_matrix(y_test, y_pred, PLOT_DIR / "confusion_matrix_binary.png")
    plot_class_metrics(report_dict, LABEL_NAMES, PLOT_DIR / "class_metrics.png")
    plot_feature_importance(xgb_model, FEATURE_COLS, PLOT_DIR / "feature_importance.png")
    plot_lstm_training(history, PLOT_DIR / "lstm_training.png")

    print("\n" + "=" * 65)
    print(" 학습 완료. 3_validate.py 를 실행하여 검증을 진행하세요.")
    print("=" * 65)


if __name__ == "__main__":
    main()
