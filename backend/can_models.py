"""
can_models.py
=============
학습(2_merge_train.py)과 검증(3_validate.py) 양쪽에서 공유하는 모델 클래스.

이 모듈은 양쪽 스크립트에서 동일한 클래스 정의를 참조해야
모델 저장·로드 시 구조 불일치 에러가 발생하지 않기 때문에 분리되어 있다.
"""

import torch
import torch.nn as nn


class CANAttackLSTM(nn.Module):
    """
    CAN 버스 공격 분류를 위한 LSTM 기반 시퀀스 분류기.

    입력  : (batch, window_size, n_features)  — 슬라이딩 윈도우 시퀀스
    출력  : (batch, n_classes) 로짓           — softmax 전 원시 점수

    ── 아키텍처 흐름 ──────────────────────────────────────────────
      입력 (batch, window=20, features=6)
           ↓
      LSTM  [n_layers=2, hidden=128, batch_first=True]
        · 타임스텝마다 hidden state 갱신
        · 드롭아웃: 레이어 사이(첫 번째 → 두 번째) 에만 적용
        · 출력: (batch, window=20, hidden=128)
           ↓  out[:, -1, :]  — 마지막 타임스텝만 추출
      (batch, hidden=128)
           ↓
      Classifier
        Dropout(p=0.3)         — 과적합 방지
        Linear(128 → 64)       — 차원 압축 (병목층)
        ReLU()                 — 비선형 활성화
        Linear(64 → n_classes) — 최종 클래스 로짓
           ↓
      (batch, n_classes=5) 로짓

    ── 설계 결정 ───────────────────────────────────────────────────
    1. 마지막 타임스텝만 사용하는 이유:
       슬라이딩 윈도우 설계상 "현재 판단 대상 프레임 = 윈도우 마지막 프레임"이므로
       해당 시점까지 LSTM이 누적한 문맥(hidden state)을 분류에 사용한다.

    2. LSTM + XGBoost 앙상블 이유:
       · LSTM  → 연속 프레임의 시간 패턴 학습 (DoS 버스트, 주기 변화 탐지 강점)
       · XGBoost → 프레임 단위 정적 피처 패턴 학습 (Gear/RPM 스푸핑 탐지 강점)
       두 모델의 약점을 서로 보완해 앙상블 60/40 가중 합산으로 사용한다.

    3. n_layers == 1 일 때 LSTM dropout을 0으로 강제하는 이유:
       PyTorch LSTM 구현 상, num_layers=1 이면 레이어 사이 dropout을 적용할
       공간이 없어 해당 파라미터가 무시되며 경고가 발생하기 때문이다.
    """

    def __init__(self, n_features: int, hidden: int, n_layers: int,
                 n_classes: int, dropout: float):
        """
        Parameters
        ----------
        n_features : LSTM 입력 피처 수 (= len(FEATURE_COLS), 보통 6)
        hidden     : LSTM 은닉 상태 차원 (기본 128)
        n_layers   : LSTM 스택 깊이 (기본 2; 1이면 LSTM dropout=0 강제)
        n_classes  : 출력 분류 클래스 수 (기본 5: Normal/DoS/Fuzzy/ForceNeutral/RPM)
        dropout    : Dropout 비율 (LSTM 레이어 간 + classifier 앞에 동일 비율 적용)
        """
        super().__init__()

        # ── LSTM 인코더 ──────────────────────────────────────────
        # batch_first=True: 입력 차원 순서를 (batch, seq, feature)로 고정.
        #   PyTorch 기본값은 (seq, batch, feature)이므로 명시 필요.
        # dropout: LSTM 레이어 사이에만 적용. num_layers=1이면 레이어 사이가 없어
        #   dropout 파라미터가 무시(경고 발생)되므로 0.0으로 강제한다.
        self.lstm = nn.LSTM(
            input_size=n_features,                         # 입력 피처 수
            hidden_size=hidden,                            # 각 타임스텝 은닉 상태 크기
            num_layers=n_layers,                           # 스택된 LSTM 레이어 수
            batch_first=True,                              # (batch, seq, feature) 순서
            dropout=dropout if n_layers > 1 else 0.0,     # 단일 레이어 예외 처리
        )

        # ── 분류기 헤드 ──────────────────────────────────────────
        # LSTM의 마지막 타임스텝 출력(크기=hidden)을 받아 클래스 로짓을 계산한다.
        # Dropout이 Linear 앞에 위치: LSTM이 추출한 표현을 압축하기 전 정규화.
        # 128 → 64 → n_classes: 병목 구조로 과적합을 억제하면서 표현을 압축.
        self.classifier = nn.Sequential(
            nn.Dropout(dropout),          # 훈련 시 뉴런 무작위 비활성화 (정규화)
            nn.Linear(hidden, 64),        # 차원 축소: hidden(128) → 64
            nn.ReLU(),                    # 음수 억제, 기울기 소실 완화
            nn.Linear(64, n_classes),     # 최종 클래스 점수: 64 → n_classes(5)
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        """
        순전파.

        Parameters
        ----------
        x : (batch, window_size, n_features) 정규화된 피처 시퀀스

        Returns
        -------
        (batch, n_classes) 로짓 — softmax 미적용 원시 점수.
        CrossEntropyLoss는 내부적으로 softmax를 포함하므로 학습 시 그대로 전달.
        추론 시에는 torch.softmax(logits, dim=1)로 확률 변환 필요.
        """
        # LSTM 순전파
        # out : (batch, window_size, hidden) — 모든 타임스텝의 출력
        # _   : (h_n, c_n) 최종 은닉/셀 상태 — 이 모델에서 미사용
        out, _ = self.lstm(x)

        # 마지막 타임스텝만 추출: out[:, -1, :] → (batch, hidden)
        # 슬라이딩 윈도우의 "현재 판단 프레임 = 윈도우 끝"이라는 설계 원칙.
        return self.classifier(out[:, -1, :])
