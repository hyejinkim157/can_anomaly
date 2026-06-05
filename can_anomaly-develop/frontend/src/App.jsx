import React, { useState, useEffect, useRef } from "react";
import { User, Lock, Eye, EyeOff } from "lucide-react";
import Sidebar from "./components/Sidebar";
import Header from "./components/Header";

import DashboardPage from "./pages/DashboardPage";
import TrafficMonitoringPage from "./pages/TrafficMonitoringPage";
import DetailAnalysisPage from "./pages/DetailAnalysisPage";
import HistoryPage from "./pages/HistoryPage";
import FileValidationPage from "./pages/FileValidationPage";
import SettingsPage from "./pages/SettingsPage";
import logoBiBlack from "../image/logo_bi_black.png";

/* 
========================================================================
  [쉽고 친절한 React 핵심 개념 가이드 - HTML/CSS 개발자 동료분을 위하여]
========================================================================
  기존 HTML/CSS 개발 방식에서는 화면의 글자나 그래프를 바꾸려면 
  자바스크립트로 일일이 HTML 요소를 찾아서(`document.getElementById(...)`) 
  수동으로 값을 대입해 줘야 해서 매우 복잡하고 번거로웠습니다.
  
  React는 "데이터(상태) 값만 바꾸면, 화면은 알아서 자동으로 바뀐다!"는 
  매우 편리하고 직관적인 철학을 가진 모던 웹 도구입니다.

  1. Component (컴포넌트 - 레고 블록): 
     - HTML 코드 + CSS 디자인 + 기능(JS)을 하나로 묶어놓은 '화면 부품'입니다.
     - 이 파일 전체를 구성하는 `export default function App()` 함수가 
       로그인 화면과 대시보드 화면 전체를 그리는 큰 '레고 판' 역할을 합니다.
  
  2. State (상태 - useState / 변하는 주머니 속 데이터):
     - 화면에서 수시로 변하는 값들(예: 로그인 여부, 차단 건수, 차트 데이터)을 
       넣어두는 리액트 전용 임시 메모리 주머니입니다.
     - 예: `const [preventCount, setPreventCount] = useState(0);`
       여기서 `preventCount`는 주머니 속 값이고, `setPreventCount`는 그 값을 바꾸는 도구입니다.
       우리가 `setPreventCount(5)`로 값을 5로 바꿔주면, 리액트가 화면에서 
       이 값이 쓰인 자리를 감지해 페이지 새로고침 없이 그 부분만 실시간으로 즉시 다시 그려줍니다!

  3. Effect (이펙트 - useEffect / 자동 타이머 및 감시자):
     - 화면이 브라우저에 처음 나타날 때(로드 완료 시점) 자동으로 실행할 동작을 지정하는 도구입니다.
     - 여기서는 화면이 켜진 후, 실시간 모의 주행을 위해 1초마다 CAN 패킷 데이터를 
       한 줄씩 읽어 들이는 타이머(`setInterval`)를 안전하게 켜고 끌 때 사용됩니다.

  4. JSX (HTML처럼 생긴 자바스크립트):
     - 리액트 파일 아래쪽의 `return (...)` 영역에 들어있는 HTML 태그 같은 코드입니다.
     - 자바스크립트 안에서 직접 HTML을 쓸 수 있게 해주는 편리한 문법입니다.
     - 자바스크립트 변수 값을 HTML 글자 사이에 넣고 싶을 때는 중괄호 `{}`를 사용합니다.
       (예: `<h4>{preventCount}건</h4>` -> 변수 값이 바뀌면 화면의 건수 글자도 실시간으로 변함!)
========================================================================
*/

export default function App() {
  // --- 1. 상태(State) 정의 영역 ---
  const [isLoggedIn, setIsLoggedIn] = useState(false); // 로그인 여부
  const [loginView, setLoginView] = useState("LOGIN"); // 로그인 서브 화면 상태 ('LOGIN', 'REGISTER', 'FIND_ID', 'FIND_PW')
  const [loginId, setLoginId] = useState(""); // 사용자가 입력한 ID
  const [loginPw, setLoginPw] = useState(""); // 사용자가 입력한 PW
  const [showPw, setShowPw] = useState(false); // 비밀번호 보이기/숨기기 토글
  const [isAuthenticating, setIsAuthenticating] = useState(false); // 로그인 로딩 상태 (스피너 제어)
  // [파일 업로드용 상태 변수 추가]
  const [uploadedFileName, setUploadedFileName] = useState("");
  const [uploadedFileSize, setUploadedFileSize] = useState("");
  const [rawFile, setRawFile] = useState(null);
  const fileInputRef = useRef(null);

  // 회원가입 및 찾기 화면 전용 상태 변수
  const [regEmpId, setRegEmpId] = useState("");
  const [regName, setRegName] = useState("");
  const [regId, setRegId] = useState("");
  const [regPw, setRegPw] = useState("");
  const [findIdEmail, setFindIdEmail] = useState("");
  const [findPwId, setFindPwId] = useState("");
  const [findPwEmail, setFindPwEmail] = useState("");
  // 멀티페이지 및 역할 기반 접근 제어 상태
  const [loggedInUser, setLoggedInUser] = useState(""); // 로그인한 사용자 ID 보관
  const [currentMenu, setCurrentMenu] = useState("HOME"); // 대시보드 내 활성화된 메뉴 탭

  // [여기 추가]a
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");

  // 관리자 세팅 임계치 연동 상태값
  const [dosThreshold, setDosThreshold] = useState(100); // DoS 감지 빈도 임계값 (Hz)
  const [entropyThreshold, setEntropyThreshold] = useState(4.0); // 스푸핑 감지 엔트로피 임계값

  // 시뮬레이션 관련 상태
  const [simState, setSimState] = useState("IDLE"); // 시뮬레이터 상태: 'IDLE'(대기), 'RUNNING'(주행중), 'FINISHED'(분석 완료)
  const [currentTime, setCurrentTime] = useState("대기 중"); // 마지막 탐지 시간
  const [threatLevel, setThreatLevel] = useState("LOW"); // 현재 위협 수준: LOW, WARNING, CRITICAL
  const [activeTab, setActiveTab] = useState("FREQUENCY"); // 차트 전환용 탭: 'FREQUENCY'(빈도수), 'ENTROPY'(무질서도)

  // 공격 유형 분포 데이터 (원형 그래프용 실시간 비율 및 누적 데이터)
  const [attackDistribution, setAttackDistribution] = useState({
    Normal: 100,
    DoS: 0,
    Fuzzy: 0,
    Spoofing: 0,
  });

  // [추가] 실시간 누적 패킷 통계를 위한 상태 변수
  const [totalNormalCount, setTotalNormalCount] = useState(0);
  const [totalAttackCount, setTotalAttackCount] = useState(0);

  // 실시간 차트 렌더링용 패킷 데이터 이력 저장소
  const [chartData, setChartData] = useState([]); // 실시간 흐르는 좌표들을 담을 배열

  const simInterval = useRef(null); // 시뮬레이션 타이머 참조값 보관용 변수
  const dataIndex = useRef(0); // 현재 시뮬레이션 중인 데이터 행(Row) 인덱스
  const parsedDataRef = useRef([]); // [추가] 파싱된 1초 단위 그룹 데이터를 저장할 저장소
  const baseActualTimeRef = useRef(null); // [추가] 분석 시작 버튼을 누른 실제 시각 저장소

  // 백엔드 분석 세션 상태
  const [analysisSessionId, setAnalysisSessionId] = useState(null);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [analysisEta, setAnalysisEta] = useState(0);
  const [analysisError, setAnalysisError] = useState("");
  const pollingRef = useRef(null);

  // 프론트 부드러운 진행률 추정용
  const smoothTimerRef = useRef(null);
  const analysisStartRef = useRef(null);
  const analysisTotalEtaRef = useRef(0);

  // ETA 로컬 카운트다운
  const [displayEta, setDisplayEta] = useState(0);
  const etaCountdownRef = useRef(null);

  // 실시간 차트 재생용
  const [bucketedTimeline, setBucketedTimeline] = useState([]);
  const [playbackCount, setPlaybackCount] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const playbackRef = useRef(null);

  // [핵심] 마지막 분석 결과 전체 보관 — 탭 이동/메인 복귀 시에도 유지되며,
  // 새 파일 업로드 전까지 모든 탭(HOME·CAN 트래픽·파일 검증)이 이 데이터를 읽는다.
  const [analysisResult, setAnalysisResult] = useState(null);

  // 분석 이력 탭
  const [sessions, setSessions] = useState([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);

  // 상세 분석 탭(이상 패킷)
  const [anomalyItems, setAnomalyItems] = useState([]);
  const [anomalyTotal, setAnomalyTotal] = useState(0);
  const [anomalyPage, setAnomalyPage] = useState(0);
  const [anomalyFilter, setAnomalyFilter] = useState("");
  const [anomalyLoading, setAnomalyLoading] = useState(false);
  const ANOMALY_PAGE_SIZE = 50;

  // 다운로드 로딩 상태 (중복 클릭 방지)
  const [downloadingKind, setDownloadingKind] = useState(null);

  // 분석 이력 — 다중 선택·삭제·정렬
  const [selectedSessions, setSelectedSessions] = useState([]);
  const [sortKey, setSortKey] = useState(null);
  const [sortDir, setSortDir] = useState("asc");

  // --- 2. 모의 주행 CAN 로그 데이터셋 (Mock Dataset) ---
  // 현대차 통신 규격을 반영하여 normal 주행 중 DoS 공격과 RPM Spoofing 해킹이 들어오는 상황을 정교하게 모사한 데이터셋입니다.
  const mockCanLog = [
    // [정상 주행 구간 - Normal]
    {
      id: "0316",
      payload: "05 21 68 09 21 21 00 6f",
      entropy: 0.35,
      isAttack: false,
      type: "Normal",
      time: "14:25:01",
    },
    {
      id: "018F",
      payload: "fe 5b 00 00 00 3c 00 00",
      entropy: 0.41,
      isAttack: false,
      type: "Normal",
      time: "14:25:02",
    },
    {
      id: "02B0",
      payload: "12 00 24 fc 00 00 00 00",
      entropy: 0.28,
      isAttack: false,
      type: "Normal",
      time: "14:25:03",
    },
    {
      id: "0316",
      payload: "05 23 68 09 21 21 00 6f",
      entropy: 0.36,
      isAttack: false,
      type: "Normal",
      time: "14:25:04",
    },

    // [1단계 습격: DoS 공격 침투 - ID 0000 패킷의 비정상적 주파수 폭증]
    {
      id: "0000",
      payload: "00 00 00 00 00 00 00 00",
      entropy: 0.12,
      isAttack: true,
      type: "DoS",
      time: "14:25:05",
    },
    {
      id: "0000",
      payload: "00 00 00 00 00 00 00 00",
      entropy: 0.12,
      isAttack: true,
      type: "DoS",
      time: "14:25:06",
    },
    {
      id: "0000",
      payload: "00 00 00 00 00 00 00 00",
      entropy: 0.12,
      isAttack: true,
      type: "DoS",
      time: "14:25:07",
    },
    {
      id: "0000",
      payload: "00 00 00 00 00 00 00 00",
      entropy: 0.12,
      isAttack: true,
      type: "DoS",
      time: "14:25:08",
    },

    // [정상 회복 구간]
    {
      id: "0316",
      payload: "05 25 68 09 21 21 00 6f",
      entropy: 0.38,
      isAttack: false,
      type: "Normal",
      time: "14:25:09",
    },
    {
      id: "02B0",
      payload: "12 00 25 fc 00 00 00 00",
      entropy: 0.29,
      isAttack: false,
      type: "Normal",
      time: "14:25:10",
    },

    // [2단계 습격: RPM Spoofing 위장 공격 - 페이로드 급격 변조 및 높은 엔트로피 검출]
    {
      id: "0316",
      payload: "ff ff 00 00 00 00 00 00",
      entropy: 4.85,
      isAttack: true,
      type: "Spoofing",
      time: "14:25:11",
    },
    {
      id: "0316",
      payload: "ff ff 00 00 00 00 00 00",
      entropy: 4.88,
      isAttack: true,
      type: "Spoofing",
      time: "14:25:12",
    },
    {
      id: "018F",
      payload: "ff ff 00 00 00 00 00 00",
      entropy: 4.92,
      isAttack: true,
      type: "Spoofing",
      time: "14:25:13",
    },

    // [안전 주행 및 정지 유도 - Normal 마무리]
    {
      id: "0316",
      payload: "05 00 68 09 21 21 00 6f",
      entropy: 0.32,
      isAttack: false,
      type: "Normal",
      time: "14:25:14",
    },
    {
      id: "02B0",
      payload: "12 00 00 fc 00 00 00 00",
      entropy: 0.25,
      isAttack: false,
      type: "Normal",
      time: "14:25:15",
    },
  ];

  const handleRegister = (e) => {
    e.preventDefault();
    if (!regEmpId.trim() || !regName.trim() || !regId.trim() || !regPw.trim()) {
      alert("모든 필드(사원번호, 이름, 아이디, 비밀번호)를 입력해 주세요!");
      return;
    }
    alert(
      `회원가입 신청이 완료되었습니다.\n\n사원번호: ${regEmpId}\n이름: ${regName}\n아이디: ${regId}\n\n관리자 승인 대기 상태입니다.`,
    );
    setRegEmpId("");
    setRegName("");
    setRegId("");
    setRegPw("");
    setLoginView("LOGIN");
  };

  const handleFindId = (e) => {
    e.preventDefault();
    if (!findIdEmail.trim()) {
      alert("등록된 이메일 주소를 입력해 주세요!");
      return;
    }
    alert(
      `등록된 이메일 주소(${findIdEmail})로 아이디 정보를 발송해 드렸습니다.`,
    );
    setFindIdEmail("");
    setLoginView("LOGIN");
  };

  const handleFindPw = (e) => {
    e.preventDefault();
    if (!findPwId.trim() || !findPwEmail.trim()) {
      alert("아이디와 이메일 주소를 모두 입력해 주세요!");
      return;
    }
    alert(
      `아이디 ${findPwId}의 임시 비밀번호 재설정 메일이 이메일 주소(${findPwEmail})로 성공적으로 전송되었습니다.`,
    );
    setFindPwId("");
    setFindPwEmail("");
    setLoginView("LOGIN");
  };

  // 폴링 중단 헬퍼
  const stopPolling = () => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
  };

  // ETA 로컬 카운트다운 헬퍼
  const stopEtaCountdown = () => {
    if (etaCountdownRef.current) {
      clearInterval(etaCountdownRef.current);
      etaCountdownRef.current = null;
    }
  };

  const resetEtaCountdown = (seconds) => {
    stopEtaCountdown();
    setDisplayEta(seconds);
    if (seconds <= 0) return;
    etaCountdownRef.current = setInterval(() => {
      setDisplayEta((prev) => {
        if (prev <= 1) {
          stopEtaCountdown();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  // 부드러운 진행률 추정 타이머 시작/중단
  const stopSmoothProgress = () => {
    if (smoothTimerRef.current) {
      clearInterval(smoothTimerRef.current);
      smoothTimerRef.current = null;
    }
  };

  const startSmoothProgress = (etaSeconds) => {
    stopSmoothProgress();
    analysisStartRef.current = Date.now();
    analysisTotalEtaRef.current = Math.max(3, etaSeconds);
    smoothTimerRef.current = setInterval(() => {
      const elapsed = (Date.now() - analysisStartRef.current) / 1000;
      const eta = analysisTotalEtaRef.current;
      // 지수 ease: 90% 점근 (elapsed=eta 시점에 ~90%)
      const estimated = Math.round(90 * (1 - Math.exp((-3 * elapsed) / eta)));
      setAnalysisProgress((prev) => Math.max(prev, Math.min(estimated, 90)));
    }, 200);
  };

  // 타임라인 버킷 묶음 크기 결정 (총 초 기준)
  const getBucketSize = (totalSec) => {
    if (totalSec < 60) return 1;
    if (totalSec < 600) return 4;
    if (totalSec < 1800) return 10;
    if (totalSec < 3600) return 15;
    return 30;
  };

  // timeline(1초 bin 배열)을 버킷 크기로 묶어 반환
  const buildBucketedTimeline = (timeline) => {
    if (!timeline || timeline.length === 0) return [];
    const totalSec =
      timeline[timeline.length - 1].timestamp_sec ?? timeline.length;
    const bkt = getBucketSize(totalSec);
    if (bkt <= 1) return timeline;
    const result = [];
    for (let i = 0; i < timeline.length; i += bkt) {
      const slice = timeline.slice(i, i + bkt);
      const merged = {
        timestamp_sec: slice[0].timestamp_sec,
        normal: slice.reduce((s, p) => s + (p.normal || 0), 0),
        dos: slice.reduce((s, p) => s + (p.dos || 0), 0),
        fuzzy: slice.reduce((s, p) => s + (p.fuzzy || 0), 0),
        gear: slice.reduce((s, p) => s + (p.gear || 0), 0),
        rpm: slice.reduce((s, p) => s + (p.rpm || 0), 0),
        attack_count: slice.reduce((s, p) => s + (p.attack_count || 0), 0),
        total_count: slice.reduce((s, p) => s + (p.total_count || 0), 0),
      };
      const tc = merged.total_count;
      merged.attack_pct =
        tc > 0 ? Math.round((merged.attack_count / tc) * 100 * 100) / 100 : 0;
      result.push(merged);
    }
    return result;
  };

  // 재생 중단 헬퍼
  const stopPlayback = () => {
    if (playbackRef.current) {
      clearInterval(playbackRef.current);
      playbackRef.current = null;
    }
    setIsPlaying(false);
  };

  // 재생 시작 (bucketed: 전체 배열, fromCount: 시작 인덱스)
  const startPlayback = (bucketed, fromCount = 0) => {
    stopPlayback();
    if (!bucketed || bucketed.length === 0) return;
    setIsPlaying(true);
    let count = fromCount;
    setPlaybackCount(count);
    playbackRef.current = setInterval(() => {
      count += 1;
      setPlaybackCount(count);
      if (count >= bucketed.length) {
        clearInterval(playbackRef.current);
        playbackRef.current = null;
        setIsPlaying(false);
      }
    }, 800);
  };

  // 재생 정지 및 초기화
  const handleStop = () => {
    stopPlayback();
    setPlaybackCount(0);
  };

  // 업로드 파일 및 모든 분석 결과 상태 초기화 (프론트엔드 단독 처리)
  const handleReset = () => {
    stopPolling();
    stopSmoothProgress();
    stopEtaCountdown();
    stopPlayback();

    setUploadedFileName("");
    setUploadedFileSize("");
    setRawFile(null);
    setSimState("IDLE");
    setCurrentTime("대기 중");
    setThreatLevel("LOW");
    setTotalNormalCount(0);
    setTotalAttackCount(0);
    setChartData([]);
    setAnalysisSessionId(null);
    setAnalysisProgress(0);
    setAnalysisEta(0);
    setAnalysisError("");
    setDisplayEta(0);
    setBucketedTimeline([]);
    setPlaybackCount(0);
    setIsPlaying(false);
    setAnalysisResult(null);
    setAttackDistribution({
      Normal: 100,
      DoS: 0,
      Fuzzy: 0,
      Spoofing: 0,
    });

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // 처음부터 다시 재생
  const handleReplay = () => {
    setPlaybackCount(0);
    startPlayback(bucketedTimeline, 0);
  };

  // 재생/일시정지 토글
  const handlePlayPause = () => {
    if (isPlaying) {
      stopPlayback();
    } else {
      if (playbackCount >= bucketedTimeline.length) {
        // 끝까지 재생된 경우 처음부터
        startPlayback(bucketedTimeline, 0);
      } else {
        startPlayback(bucketedTimeline, playbackCount);
      }
    }
  };

  const applyAnalysisResults = (data) => {
    const timeline = (data.timeline || []).map(pt => ({
      ...pt,
      normal: pt.normal ?? pt.normal_count ?? 0,
      dos: pt.dos ?? pt.dos_count ?? 0,
      fuzzy: pt.fuzzy ?? pt.fuzzy_count ?? 0,
      gear: pt.gear ?? pt.gear_count ?? 0,
      rpm: pt.rpm ?? pt.rpm_count ?? 0
    }));

    const normalizedData = {
      ...data,
      timeline
    };

    // 전체 결과 보관 — 모든 탭이 이 값을 읽고, 새 업로드 전까지 유지된다.
    setAnalysisResult(normalizedData);

    const session = normalizedData.session || {};
    const classDist = normalizedData.class_dist || [];

    setTotalNormalCount(session.normal_frames || 0);
    setTotalAttackCount(session.attack_frames || 0);

    // 위협 레벨
    const detRate = session.detection_rate || 0;
    setThreatLevel(detRate > 10 ? "CRITICAL" : detRate > 0 ? "WARNING" : "LOW");

    // 공격 분포 (도넛 차트)
    const distMap = { Normal: 0, DoS: 0, Fuzzy: 0, Spoofing: 0 };
    classDist.forEach(({ label, count }) => {
      if (label === "Normal") distMap.Normal += count;
      else if (label === "DoS") distMap.DoS += count;
      else if (label === "Fuzzy") distMap.Fuzzy += count;
      else distMap.Spoofing += count; // Gear / RPM → Spoofing 버킷
    });
    setAttackDistribution(distMap);

    // 라인 차트용 데이터
    const base = new Date();
    const chartPoints = timeline.map((pt, idx) => {
      const t = new Date(base.getTime() + idx * 1000);
      const hh = String(t.getHours()).padStart(2, "0");
      const mm = String(t.getMinutes()).padStart(2, "0");
      const ss = String(t.getSeconds()).padStart(2, "0");
      return {
        time: `${hh}:${mm}:${ss}`,
        frequency: pt.attack_pct || 0,
        entropy: pt.attack_count > 0 ? 5.0 : 0.5,
        isAttack: pt.attack_count > 0,
      };
    });
    setChartData(chartPoints);

    if (chartPoints.length > 0) {
      setCurrentTime(chartPoints[chartPoints.length - 1].time);
    }

    parsedDataRef.current = timeline.map((pt, idx) => ({
      time: String(idx),
      totalPackets: pt.total_count || 0,
      attackCount: pt.attack_count || 0,
      attackPercentage: pt.attack_pct || 0,
      samplePayload: "",
    }));

    // 버킷 타임라인 계산 (재생은 버튼으로 수동 시작)
    const bucketed = buildBucketedTimeline(timeline);
    setBucketedTimeline(bucketed);
    setPlaybackCount(0);

    setSimState("FINISHED");
  };

  async function loadAnomalies(sessionId, page = 0, filter = "") {
    if (!sessionId) return;
    setAnomalyLoading(true);
    try {
      const offset = page * ANOMALY_PAGE_SIZE;
      const params = new URLSearchParams({ limit: ANOMALY_PAGE_SIZE, offset });
      if (filter) params.append("attack_type", filter);

      const res = await fetch(
        `http://localhost:8001/api/sessions/${sessionId}/anomalies?${params}`,
      );

      if (!res.ok) return;

      const data = await res.json();

      setAnomalyItems(data.items || []);
      setAnomalyTotal(data.total || 0);
    } catch (err) {
      console.warn("loadAnomalies error:", err);
    } finally {
      setAnomalyLoading(false);
    }
  }

  // 폴링: 백엔드 분석 상태 주기적 확인
  const startPolling = (sessionId) => {
    stopPolling();
    pollingRef.current = setInterval(async () => {
      try {
        const res = await fetch(
          `http://localhost:8001/api/sessions/${sessionId}`,
        );
        if (!res.ok) return;
        const s = await res.json();

        // 백엔드 값이 smooth 추정치보다 앞서 있으면 그걸로 덮어씀
        setAnalysisProgress((prev) => Math.max(prev, s.progress || 0));
        // 백엔드 ETA를 받으면 로컬 카운트다운 리셋
        const backendEta = s.eta_seconds || 0;
        setAnalysisEta(backendEta);
        if (backendEta > 0) resetEtaCountdown(backendEta);

        if (s.status === "DONE") {
          stopPolling();
          stopSmoothProgress();
          stopEtaCountdown();
          setDisplayEta(0);
          setAnalysisProgress(100);

          const resData = await fetch(
            `http://localhost:8001/api/sessions/${sessionId}/results`,
          );

          if (resData.ok) {
            const data = await resData.json();
            applyAnalysisResults(data);

            const sid = (data.session || {}).id;
            if (sid) {
              setAnomalyPage(0);
              setAnomalyFilter("");
              loadAnomalies(sid, 0, "");
            }
          }
        } else if (s.status === "ERROR") {
          stopPolling();
          stopSmoothProgress();
          stopEtaCountdown();
          setDisplayEta(0);
          setAnalysisError(s.error_msg || "분석 중 오류가 발생했습니다.");
          setSimState("FORMAT_ERROR");
        }
      } catch (err) {
        console.warn("폴링 오류:", err);
      }
    }, 1500);
  };

  // 파일 업로드 핸들러 (다중 포맷 지원)
  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const allowed = [".csv", ".xlsx", ".xls", ".parquet", ".zip"];
    const ext = "." + file.name.split(".").pop().toLowerCase();
    if (!allowed.includes(ext)) {
      alert(`지원하지 않는 파일 형식입니다.\n허용 형식: ${allowed.join(", ")}`);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    if (file.size > 1024 * 1024 * 1024) {
      alert("파일 크기가 1GB를 초과합니다.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    stopSmoothProgress();
    stopPlayback();
    stopEtaCountdown();
    setDisplayEta(0);
    setRawFile(file);
    setUploadedFileName(file.name);
    setUploadedFileSize((file.size / (1024 * 1024)).toFixed(2));
    setAnalysisProgress(0);
    setAnalysisEta(0);
    setAnalysisError("");
    // 새 파일 업로드 시점에만 직전 분석 결과를 초기화한다.
    setAnalysisResult(null);
    setBucketedTimeline([]);
    setPlaybackCount(0);
    setIsPlaying(false);
    setChartData([]);
    setTotalNormalCount(0);
    setTotalAttackCount(0);
    setSimState("ANALYZING");

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch("http://localhost:8001/api/upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "업로드 실패");
      }

      setAnalysisSessionId(data.session_id);
      setAnalysisEta(data.estimated_seconds || 0);
      startSmoothProgress(data.estimated_seconds || 10);
      startPolling(data.session_id);
    } catch (err) {
      console.warn(
        "FastAPI 연결 실패, 클라이언트 분석으로 대체합니다:",
        err.message,
      );
      // CSV인 경우에만 클라이언트 폴백
      if (ext === ".csv") {
        setSimState("READY");
      } else {
        setAnalysisError(`서버 연결 실패: ${err.message}`);
        setSimState("FORMAT_ERROR");
      }
    }
  };

  const handleStartAnalysis = () => {
    if (!rawFile) {
      setSimState("FORMAT_ERROR");
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target.result;
      const lines = text.split("\n").filter((line) => line.trim() !== ""); // 빈 줄 제거
      const firstLine = lines[0].replace(/\r/g, "");

      // DoS-3 규격 헤더 확인
      const isValid =
        firstLine.includes("timestamp") &&
        firstLine.includes("arbitration_id") &&
        firstLine.includes("data_field") &&
        firstLine.includes("attack");

      if (!isValid) {
        setSimState("FORMAT_ERROR");
        return;
      }

      // --- [데이터 파싱 및 1초 단위 그룹화 로직] ---
      const groupedData = [];
      let currentGroup = null;

      // 두 번째 줄(인덱스 1)부터 실제 데이터 순회
      for (let i = 1; i < lines.length; i++) {
        const columns = lines[i].replace(/\r/g, "").split(",");
        if (columns.length < 4) continue;

        // 소수점 버림 처리하여 완벽한 '정수 1초' 단위로 통일
        const ts = Math.floor(Number(columns[0])).toString();
        const isAttack = columns[3].trim() === "1";

        // 새로운 1초 시간대를 만나면 이전 그룹 마감 및 새 그룹 생성
        if (!currentGroup || currentGroup.time !== ts) {
          // 이전 그룹이 있었다면 에러율(%)을 계산하여 확정
          if (currentGroup) {
            currentGroup.attackPercentage =
              (currentGroup.attackCount / currentGroup.totalPackets) * 100;
            groupedData.push(currentGroup);
          }
          currentGroup = {
            time: ts,
            totalPackets: 0,
            attackCount: 0,
            attackPercentage: 0, // 백분율 저장소 추가
            samplePayload: columns[2],
          };
        }

        currentGroup.totalPackets += 1;
        if (isAttack) currentGroup.attackCount += 1;
      }

      // 마지막 그룹 마감 처리
      if (currentGroup) {
        currentGroup.attackPercentage =
          (currentGroup.attackCount / currentGroup.totalPackets) * 100;
        groupedData.push(currentGroup);
      }

      // 완성된 그룹 데이터를 Ref에 저장 후 시뮬레이션 가동
      parsedDataRef.current = groupedData;
      startSimulation();
    };
    reader.readAsText(rawFile);
  };

  // --- 4. 1초 단위 실제 데이터 기반 시뮬레이터 가동 함수 ---
  const startSimulation = () => {
    if (simInterval.current) clearInterval(simInterval.current);

    // 초기화 및 구동 상태 전환
    setSimState("RUNNING");
    dataIndex.current = 0;
    setChartData([]);
    setThreatLevel("LOW");
    setTotalNormalCount(0);
    setTotalAttackCount(0);

    // [💡 핵심 추가] [분석 시작]을 누른 바로 '현재 실제 시간'을 기준점으로 기록
    baseActualTimeRef.current = new Date();

    // 0.1초(100ms) 주기로 파싱된 그룹 데이터를 꺼내어 화면 동시 갱신
    simInterval.current = setInterval(() => {
      const idx = dataIndex.current;
      const dataset = parsedDataRef.current;

      // 모든 시간대 순회 완료 시 종료
      if (idx >= dataset.length) {
        clearInterval(simInterval.current);
        setSimState("FINISHED");
        setThreatLevel("LOW");
        return;
      }

      const currentSecondData = dataset[idx];

      // --- [💡 시간 자동 변환 알고리즘 적용] ---
      // 1. 분석 시작 버튼을 누른 기준 시각 복사
      const calculatedTime = new Date(baseActualTimeRef.current.getTime());

      // 2. 파일의 시작 지점(index 0)으로부터 현재 몇 초가 흘렀는지(idx)를 실제 시간에 더함
      calculatedTime.setSeconds(calculatedTime.getSeconds() + idx);

      // 3. 변환된 시간을 "HH:MM:SS" 예쁜 문자열 포맷으로 파싱
      const hours = String(calculatedTime.getHours()).padStart(2, "0");
      const minutes = String(calculatedTime.getMinutes()).padStart(2, "0");
      const seconds = String(calculatedTime.getSeconds()).padStart(2, "0");
      const formattedTime = `${hours}:${minutes}:${seconds}`;

      // 4. 화면 좌측 상단의 '마지막 탐지 시간' 상태값 갱신
      setCurrentTime(formattedTime);

      // 1) 좌측 실시간 선형 차트 데이터 누적 (차트 가로축 이름도 포맷팅된 시간으로 연동 가능)
      setChartData((prev) => [
        ...prev,
        {
          time: formattedTime, // 숫자가 아닌 변환된 시간 매핑
          frequency: currentSecondData.attackPercentage,
          entropy: currentSecondData.attackCount > 0 ? 5.0 : 0.5,
          isAttack: currentSecondData.attackCount > 0,
        },
      ]);

      // 2) 우측 도넛 그래프용 누적 패킷 수 실시간 가산
      const currentAttack = currentSecondData.attackCount;
      const currentNormal = currentSecondData.totalPackets - currentAttack;

      setTotalAttackCount((prev) => prev + currentAttack);
      setTotalNormalCount((prev) => prev + currentNormal);

      // 3) 해킹 공격 탐지 시 경고등 제어
      if (currentAttack > 0) {
        setThreatLevel("CRITICAL");
      } else {
        setThreatLevel("LOW");
      }

      dataIndex.current += 1;
    }, 100);
  };

  // 컴포넌트가 화면에서 제거(Unmount)될 때 타이머 찌꺼기를 확실하게 죽여 메모리 누수를 예방합니다.
  useEffect(() => {
    return () => {
      if (simInterval.current) clearInterval(simInterval.current);
      stopSmoothProgress();
      stopPlayback();
      stopEtaCountdown();
    };
  }, []);
  // --- 5. 인증 및 공통 유틸리티 이벤트 핸들러 ---

  const downloadExport = async (kind) => {
    if (!analysisSessionId) {
      alert("먼저 분석을 완료하세요.");
      return;
    }
    if (downloadingKind) return;
    setDownloadingKind(kind);
    try {
      const ext = kind === "csv" ? "csv" : kind === "json" ? "json" : "report.pdf";
      const role = (loggedInUser || "").toLowerCase() === "admin" ? "admin" : "user";
      const url = `http://localhost:8001/api/sessions/${analysisSessionId}/export/${ext}?role=${role}`;
      const res = await fetch(url);
      if (!res.ok) {
        let msg = `다운로드 실패 (HTTP ${res.status})`;
        try { const j = await res.json(); if (j.detail) msg = j.detail; } catch {}
        alert(msg);
        return;
      }
      const blob = await res.blob();
      const cd = res.headers.get("Content-Disposition") || "";
      const utf8Match = cd.match(/filename\*=UTF-8''([^;]+)/i);
      const asciiMatch = cd.match(/filename="([^"]+)"/i);
      const defaultName = `report_session${analysisSessionId}.${ext === "report.pdf" ? "pdf" : ext}`;
      const filename = utf8Match
        ? decodeURIComponent(utf8Match[1])
        : asciiMatch ? asciiMatch[1] : defaultName;
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
    } catch (e) {
      alert(`다운로드 오류: ${e.message}`);
    } finally {
      setDownloadingKind(null);
    }
  };

  const handlePdfDownload = () => downloadExport("pdf");
  const handleVisPdfDownload = () => downloadExport("pdf");

  // --- 분석 이력 다중선택·삭제·정렬 핸들러 ---
  const toggleSelect = (id) => {
    setSelectedSessions((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = (sessionList) => {
    if (selectedSessions.length === sessionList.length) {
      setSelectedSessions([]);
    } else {
      setSelectedSessions(sessionList.map((s) => s.id));
    }
  };

  const deleteSelected = async () => {
    if (selectedSessions.length === 0) return;
    if (!window.confirm(`선택한 ${selectedSessions.length}개 이력을 삭제하시겠습니까?`)) return;
    await Promise.all(
      selectedSessions.map((id) =>
        fetch(`http://localhost:8001/api/sessions/${id}`, { method: "DELETE" })
      )
    );
    setSelectedSessions([]);
    const res = await fetch("http://localhost:8001/api/sessions");
    if (res.ok) setSessions(await res.json());
  };

  const handleSort = (key) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const getSortedSessions = () => {
    if (!sortKey) return sessions;
    return [...sessions].sort((a, b) => {
      let va = a[sortKey], vb = b[sortKey];
      if (sortKey === "created_at") { va = new Date(va); vb = new Date(vb); }
      else { va = Number(va) || 0; vb = Number(vb) || 0; }
      return sortDir === "asc" ? (va > vb ? 1 : -1) : (va < vb ? 1 : -1);
    });
  };

  const handleLogout = () => {
    setIsLoggedIn(false);
    setLoggedInUser("");
    setLoginId("");
    setLoginPw("");
    setCurrentMenu("HOME");

    // 타이머 및 폴링 정리
    if (simInterval.current) {
      clearInterval(simInterval.current);
      simInterval.current = null;
    }
    stopPolling();
    setAnalysisSessionId(null);
    setAnalysisProgress(0);
    setAnalysisEta(0);
    setAnalysisError("");

    setSimState("IDLE");
    setThreatLevel("LOW");
    setChartData([]);
  };

  const handleLogin = async (e) => {
    if (e) e.preventDefault();
    setIsLoggedIn(true);
    setLoggedInUser(loginId || "Operator");
  };

  // --- 8. 렌더링 영역 (JSP와 같이 HTML 구조를 그리는 구역) ---
  return (
    <div className="app-container">
      {/* 
        ========================================================================
          [화면 1] RT-ADS | 보안 로그인 화면 (로그인하지 않았을 때만 렌더링)
        ========================================================================
      */}
      {!isLoggedIn ? (
        <div className="login-screen" style={{ position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', width: '100%', margin: 0, padding: 0, overflow: 'hidden' }}>
          {/* 상단 보안 모니터링 라벨 */}
          <div className="login-header-label" style={{ position: 'absolute', top: '2rem', left: '2rem' }}>
            <span>SYSTEM_STATUS: SECURE_INITIALIZING</span>
          </div>

          {/* 중앙 로그인 카드 */}
          <div className="login-card" style={{ margin: 0 }}>
            {/* 로고 영역 */}
            <div className="login-logo" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '110px', overflow: 'hidden', marginBottom: '1.5rem', position: 'relative' }}>
              <img 
                src={logoBiBlack} 
                alt="RT-ADS Logo" 
                style={{ 
                  width: '320px', 
                  height: 'auto', 
                  objectFit: 'contain', 
                  mixBlendMode: 'screen',
                  marginTop: '-10px',
                  display: 'block'
                }} 
              />
            </div>

            {/* 조건부 렌더링에 따른 서브 로그인 폼 (시안 및 기증 기능 연동) */}
            {loginView === "LOGIN" && (
              <form onSubmit={handleLogin} className="login-form">
                <div className="form-group">
                  <label className="form-label">아이디 / ID</label>
                  <div className="input-container">
                    <span className="input-icon">
                      <User size={18} />
                    </span>
                    <input
                      type="text"
                      placeholder="User ID를 입력하세요"
                      value={loginId}
                      onChange={(e) => setLoginId(e.target.value)}
                      className="input-field"
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">비밀번호 / PASSWORD</label>
                  <div className="input-container">
                    <span className="input-icon">
                      <Lock size={18} />
                    </span>
                    <input
                      type={showPw ? "text" : "password"}
                      placeholder="비밀번호를 입력하세요"
                      value={loginPw}
                      onChange={(e) => setLoginPw(e.target.value)}
                      className="input-field"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw(!showPw)}
                      className="password-toggle-btn"
                    >
                      {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isAuthenticating}
                  className="btn-login"
                >
                  {isAuthenticating ? "로그인 인증 중..." : "로그인"}
                </button>

                <div className="login-links">
                  <span
                    className="login-link-item"
                    onClick={() => setLoginView("REGISTER")}
                  >
                    회원가입
                  </span>
                  <span>|</span>
                  <span
                    className="login-link-item"
                    onClick={() => setLoginView("FIND_ID")}
                  >
                    아이디 찾기
                  </span>
                  <span>|</span>
                  <span
                    className="login-link-item"
                    onClick={() => setLoginView("FIND_PW")}
                  >
                    비밀번호 찾기
                  </span>
                </div>
              </form>
            )}

            {loginView === "REGISTER" && (
              <form onSubmit={handleRegister} className="login-form">
                <div className="form-group">
                  <label className="form-label">사원번호 / EMPLOYEE ID</label>
                  <input
                    type="text"
                    placeholder="사원번호를 입력하세요"
                    value={regEmpId}
                    onChange={(e) => setRegEmpId(e.target.value)}
                    className="input-field"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">이름 / NAME</label>
                  <input
                    type="text"
                    placeholder="이름을 입력하세요"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    className="input-field"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">새로운 아이디 / USER ID</label>
                  <input
                    type="text"
                    placeholder="새로운 ID를 입력하세요"
                    value={regId}
                    onChange={(e) => setRegId(e.target.value)}
                    className="input-field"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">비밀번호 / PASSWORD</label>
                  <input
                    type="password"
                    placeholder="비밀번호를 입력하세요"
                    value={regPw}
                    onChange={(e) => setRegPw(e.target.value)}
                    className="input-field"
                  />
                </div>
                <button type="submit" className="btn-login">
                  가입 완료
                </button>
                <div
                  className="login-links"
                  style={{ justifyContent: "center", marginTop: "1.25rem" }}
                >
                  <span
                    className="login-link-item"
                    onClick={() => {
                      setRegEmpId("");
                      setRegName("");
                      setRegId("");
                      setRegPw("");
                      setLoginView("LOGIN");
                    }}
                  >
                    로그인 화면으로 돌아가기
                  </span>
                </div>
              </form>
            )}

            {loginView === "FIND_ID" && (
              <form onSubmit={handleFindId} className="login-form">
                <div className="form-group">
                  <label className="form-label">등록된 이메일 / EMAIL</label>
                  <input
                    type="email"
                    placeholder="email@company.com"
                    value={findIdEmail}
                    onChange={(e) => setFindIdEmail(e.target.value)}
                    className="input-field"
                  />
                </div>
                <button type="submit" className="btn-login">
                  아이디 조회
                </button>
                <div
                  className="login-links"
                  style={{ justifyContent: "center", marginTop: "1.25rem" }}
                >
                  <span
                    className="login-link-item"
                    onClick={() => {
                      setFindIdEmail("");
                      setLoginView("LOGIN");
                    }}
                  >
                    로그인 화면으로 돌아가기
                  </span>
                </div>
              </form>
            )}

            {loginView === "FIND_PW" && (
              <form onSubmit={handleFindPw} className="login-form">
                <div className="form-group">
                  <label className="form-label">아이디 / USER ID</label>
                  <input
                    type="text"
                    placeholder="아이디를 입력하세요"
                    value={findPwId}
                    onChange={(e) => setFindPwId(e.target.value)}
                    className="input-field"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">등록된 이메일 / EMAIL</label>
                  <input
                    type="email"
                    placeholder="email@company.com"
                    value={findPwEmail}
                    onChange={(e) => setFindPwEmail(e.target.value)}
                    className="input-field"
                  />
                </div>
                <button type="submit" className="btn-login">
                  비밀번호 찾기
                </button>
                <div
                  className="login-links"
                  style={{ justifyContent: "center", marginTop: "1.25rem" }}
                >
                  <span
                    className="login-link-item"
                    onClick={() => {
                      setFindPwId("");
                      setFindPwEmail("");
                      setLoginView("LOGIN");
                    }}
                  >
                    로그인 화면으로 돌아가기
                  </span>
                </div>
              </form>
            )}
          </div>

          {/* 푸터 저작권 라벨 */}
          <div
            className="login-header-label"
            style={{ textAlign: "center", fontSize: "10px", position: 'absolute', bottom: '2rem', left: '50%', transform: 'translateX(-50%)', width: '100%' }}
          >
            RT-ADS SECURE TERMINAL V4.2.0 • RESTRICTED ACCESS
          </div>
        </div>
      ) : (
        /* ========================================================================
            [화면 2] RT-ADS | 메인 대시보드 화면 (로그인 성공 시 렌더링)
           ========================================================================
        */
        <div
          className="dashboard-screen"
          style={{
            display: "flex",
            height: "100vh",
            width: "100%",
            overflow: "hidden",
          }}
        >
          {/* 좌측 사이드바 */}
          <Sidebar
            currentMenu={currentMenu}
            setCurrentMenu={setCurrentMenu}
            loggedInUser={loggedInUser}
            handleLogout={handleLogout}
            onHistoryClick={() => {
              setCurrentMenu("HISTORY");
              setSessionsLoading(true);
              fetch("http://localhost:8001/api/sessions")
                .then((r) => (r.ok ? r.json() : []))
                .then((d) => {
                  setSessions(d);
                  setSessionsLoading(false);
                })
                .catch(() => setSessionsLoading(false));
            }}
          />

          {/* 우측 메인 콘텐츠 공간 */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              flex: 1,
              overflow: "hidden",
            }}
          >
            {/* 상단 헤더 */}
            <Header
              currentMenu={currentMenu}
              threatLevel={threatLevel}
              currentTime={currentTime}
              simState={simState}
              isPlaying={isPlaying}
              handlePlayPause={handlePlayPause}
              handleReset={handleReset}
              handleFileChange={handleFileChange}
              fileInputRef={fileInputRef}
              uploadedFileName={uploadedFileName}
              totalNormalCount={totalNormalCount}
              totalAttackCount={totalAttackCount}
            />

            {/* 본문 페이지 뷰 */}
            <main
              className="content-body"
              style={{ flex: 1, padding: "0.5rem", paddingTop: "0px", overflowY: "auto" }}
            >
              {currentMenu === "HOME" && (
                <DashboardPage
                  threatLevel={threatLevel}
                  currentTime={currentTime}
                  setCurrentMenu={setCurrentMenu}
                  simState={simState}
                  setSimState={setSimState}
                  uploadedFileName={uploadedFileName}
                  uploadedFileSize={uploadedFileSize}
                  analysisProgress={analysisProgress}
                  displayEta={displayEta}
                  analysisError={analysisError}
                  fileInputRef={fileInputRef}
                  handleFileChange={handleFileChange}
                  handleStartAnalysis={handleStartAnalysis}
                  bucketedTimeline={bucketedTimeline}
                  playbackCount={playbackCount}
                  isPlaying={isPlaying}
                  handlePlayPause={handlePlayPause}
                  handleReplay={handleReplay}
                  handleStop={handleStop}
                  analysisResult={analysisResult}
                  totalNormalCount={totalNormalCount}
                  totalAttackCount={totalAttackCount}
                />
              )}
              {currentMenu === "CAN_TRAFFIC" && (
                <TrafficMonitoringPage analysisResult={analysisResult} />
              )}
              {currentMenu === "RESPONSE_STATUS" && (
                <DetailAnalysisPage
                  analysisSessionId={analysisSessionId}
                  anomalyItems={anomalyItems}
                  anomalyTotal={anomalyTotal}
                  anomalyPage={anomalyPage}
                  setAnomalyPage={setAnomalyPage}
                  anomalyFilter={anomalyFilter}
                  setAnomalyFilter={setAnomalyFilter}
                  anomalyLoading={anomalyLoading}
                  loadAnomalies={loadAnomalies}
                  downloadExport={downloadExport}
                  downloadingKind={downloadingKind}
                />
              )}
              {currentMenu === "HISTORY" && (
                <HistoryPage
                  sessions={getSortedSessions()}
                  sessionsLoading={sessionsLoading}
                  selectedSessions={selectedSessions}
                  toggleSelect={toggleSelect}
                  toggleSelectAll={toggleSelectAll}
                  deleteSelected={deleteSelected}
                  sortKey={sortKey}
                  sortDir={sortDir}
                  handleSort={handleSort}
                  loadSession={async (id) => {
                    try {
                      const res = await fetch(
                        `http://localhost:8001/api/sessions/${id}/results`,
                      );
                      if (res.ok) {
                        const data = await res.json();
                        applyAnalysisResults(data);
                        setAnalysisSessionId(id);
                        setAnomalyPage(0);
                        setAnomalyFilter("");
                        loadAnomalies(id, 0, "");
                        setCurrentMenu("HOME");
                      }
                    } catch (e) {
                      console.warn("이력 세션 로드 실패:", e);
                    }
                  }}
                />
              )}
              {currentMenu === "FILE_VALIDATION" && (
                <FileValidationPage analysisResult={analysisResult} />
              )}
              {currentMenu === "SETTING" && (
                <SettingsPage
                  dosThreshold={dosThreshold}
                  setDosThreshold={setDosThreshold}
                  entropyThreshold={entropyThreshold}
                  setEntropyThreshold={setEntropyThreshold}
                />
              )}
            </main>

          </div>
        </div>
      )}
    </div>
  );
}
