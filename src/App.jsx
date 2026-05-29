import React, { useState, useEffect, useRef } from 'react';
// Lucide React는 최신 웹앱에서 아주 즐겨 쓰는 깔끔하고 가벼운 아이콘 라이브러리입니다.
import { 
  Shield, 
  Upload, 
  Lock, 
  User, 
  Eye, 
  EyeOff, 
  Settings, 
  Home, 
  Activity, 
  AlertTriangle, 
  Clock, 
  CheckCircle, 
  FileText,
  Play,
  RotateCcw,
  Sparkles,
  Network
} from 'lucide-react';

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
  const [loginView, setLoginView] = useState('LOGIN'); // 로그인 서브 화면 상태 ('LOGIN', 'REGISTER', 'FIND_ID', 'FIND_PW')
  const [loginId, setLoginId] = useState('');          // 사용자가 입력한 ID
  const [loginPw, setLoginPw] = useState('');          // 사용자가 입력한 PW
  const [showPw, setShowPw] = useState(false);        // 비밀번호 보이기/숨기기 토글
  const [isAuthenticating, setIsAuthenticating] = useState(false); // 로그인 로딩 상태 (스피너 제어)
  
  // 회원가입 및 찾기 화면 전용 상태 변수
  const [regEmpId, setRegEmpId] = useState('');
  const [regName, setRegName] = useState('');
  const [regId, setRegId] = useState('');
  const [regPw, setRegPw] = useState('');
  const [findIdEmail, setFindIdEmail] = useState('');
  const [findPwId, setFindPwId] = useState('');
  const [findPwEmail, setFindPwEmail] = useState('');
  // 멀티페이지 및 역할 기반 접근 제어 상태
  const [loggedInUser, setLoggedInUser] = useState(''); // 로그인한 사용자 ID 보관
  const [currentMenu, setCurrentMenu] = useState('HOME'); // 대시보드 내 활성화된 메뉴 탭
  
  // 관리자 세팅 임계치 연동 상태값
  const [dosThreshold, setDosThreshold] = useState(100); // DoS 감지 빈도 임계값 (Hz)
  const [entropyThreshold, setEntropyThreshold] = useState(4.0); // 스푸핑 감지 엔트로피 임계값
  
  // 시뮬레이션 관련 상태
  const [simState, setSimState] = useState('IDLE'); // 시뮬레이터 상태: 'IDLE'(대기), 'RUNNING'(주행중), 'FINISHED'(분석 완료)
  const [currentTime, setCurrentTime] = useState('대기 중'); // 마지막 탐지 시간
  const [threatLevel, setThreatLevel] = useState('LOW');   // 현재 위협 수준: LOW, WARNING, CRITICAL
  const [activeTab, setActiveTab] = useState('FREQUENCY'); // 차트 전환용 탭: 'FREQUENCY'(빈도수), 'ENTROPY'(무질서도)
  
  // 대응 상태 누적 카운터 (회원님의 하단 4개 카드 정보)
  const [preventCount, setPreventCount] = useState(0); // 공격 방지 누적 건수
  const [dropCount, setDropCount] = useState(0);       // 차단 성공 누적 건수
  const [suspiciousCount, setSuspiciousCount] = useState(0); // 의심스러운 활동 건수
  const [avgLatency, setAvgLatency] = useState(0.0);   // 평균 대응 시간 (초)
  
  // 공격 유형 분포 데이터 (원형 그래프용 실시간 비율 및 누적 데이터)
  const [attackDistribution, setAttackDistribution] = useState({
    Normal: 100,
    DoS: 0,
    Fuzzy: 0,
    Spoofing: 0
  });

  // 실시간 차트 렌더링용 패킷 데이터 이력 저장소
  const [chartData, setChartData] = useState([]); // 실시간 흐르는 좌표들을 담을 배열
  
  const simInterval = useRef(null); // 시뮬레이션 타이머 참조값 보관용 변수
  const dataIndex = useRef(0);      // 현재 시뮬레이션 중인 데이터 행(Row) 인덱스

  // --- 2. 모의 주행 CAN 로그 데이터셋 (Mock Dataset) ---
  // 현대차 통신 규격을 반영하여 normal 주행 중 DoS 공격과 RPM Spoofing 해킹이 들어오는 상황을 정교하게 모사한 데이터셋입니다.
  const mockCanLog = [
    // [정상 주행 구간 - Normal]
    { id: '0316', payload: '05 21 68 09 21 21 00 6f', entropy: 0.35, isAttack: false, type: 'Normal', time: '14:25:01' },
    { id: '018F', payload: 'fe 5b 00 00 00 3c 00 00', entropy: 0.41, isAttack: false, type: 'Normal', time: '14:25:02' },
    { id: '02B0', payload: '12 00 24 fc 00 00 00 00', entropy: 0.28, isAttack: false, type: 'Normal', time: '14:25:03' },
    { id: '0316', payload: '05 23 68 09 21 21 00 6f', entropy: 0.36, isAttack: false, type: 'Normal', time: '14:25:04' },
    
    // [1단계 습격: DoS 공격 침투 - ID 0000 패킷의 비정상적 주파수 폭증]
    { id: '0000', payload: '00 00 00 00 00 00 00 00', entropy: 0.12, isAttack: true, type: 'DoS', time: '14:25:05' },
    { id: '0000', payload: '00 00 00 00 00 00 00 00', entropy: 0.12, isAttack: true, type: 'DoS', time: '14:25:06' },
    { id: '0000', payload: '00 00 00 00 00 00 00 00', entropy: 0.12, isAttack: true, type: 'DoS', time: '14:25:07' },
    { id: '0000', payload: '00 00 00 00 00 00 00 00', entropy: 0.12, isAttack: true, type: 'DoS', time: '14:25:08' },
    
    // [정상 회복 구간]
    { id: '0316', payload: '05 25 68 09 21 21 00 6f', entropy: 0.38, isAttack: false, type: 'Normal', time: '14:25:09' },
    { id: '02B0', payload: '12 00 25 fc 00 00 00 00', entropy: 0.29, isAttack: false, type: 'Normal', time: '14:25:10' },
    
    // [2단계 습격: RPM Spoofing 위장 공격 - 페이로드 급격 변조 및 높은 엔트로피 검출]
    { id: '0316', payload: 'ff ff 00 00 00 00 00 00', entropy: 4.85, isAttack: true, type: 'Spoofing', time: '14:25:11' },
    { id: '0316', payload: 'ff ff 00 00 00 00 00 00', entropy: 4.88, isAttack: true, type: 'Spoofing', time: '14:25:12' },
    { id: '018F', payload: 'ff ff 00 00 00 00 00 00', entropy: 4.92, isAttack: true, type: 'Spoofing', time: '14:25:13' },
    
    // [안전 주행 및 정지 유도 - Normal 마무리]
    { id: '0316', payload: '05 00 68 09 21 21 00 6f', entropy: 0.32, isAttack: false, type: 'Normal', time: '14:25:14' },
    { id: '02B0', payload: '12 00 00 fc 00 00 00 00', entropy: 0.25, isAttack: false, type: 'Normal', time: '14:25:15' }
  ];

  const handleLogin = (e) => {
    e.preventDefault(); // HTML 기본 전송 액션을 막아 페이지 리로드를 방지합니다.
    if (!loginId || !loginPw) {
      alert('아이디와 비밀번호를 입력해 주세요!');
      return;
    }
    
    // 회원님이 설계하신 '1초 보안 로딩 스피너' 연출입니다.
    setIsAuthenticating(true);
    setTimeout(() => {
      setIsAuthenticating(false);
      setLoggedInUser(loginId); // 로그인 아이디 저장!
      setCurrentMenu('HOME');   // 메인 화면을 첫 페이지로 설정!
      setIsLoggedIn(true); // 1초 뒤 메인 대시보드로 자연스럽게 페이드인 진입
    }, 1000);
  };

  const handleRegister = (e) => {
    e.preventDefault();
    if (!regEmpId.trim() || !regName.trim() || !regId.trim() || !regPw.trim()) {
      alert('모든 필드(사원번호, 이름, 아이디, 비밀번호)를 입력해 주세요!');
      return;
    }
    alert(`회원가입 신청이 완료되었습니다.\n\n사원번호: ${regEmpId}\n이름: ${regName}\n아이디: ${regId}\n\n관리자 승인 대기 상태입니다.`);
    setRegEmpId('');
    setRegName('');
    setRegId('');
    setRegPw('');
    setLoginView('LOGIN');
  };

  const handleFindId = (e) => {
    e.preventDefault();
    if (!findIdEmail.trim()) {
      alert('등록된 이메일 주소를 입력해 주세요!');
      return;
    }
    alert(`등록된 이메일 주소(${findIdEmail})로 아이디 정보를 발송해 드렸습니다.`);
    setFindIdEmail('');
    setLoginView('LOGIN');
  };

  const handleFindPw = (e) => {
    e.preventDefault();
    if (!findPwId.trim() || !findPwEmail.trim()) {
      alert('아이디와 이메일 주소를 모두 입력해 주세요!');
      return;
    }
    alert(`아이디 ${findPwId}의 임시 비밀번호 재설정 메일이 이메일 주소(${findPwEmail})로 성공적으로 전송되었습니다.`);
    setFindPwId('');
    setFindPwEmail('');
    setLoginView('LOGIN');
  };

  // --- 4. 모의 주행 시뮬레이터 가동 함수 ---
  const startSimulation = () => {
    // 혹시라도 이미 돌고 있는 타이머가 있다면 깨끗하게 종료합니다.
    if (simInterval.current) clearInterval(simInterval.current);
    
    // 초기화 작업
    setSimState('RUNNING');
    dataIndex.current = 0;
    setChartData([]);
    setPreventCount(0);
    setDropCount(0);
    setSuspiciousCount(0);
    setAvgLatency(0.0);
    setThreatLevel('LOW');
    setAttackDistribution({ Normal: 100, DoS: 0, Fuzzy: 0, Spoofing: 0 });

    // 1초(1000ms) 주기로 CAN 데이터를 한 줄씩 읽어나가며 화면을 실시간 갱신합니다.
    simInterval.current = setInterval(() => {
      const idx = dataIndex.current;
      
      // 모든 데이터 행을 다 읽었다면 시뮬레이션을 완료시킵니다.
      if (idx >= mockCanLog.length) {
        clearInterval(simInterval.current);
        setSimState('FINISHED'); // 최종 완료 상태 전환 -> PDF 다운로드 버튼 등장 트리거!
        setThreatLevel('LOW');
        return;
      }

      const packet = mockCanLog[idx];
      setCurrentTime(packet.time);

      // --- 실시간 차트 데이터 축적 로직 ---
      setChartData(prev => {
        const newData = [...prev, {
          time: packet.time,
          // 탭 선택에 따라 주파수값 혹은 엔트로피값을 동적으로 매핑합니다.
          frequency: packet.type === 'DoS' ? 120 + Math.random() * 30 : 40 + Math.random() * 10,
          entropy: packet.entropy,
          isAttack: packet.isAttack
        }];
        // 차트 스크롤 가독성을 위해 최신 10개의 데이터만 남기고 흘려보냅니다.
        if (newData.length > 10) newData.shift();
        return newData;
      });

      // --- 해킹 공격 감지 시 실시간 액티브 방어(Active Drop) 대응 카운팅 ---
      if (packet.isAttack) {
        setPreventCount(prev => prev + 1); // 공격 방지 카운팅
        setDropCount(prev => prev + 1);    // 섀도우 버퍼 차단 성공 카운팅
        setSuspiciousCount(prev => prev + 2); // 의심스러운 활동 추가
        setAvgLatency(parseFloat((0.15 + Math.random() * 0.1).toFixed(2))); // 0.15~0.25초 사이 실시간 대응 시간 표시
        
        // 공격 유형에 따른 위협 지수 경고등 점멸 제어
        if (packet.type === 'DoS') {
          setThreatLevel('WARNING'); // DoS 감지 시 오렌지 경고
          setAttackDistribution(prev => ({
            ...prev,
            Normal: Math.max(0, prev.Normal - 15),
            DoS: prev.DoS + 15
          }));
        } else if (packet.type === 'Spoofing') {
          setThreatLevel('CRITICAL'); // 스푸핑 감지 시 강렬한 네온 레드 경고
          setAttackDistribution(prev => ({
            ...prev,
            Normal: Math.max(0, prev.Normal - 15),
            Spoofing: prev.Spoofing + 15
          }));
        }
      } else {
        // 정상 패킷일 때의 평온한 복구
        setThreatLevel('LOW');
        setAttackDistribution(prev => ({
          ...prev,
          Normal: Math.min(100 - (prev.DoS + prev.Fuzzy + prev.Spoofing), prev.Normal + 2)
        }));
      }

      dataIndex.current += 1; // 다음 패킷 줄로 인덱스 증가
    }, 1000);
  };

  // 컴포넌트가 화면에서 제거(Unmount)될 때 타이머 찌꺼기를 확실하게 죽여 메모리 누수를 예방합니다.
  useEffect(() => {
    return () => {
      if (simInterval.current) clearInterval(simInterval.current);
    };
  }, []);

  // --- 5. PDF 보고서 출력 함수 (MVP 최종 완료 시나리오) ---
  const handlePdfDownload = () => {
    alert(`📄 [보안 감사 결과 보고서 - RT-DFR] PDF 출력이 완료되었습니다!\n\n- 총 탐지 및 차단 성공: ${dropCount}건\n- 시스템 보안 상태: 무결성 검증 통과 (100% 안전)`);
    // 브라우저의 기본 인쇄 시스템을 트리거하여 PDF 인쇄 창을 깔끔하게 열어줍니다.
    window.print();
  };

  // 데이터 시각화 전용 요약 PDF 다운로드 트리거
  const handleVisPdfDownload = () => {
    alert(`📄 [차량 통신망 보안 무결성 요약 보고서] PDF 출력이 완료되었습니다!\n\n- 모니터링 노드: ccOS Gateway 및 4대 서브시스템\n- 실시간 위협 감도: DoS ${dosThreshold}Hz / Entropy ${entropyThreshold} Shannon\n- 시스템 보안 무결성 지수: 100% 무결성 안전 유지`);
    window.print();
  };

  // 로그아웃 처리 함수 (세션 및 모든 시뮬레이션 상태 완벽 초기화)
  const handleLogout = () => {
    setIsLoggedIn(false);
    setLoggedInUser('');
    setLoginId('');
    setLoginPw('');
    setCurrentMenu('HOME');
    
    // 혹여나 돌고 있는 주행 시뮬레이터 타이머가 있다면 확실하게 제거
    if (simInterval.current) {
      clearInterval(simInterval.current);
      simInterval.current = null;
    }
    
    // 시뮬레이터 내부 관제 상태 안전 초기화
    setSimState('IDLE');
    setPreventCount(0);
    setDropCount(0);
    setSuspiciousCount(0);
    setAvgLatency(0.0);
    setThreatLevel('LOW');
    setChartData([]);
  };

  // --- [개별 탭 렌더링 함수군 - 모듈형 설계] ---

  // 1. HOME 탭 렌더링 (기존 대시보드 구조 - 단, 홈 화면 PDF 다운로드 버튼 완전히 제거됨)
  const renderHome = () => {
    return (
      <>
        {/* 1열: 최상단 요약 & 업로드 바 (회원님의 1열 배치 완벽 반영) */}
        <div className="top-row-grid">
          
          {/* 보안 상태 지표 카드 (Protected Card) */}
          <div className="status-card" onClick={() => setCurrentMenu('THREAT_LEVEL')} style={{ cursor: 'pointer' }}>
            <div className="status-info-group">
              <div className={`status-icon-box ${
                threatLevel === 'LOW' ? 'low' :
                threatLevel === 'WARNING' ? 'warning' : 'critical'
              }`}>
                <Shield size={36} />
              </div>
              <div className="status-text">
                <h3>
                  {threatLevel === 'LOW' && 'PROTECTED'}
                  {threatLevel === 'WARNING' && 'WARNING'}
                  {threatLevel === 'CRITICAL' && 'CRITICAL INTRUSION'}
                </h3>
                <p>
                  {threatLevel === 'LOW' && '시스템이 안전하게 보호되고 있습니다.'}
                  {threatLevel === 'WARNING' && '가짜 DoS 침해 신호가 감지되어 차단 중입니다.'}
                  {threatLevel === 'CRITICAL' && '비상 침입 감지! 변속기 위장 공격을 선제 격리했습니다.'}
                </p>
              </div>
            </div>

            {/* 우측 배지 지표 */}
            <div className="status-meta">
              <div style={{ fontSize: '10px', color: '#1e293b', fontFamily: 'monospace' }}>위협 수준</div>
              <span className={`badge-threat ${
                threatLevel === 'LOW' ? 'low' :
                threatLevel === 'WARNING' ? 'warning' : 'critical'
              }`}>
                {threatLevel}
              </span>
              <div style={{ fontSize: '10px', color: '#1e293b', fontFamily: 'monospace', marginTop: '8px' }}>마지막 탐지 시간</div>
              <div style={{ fontSize: '12px', color: '#1e293b', fontWeight: 'bold', fontFamily: 'monospace' }}>{currentTime}</div>
            </div>
          </div>

          {/* 📂 첨부파일 업로드 카드 (Upload Card) */}
          {/* 회원님의 직관적인 '상단 시선 배치' 요소를 살렸으며, PDF 다운로드 버튼 기능은 완전히 제외되어 정밀 모니터링에 집중합니다. */}
          <div className={`upload-card ${simState === 'IDLE' ? 'pulse' : ''}`}>
            <div className="upload-header">
              <div className="upload-title">
                <h4>첨부파일 업로드</h4>
                <p>MAX FILE SIZE: 10MB</p>
              </div>
            </div>

            {/* 중앙 드롭존 & 기동 컨트롤 */}
            <div className="dropzone-container">
              {simState === 'IDLE' && (
                <div className="dropzone">
                  <p style={{ fontWeight: 'bold', fontSize: '0.8rem', color: '#0f172a', margin: '0.25rem 0' }}>Drag & Drop or Click to Upload</p>
                  <p style={{ fontSize: '0.65rem', color: '#475569', marginBottom: '1rem' }}>MAX FILE SIZE: 10MB</p>
                  <button 
                    onClick={startSimulation}
                    className="btn-upload-action"
                  >
                    <span>UPLOAD FILE</span>
                  </button>
                </div>
              )}

              {simState === 'RUNNING' && (
                <div className="progress-container">
                  <div className="progress-header">
                    <span style={{ color: '#002c5f', fontWeight: 'bold' }}>실시간 주행 스트리밍 중...</span>
                    <span style={{ color: '#1e293b', fontFamily: 'monospace' }}>
                      {dataIndex.current} / {mockCanLog.length} 패킷
                    </span>
                  </div>
                  {/* 가시화 진행 상태 바 */}
                  <div className="progress-bar-bg">
                    <div 
                      className="progress-bar-fill"
                      style={{ width: `${(dataIndex.current / mockCanLog.length) * 100}%` }}
                    ></div>
                  </div>
                </div>
              )}

              {simState === 'FINISHED' && (
                <div className="completed-container">
                  <h5>주행 검사 분석 완료</h5>
                  <p>실증 데이터 로그 분석이 완수되었습니다.</p>
                  <button 
                    onClick={startSimulation}
                    className="btn-replay"
                  >
                    <RotateCcw size={10} />
                    <span>다시 재생</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 2열: 실시간 차트 & 공격 유형 도넛 차트 (회원님 메인 2열 레이아웃 완벽 이식) */}
        <div className="charts-grid">
          
          {/* 실시간 CAN 트래픽 모니터링 카드 (Line Chart) */}
          <div className="chart-card" onClick={() => setCurrentMenu('CAN_TRAFFIC')} style={{ cursor: 'pointer' }}>
            <div className="chart-header-row">
              <h4>실시간 CAN 트래픽 모니터링</h4>
              {/* 정지 대기 상태(Empty State) 대응용 탭 버튼 (디자인과 기능 연동의 완벽 조화) */}
              <div className="tab-container">
                <button 
                  onClick={(e) => { e.stopPropagation(); setActiveTab('FREQUENCY'); }}
                  className={`tab-btn ${activeTab === 'FREQUENCY' ? 'active' : ''}`}
                >
                  트래픽 유입 빈도
                </button>
                <button 
                  onClick={(e) => { e.stopPropagation(); setActiveTab('ENTROPY'); }}
                  className={`tab-btn ${activeTab === 'ENTROPY' ? 'active' : ''}`}
                >
                  데이터 엔트로피
                </button>
              </div>
            </div>

            {/* 📈 대기 상태(Empty State)와 구동 상태(Active State)를 처리하는 인터랙티브 차트 구역 */}
            <div className="chart-display-area">
              
              {/* [A] 초기 대기 상태 (Empty State 플레이스홀더 렌더링) */}
              {simState === 'IDLE' && (
                <div className="empty-state-message">
                  <div className="empty-icon-circle">
                    <Activity size={20} />
                  </div>
                  <p className="primary">분석할 CAN 트래픽 파일을 업로드해 주세요.</p>
                  <p className="secondary">데이터가 주입되면 실시간 파형 모니터가 기동합니다.</p>
                </div>
              )}

              {/* [B] 실시간 구동 및 차단 상태 (Active SVG Line Chart) */}
              {simState !== 'IDLE' && chartData.length > 0 && (
                <svg style={{ width: '100%', height: '100%', overflow: 'visible' }}>
                  {/* 가로 모눈선 격자 배경 (가독성을 위한 디자인 세심함) */}
                  {[0, 1, 2, 3, 4].map(i => (
                    <line 
                      key={i} 
                      x1="0" 
                      y1={i * 45 + 15} 
                      x2="100%" 
                      y2={i * 45 + 15} 
                      stroke="#1e293b" 
                      strokeWidth="1" 
                      strokeDasharray="4 4"
                    />
                  ))}
                  
                  {/* SVG 폴리라인을 그려 동적인 시계열 그래프를 흐르게 만듭니다. */}
                  <path
                    fill="none"
                    stroke={activeTab === 'FREQUENCY' ? '#00f2fe' : '#6366f1'}
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="shadow-glow"
                    d={chartData.map((d, i) => {
                      const x = (i / (chartData.length - 1 || 1)) * 480;
                      // 탭 선택에 맞추어 높이 스파이크를 실시간으로 계산해 그립니다.
                      const val = activeTab === 'FREQUENCY' ? d.frequency : d.entropy * 40;
                      const y = 200 - Math.min(180, Math.max(10, val));
                      return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
                    }).join(' ')}
                  />

                  {/* 해킹 감지 시 차트에 피어오르는 빨간색 네온 원형 침해 노드 표시 */}
                  {chartData.map((d, i) => {
                    if (!d.isAttack) return null;
                    const x = (i / (chartData.length - 1 || 1)) * 480;
                    const val = activeTab === 'FREQUENCY' ? d.frequency : d.entropy * 40;
                    const y = 200 - Math.min(180, Math.max(10, val));
                    return (
                      <g key={i}>
                        <circle cx={x} cy={y} r="8" fill="#ff0055" opacity="0.6" />
                        <circle cx={x} cy={y} r="5" fill="#ff0055" stroke="#1e1b4b" strokeWidth="2" />
                      </g>
                    );
                  })}
                </svg>
              )}
            </div>

            {/* 하단 범례 */}
            <div className="chart-legends">
              <span>LATENCY (AVG)</span>
              <div className="legend-group">
                <span className="legend-item">
                  <span className="legend-bullet" style={{ backgroundColor: '#00f2fe' }}></span> 정상 트래픽
                </span>
                <span className="legend-item">
                  <span className="legend-bullet" style={{ backgroundColor: '#ff0055' }}></span> 이상 탐지 구간
                </span>
              </div>
              <span>ID RANGE</span>
            </div>
          </div>

          {/* 탐지된 공격 유형 분포 카드 (Donut Chart - 시안.png 스펙 반영) */}
          <div className="chart-card" onClick={() => setCurrentMenu('TIMELINE')} style={{ cursor: 'pointer' }}>
            <h4 className="text-sm font-bold text-slate-300">탐지된 공격 유형 분포</h4>

            {/* 원형 도넛 차트 컨테이너 */}
            <div className="donut-chart-container">
              <div style={{ position: 'relative', width: '128px', height: '128px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}>
                  {/* 백그라운드 링 */}
                  <circle cx="64" cy="64" r="48" fill="none" stroke="#f1f5f9" strokeWidth="12" />
                  
                  {/* DoS (35% -> Red) */}
                  <circle 
                    cx="64" cy="64" r="48" fill="none" 
                    stroke="#ef4444" strokeWidth="13" 
                    strokeDasharray="301"
                    strokeDashoffset="0"
                  />
                  
                  {/* Fuzzy (25% -> Orange/Amber) */}
                  <circle 
                    cx="64" cy="64" r="48" fill="none" 
                    stroke="#f59e0b" strokeWidth="13" 
                    strokeDasharray="301"
                    strokeDashoffset={301 * 0.35}
                  />
                  
                  {/* RPM Spoofing (20% -> Deep Blue) */}
                  <circle 
                    cx="64" cy="64" r="48" fill="none" 
                    stroke="#3b82f6" strokeWidth="13" 
                    strokeDasharray="301"
                    strokeDashoffset={301 * 0.60}
                  />
                  
                  {/* Gear Spoofing (20% -> Cyan) */}
                  <circle 
                    cx="64" cy="64" r="48" fill="none" 
                    stroke="#06b6d4" strokeWidth="13" 
                    strokeDasharray="301"
                    strokeDashoffset={301 * 0.80}
                  />
                </svg>
                {/* 중앙 텍스트 */}
                <div className="donut-inner-label" style={{ left: '50%', top: '50%', transform: 'translate(-50%, -50%)', position: 'absolute' }}>
                  <span>TOTAL</span>
                  <h5 style={{ margin: '0', fontSize: '1rem', fontWeight: '900', color: '#0f172a' }}>1.2k</h5>
                </div>
              </div>
            </div>

            {/* 컬러 범례 정보 (시안.png 스펙 반영) */}
            <div className="donut-legends" style={{ width: '100%' }}>
              <div className="donut-legend-row" style={{ display: 'flex', justifyContent: 'space-between', padding: '0.25rem 0' }}>
                <span className="donut-legend-label" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.75rem', fontWeight: 'bold' }}>
                  <span className="donut-legend-bullet" style={{ backgroundColor: '#ef4444', width: '10px', height: '10px', borderRadius: '2px' }}></span> DoS
                </span>
                <span className="donut-legend-value" style={{ fontWeight: 'bold', fontFamily: 'monospace', fontSize: '0.75rem' }}>
                  {simState === 'IDLE' ? '35%' : `${attackDistribution.DoS || 35}%`}
                </span>
              </div>
              <div className="donut-legend-row" style={{ display: 'flex', justifyContent: 'space-between', padding: '0.25rem 0' }}>
                <span className="donut-legend-label" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.75rem', fontWeight: 'bold' }}>
                  <span className="donut-legend-bullet" style={{ backgroundColor: '#f59e0b', width: '10px', height: '10px', borderRadius: '2px' }}></span> Fuzzy
                </span>
                <span className="donut-legend-value" style={{ fontWeight: 'bold', fontFamily: 'monospace', fontSize: '0.75rem' }}>
                  {simState === 'IDLE' ? '25%' : `${attackDistribution.Fuzzy || 25}%`}
                </span>
              </div>
              <div className="donut-legend-row" style={{ display: 'flex', justifyContent: 'space-between', padding: '0.25rem 0' }}>
                <span className="donut-legend-label" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.75rem', fontWeight: 'bold' }}>
                  <span className="donut-legend-bullet" style={{ backgroundColor: '#3b82f6', width: '10px', height: '10px', borderRadius: '2px' }}></span> RPM Spoofing
                </span>
                <span className="donut-legend-value" style={{ fontWeight: 'bold', fontFamily: 'monospace', fontSize: '0.75rem' }}>
                  {simState === 'IDLE' ? '20%' : `${attackDistribution.Spoofing || 20}%`}
                </span>
              </div>
              <div className="donut-legend-row" style={{ display: 'flex', justifyContent: 'space-between', padding: '0.25rem 0' }}>
                <span className="donut-legend-label" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.75rem', fontWeight: 'bold' }}>
                  <span className="donut-legend-bullet" style={{ backgroundColor: '#06b6d4', width: '10px', height: '10px', borderRadius: '2px' }}></span> Gear Spoofing
                </span>
                <span className="donut-legend-value" style={{ fontWeight: 'bold', fontFamily: 'monospace', fontSize: '0.75rem' }}>
                  20%
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 3열: 대응 상태 누적 카드 (시안.png의 '대응 상태' 백색 박스 및 내부 4개 세로 정렬 카드 형태 이식) */}
        <div className="response-metrics-section-card">
          <div className="section-title-row">
            <CheckCircle size={18} style={{ color: '#0072f5', marginRight: '0.5rem' }} />
            <h4>대응 상태</h4>
          </div>
          <div className="metrics-row-grid">
            {/* 공격 방지 */}
            <div className="metric-card" onClick={() => setCurrentMenu('RESPONSE_STATUS')} style={{ cursor: 'pointer' }}>
              <div className="metric-icon-wrapper emerald">
                <Shield size={24} />
              </div>
              <span className="metric-label">공격 방지</span>
              <h4 className="metric-value">
                {simState === 'IDLE' ? '5건' : `${preventCount}건`}
              </h4>
            </div>

            {/* 차단 성공 */}
            <div className="metric-card" onClick={() => setCurrentMenu('RESPONSE_STATUS')} style={{ cursor: 'pointer' }}>
              <div className="metric-icon-wrapper blue">
                <CheckCircle size={24} />
              </div>
              <span className="metric-label">차단 성공</span>
              <h4 className="metric-value">
                {simState === 'IDLE' ? '5건' : `${dropCount}건`}
              </h4>
            </div>

            {/* 의심스러운 활동 */}
            <div className="metric-card" onClick={() => setCurrentMenu('TIMELINE')} style={{ cursor: 'pointer' }}>
              <div className="metric-icon-wrapper orange">
                <AlertTriangle size={24} />
              </div>
              <span className="metric-label">의심스러운 활동</span>
              <h4 className="metric-value">
                {simState === 'IDLE' ? '12건' : `${suspiciousCount}건`}
              </h4>
            </div>

            {/* 평균 대응 시간 */}
            <div className="metric-card" onClick={() => setCurrentMenu('RESPONSE_STATUS')} style={{ cursor: 'pointer' }}>
              <div className="metric-icon-wrapper grey">
                <Clock size={24} />
              </div>
              <span className="metric-label">평균 대응 시간</span>
              <h4 className="metric-value">
                {simState === 'IDLE' ? '1.4s' : `${avgLatency > 0 ? avgLatency : '1.4'}s`}
              </h4>
            </div>
          </div>
        </div>
      </>
    );
  };

  // 2. CAN 트래픽 모니터링 탭 렌더링
  const renderCanTraffic = () => {
    return (
      <div className="tab-page-container">
        <div className="page-header">
          <h2>실시간 CAN 트래픽 모니터링</h2>
          <p>현대자동차 ccOS 차량 전장 네트워크 유입 패킷 실시간 복조 및 검사 패널</p>
        </div>
        <div className="traffic-analyzer-grid">
          <div className="traffic-table-card">
            <h4>실시간 패킷 스트림 로그 (Packet Stream)</h4>
            <div className="table-scroll-container">
              <table className="can-traffic-table">
                <thead>
                  <tr>
                    <th>시간</th>
                    <th>CAN ID</th>
                    <th>데이터 페이로드 (Payload)</th>
                    <th>엔트로피</th>
                    <th>상태</th>
                    <th>대응 조치</th>
                  </tr>
                </thead>
                <tbody>
                  {dataIndex.current === 0 ? (
                    <tr>
                      <td colSpan="6" className="text-center text-muted" style={{ padding: '3rem', color: '#1e293b' }}>
                        분석 데이터 스트림이 비어 있습니다. HOME에서 [데모 데이터 기동] 버튼을 먼저 눌러주세요.
                      </td>
                    </tr>
                  ) : (
                    mockCanLog.slice(0, dataIndex.current).map((packet, idx) => (
                      <tr key={idx} className={packet.isAttack ? 'attack-row-glow' : 'normal-row'}>
                        <td>{packet.time}</td>
                        <td className="font-mono text-cyan-400 font-bold" style={{ color: '#002c5f' }}>0x{packet.id}</td>
                        <td className="font-mono">{packet.payload}</td>
                        <td className="font-mono" style={{ color: packet.entropy > entropyThreshold ? '#ff0055' : '#1e293b' }}>{packet.entropy.toFixed(2)}</td>
                        <td>
                          <span className={`badge-threat ${packet.isAttack ? 'critical' : 'low'}`}>
                            {packet.isAttack ? packet.type : 'NORMAL'}
                          </span>
                        </td>
                        <td style={{ color: packet.isAttack ? '#ff0055' : '#10b981', fontWeight: 'bold' }}>
                          {packet.isAttack ? '🛡️ ACTIVE DROP' : '✓ PASS'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
          
          {/* 우측 사이드 패널: 상세 패킷 인스펙터 */}
          <div className="inspector-card">
            <h4>상세 패킷 정보 복조 (Packet Decrypt Inspector)</h4>
            {dataIndex.current === 0 ? (
              <div className="empty-inspector" style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center', color: '#1e293b', fontSize: '0.8rem', textAlign: 'center', padding: '2rem' }}>
                <p>주행 중 유입되는 특정 CAN 패킷의 디코딩 실시간 프레임을 관제하기 위해 패킷 신호를 대기하는 중입니다...</p>
              </div>
            ) : (
              <div className="inspector-details font-mono" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div className="inspector-row" style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #1e293b', paddingBottom: '0.5rem' }}>
                  <span className="label" style={{ color: '#1e293b' }}>Timestamp:</span>
                  <span className="value text-cyan-400" style={{ color: '#002c5f', fontWeight: 'bold' }}>{mockCanLog[dataIndex.current - 1]?.time}</span>
                </div>
                <div className="inspector-row" style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #1e293b', paddingBottom: '0.5rem' }}>
                  <span className="label" style={{ color: '#1e293b' }}>CAN ID (Hex):</span>
                  <span className="value text-emerald-400" style={{ color: '#10b981', fontWeight: 'bold' }}>0x{mockCanLog[dataIndex.current - 1]?.id}</span>
                </div>
                <div className="inspector-row" style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #1e293b', paddingBottom: '0.5rem' }}>
                  <span className="label" style={{ color: '#1e293b' }}>Signal Status:</span>
                  <span className="value" style={{ color: mockCanLog[dataIndex.current - 1]?.isAttack ? '#ff0055' : '#10b981', fontWeight: 'bold' }}>
                    {mockCanLog[dataIndex.current - 1]?.isAttack ? '🚨 INTRUSION MALICIOUS' : '✓ SECURE PASS'}
                  </span>
                </div>
                <div className="inspector-row" style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #1e293b', paddingBottom: '0.5rem' }}>
                  <span className="label" style={{ color: '#1e293b' }}>Shannon Entropy:</span>
                  <span className="value" style={{ color: mockCanLog[dataIndex.current - 1]?.entropy > entropyThreshold ? '#ff0055' : '#10b981', fontWeight: 'bold' }}>
                    {mockCanLog[dataIndex.current - 1]?.entropy.toFixed(4)} (임계치: {entropyThreshold})
                  </span>
                </div>
                <div className="inspector-row" style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #1e293b', paddingBottom: '0.5rem' }}>
                  <span className="label" style={{ color: '#1e293b' }}>Payload Data:</span>
                  <span className="value" style={{ color: '#1e293b', fontWeight: 'bold' }}>{mockCanLog[dataIndex.current - 1]?.payload}</span>
                </div>
                <div className="ccos-alert-box" style={{ backgroundColor: 'rgba(4, 6, 11, 0.6)', border: '1px solid #1e293b', padding: '0.85rem', borderRadius: '0.5rem', marginTop: '0.5rem', fontSize: '0.75rem', lineHeight: '1.4', color: '#1e293b' }}>
                  <h5 style={{ color: '#1e293b', fontWeight: 'bold', marginBottom: '0.25rem' }}>ccOS 커널 분석 정보</h5>
                  <p>
                    {mockCanLog[dataIndex.current - 1]?.isAttack 
                      ? `[ALERT] ${mockCanLog[dataIndex.current - 1]?.type} 공격 감지로 인해 섀도우 버퍼 큐에서 0x${mockCanLog[dataIndex.current - 1]?.id} 패킷을 선제 차단 처리하였습니다.` 
                      : `[INFO] 통신망 무결성 상태 안전. 패킷이 ccOS 커널 방화벽 허용 규칙을 성공적으로 통과하여 CAN 제어 장치로 즉시 포워딩되었습니다.`}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  // 3. 대응 상태 탭 렌더링
  const renderResponseStatus = () => {
    return (
      <div className="tab-page-container">
        <div className="page-header">
          <h2>ccOS 능동 방어 대응 상태</h2>
          <p>섀도우 버퍼(Shadow Buffer) 능동 격리 상태 및 ccOS 커널 방화벽 규칙 실시간 관제반</p>
        </div>
        <div className="response-status-grid">
          {/* 대응 규칙 현황 카드 */}
          <div className="response-rules-card">
            <h4>ccOS 능동 차단 방화벽 규칙 (Active Drop Rules)</h4>
            <div className="rules-list" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', marginTop: '1rem' }}>
              <div className="rule-item" style={{ backgroundColor: 'rgba(4, 6, 11, 0.4)', border: '1px solid #1e293b', padding: '1rem', borderRadius: '0.75rem' }}>
                <div className="rule-info" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem' }}>
                  <span className="badge-threat critical" style={{ fontSize: '10px' }}>ACTIVE DROP</span>
                  <span className="rule-title" style={{ fontSize: '0.85rem', fontWeight: 'bold', color: '#1e293b' }}>DoS Flooding Attack Filter</span>
                </div>
                <div className="rule-details font-mono text-xs" style={{ display: 'flex', gap: '1.5rem', fontSize: '0.7rem', color: '#1e293b' }}>
                  <span>Target: ID 0x0000</span>
                  <span>Trigger: &gt; {dosThreshold} Hz</span>
                  <span>Latency: 200µs 이내</span>
                </div>
              </div>
              
              <div className="rule-item" style={{ backgroundColor: 'rgba(4, 6, 11, 0.4)', border: '1px solid #1e293b', padding: '1rem', borderRadius: '0.75rem' }}>
                <div className="rule-info" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem' }}>
                  <span className="badge-threat critical" style={{ fontSize: '10px' }}>ACTIVE DROP</span>
                  <span className="rule-title" style={{ fontSize: '0.85rem', fontWeight: 'bold', color: '#1e293b' }}>RPM Payload Spoofing Filter</span>
                </div>
                <div className="rule-details font-mono text-xs" style={{ display: 'flex', gap: '1.5rem', fontSize: '0.7rem', color: '#1e293b' }}>
                  <span>Target: ID 0x0316</span>
                  <span>Trigger: Entropy &gt; {entropyThreshold.toFixed(1)}</span>
                  <span>Status: 보호망 자동 차단 작동 중</span>
                </div>
              </div>

              <div className="rule-item" style={{ backgroundColor: 'rgba(4, 6, 11, 0.4)', border: '1px solid #1e293b', padding: '1rem', borderRadius: '0.75rem' }}>
                <div className="rule-info" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem' }}>
                  <span className="badge-threat warning" style={{ fontSize: '10px' }}>MONITORING</span>
                  <span className="rule-title" style={{ fontSize: '0.85rem', fontWeight: 'bold', color: '#1e293b' }}>Fuzzy Scan Intrusion Filter</span>
                </div>
                <div className="rule-details font-mono text-xs" style={{ display: 'flex', gap: '1.5rem', fontSize: '0.7rem', color: '#1e293b' }}>
                  <span>Target: All CAN IDs</span>
                  <span>Condition: Random payload inject</span>
                  <span>Action: Shadow Buffer Isolation</span>
                </div>
              </div>
            </div>
          </div>

          {/* 격리 상태 정보 및 핵심 수치 */}
          <div className="firewall-stats-card">
            <h4>섀도우 버퍼(Shadow Buffer) 성능 실증 지표</h4>
            <div className="stats-performance-grid" style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '0.75rem', marginTop: '1rem' }}>
              <div className="perf-item" style={{ backgroundColor: 'rgba(4, 6, 11, 0.6)', border: '1px solid #1e293b', padding: '0.75rem 1rem', borderRadius: '0.75rem' }}>
                <h5 style={{ fontSize: '0.7rem', color: '#1e293b', textTransform: 'uppercase' }}>실시간 방어 처리 지연</h5>
                <div className="perf-value text-emerald-400 font-mono" style={{ fontSize: '1.25rem', fontWeight: 'bold', color: '#10b981', margin: '0.25rem 0' }}>180 ~ 210 µs</div>
                <p style={{ fontSize: '0.6rem', color: '#1e293b' }}>현대차 ccOS 200마이크로초 내 선제차단 핵심 규격 완벽 만족</p>
              </div>
              <div className="perf-item" style={{ backgroundColor: 'rgba(4, 6, 11, 0.6)', border: '1px solid #1e293b', padding: '0.75rem 1rem', borderRadius: '0.75rem' }}>
                <h5 style={{ fontSize: '0.7rem', color: '#1e293b', textTransform: 'uppercase' }}>오탐지율 (False Positive Rate)</h5>
                <div className="perf-value text-cyan-400 font-mono" style={{ fontSize: '1.25rem', fontWeight: 'bold', color: '#002c5f', margin: '0.25rem 0' }}>0.00 %</div>
                <p style={{ fontSize: '0.6rem', color: '#1e293b' }}>실제 차량 주행 명령의 정상 작동성 및 신뢰성 Zero 오탐지 입증</p>
              </div>
              <div className="perf-item" style={{ backgroundColor: 'rgba(4, 6, 11, 0.6)', border: '1px solid #1e293b', padding: '0.75rem 1rem', borderRadius: '0.75rem' }}>
                <h5 style={{ fontSize: '0.7rem', color: '#1e293b', textTransform: 'uppercase' }}>FOTA 업데이트 이식성</h5>
                <div className="perf-value text-indigo-400 font-mono" style={{ fontSize: '1.25rem', fontWeight: 'bold', color: '#818cf8', margin: '0.25rem 0' }}>100 % PASS</div>
                <p style={{ fontSize: '0.6rem', color: '#1e293b' }}>차량 하드웨어 원가 추가 0원, ccOS 무결성 소프트웨어 임베디드 호환</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // 4. 공격 타임라인 탭 렌더링
  const renderTimeline = () => {
    return (
      <div className="tab-page-container">
        <div className="page-header">
          <h2>ccOS 침해 사고 공격 타임라인</h2>
          <p>모의 차량 주행 스트리밍 중 탐지된 악성 해킹 공격 시나리오와 차단 이력 타임라인</p>
        </div>
        <div className="timeline-card" style={{ backgroundColor: 'rgba(13, 18, 31, 0.4)', border: '1px solid #1e293b', borderRadius: '1.25rem', padding: '1.5rem' }}>
          <h4>실시간 이상 주입 탐지 이벤트 (Security Events Log)</h4>
          <div className="vertical-timeline font-mono" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', marginTop: '1.5rem', position: 'relative', paddingLeft: '1.5rem' }}>
            <div style={{ position: 'absolute', left: '4px', top: '8px', bottom: '8px', width: '2px', backgroundColor: '#1e293b' }}></div>
            
            <div className="timeline-node secure" style={{ position: 'relative' }}>
              <div style={{ position: 'absolute', left: '-22px', top: '4px', width: '10px', height: '10px', borderRadius: '9999px', backgroundColor: '#10b981', border: '2px stroke #0d121f' }}></div>
              <div className="node-time" style={{ fontSize: '0.65rem', color: '#1e293b' }}>14:25:01</div>
              <div className="node-content" style={{ marginTop: '0.15rem' }}>
                <h5 style={{ fontSize: '0.8rem', fontWeight: 'bold', color: '#10b981' }}>✓ ccOS 방화벽 커널 초기화 및 주행 관제 개시</h5>
                <p style={{ fontSize: '0.7rem', color: '#1e293b', marginTop: '0.15rem' }}>정상 CAN 통신 패킷 수신 중 (차량 통신망 무결성 지수 100% 안전)</p>
              </div>
            </div>

            <div className={`timeline-node ${dataIndex.current >= 5 ? 'warning' : 'pending'}`} style={{ position: 'relative', opacity: dataIndex.current >= 5 ? '1' : '0.4' }}>
              <div style={{ position: 'absolute', left: '-22px', top: '4px', width: '10px', height: '10px', borderRadius: '9999px', backgroundColor: dataIndex.current >= 5 ? '#ff8c00' : '#475569', border: '2px stroke #0d121f' }}></div>
              <div className="node-time" style={{ fontSize: '0.65rem', color: '#1e293b' }}>14:25:05</div>
              <div className="node-content" style={{ marginTop: '0.15rem' }}>
                <h5 style={{ fontSize: '0.8rem', fontWeight: 'bold', color: dataIndex.current >= 5 ? '#ff8c00' : '#1e293b' }}>🚨 DoS 플러딩(Flooding) 유입 탐지 및 차단</h5>
                {dataIndex.current >= 5 ? (
                  <>
                    <p style={{ fontSize: '0.7rem', color: '#1e293b', marginTop: '0.15rem' }}>CAN ID: 0x0000 패킷의 비정상 주파수 폭증 포착. ({dosThreshold}Hz 초과)</p>
                    <p style={{ fontSize: '0.7rem', color: '#ff0055', fontWeight: 'bold', marginTop: '0.15rem' }}>➔ 섀도우 버퍼에서 즉시 액티브 드롭(ACTIVE DROP) 필터 규칙 가동, 통신망 무력화 방어 완료.</p>
                  </>
                ) : (
                  <p style={{ fontSize: '0.7rem', color: '#1e293b', marginTop: '0.15rem' }}>주행 데이터셋 대기 중 (DoS 공격 구간 대기)...</p>
                )}
              </div>
            </div>

            <div className={`timeline-node ${dataIndex.current >= 9 ? 'secure' : 'pending'}`} style={{ position: 'relative', opacity: dataIndex.current >= 9 ? '1' : '0.4' }}>
              <div style={{ position: 'absolute', left: '-22px', top: '4px', width: '10px', height: '10px', borderRadius: '9999px', backgroundColor: dataIndex.current >= 9 ? '#10b981' : '#475569', border: '2px stroke #0d121f' }}></div>
              <div className="node-time" style={{ fontSize: '0.65rem', color: '#1e293b' }}>14:25:09</div>
              <div className="node-content" style={{ marginTop: '0.15rem' }}>
                <h5 style={{ fontSize: '0.8rem', fontWeight: 'bold', color: dataIndex.current >= 9 ? '#10b981' : '#1e293b' }}>✓ DoS 침해 사고 소멸 및 통신망 무결성 복구</h5>
                {dataIndex.current >= 9 ? (
                  <p style={{ fontSize: '0.7rem', color: '#1e293b', marginTop: '0.15rem' }}>차량 게이트웨이 및 Subsystem 간 CAN 버스 유입 트래픽 안전 범위 진입 완료.</p>
                ) : (
                  <p style={{ fontSize: '0.7rem', color: '#1e293b', marginTop: '0.15rem' }}>주행 데이터셋 대기 중...</p>
                )}
              </div>
            </div>

            <div className={`timeline-node ${dataIndex.current >= 11 ? 'critical' : 'pending'}`} style={{ position: 'relative', opacity: dataIndex.current >= 11 ? '1' : '0.4' }}>
              <div style={{ position: 'absolute', left: '-22px', top: '4px', width: '10px', height: '10px', borderRadius: '9999px', backgroundColor: dataIndex.current >= 11 ? '#ff0055' : '#475569', border: '2px stroke #0d121f' }}></div>
              <div className="node-time" style={{ fontSize: '0.65rem', color: '#1e293b' }}>14:25:11</div>
              <div className="node-content" style={{ marginTop: '0.15rem' }}>
                <h5 style={{ fontSize: '0.8rem', fontWeight: 'bold', color: dataIndex.current >= 11 ? '#ff0055' : '#1e293b' }}>🚨 RPM 스푸핑(Spoofing) 제어 명령 변조 해킹 탐지</h5>
                {dataIndex.current >= 11 ? (
                  <>
                    <p style={{ fontSize: '0.7rem', color: '#1e293b', marginTop: '0.15rem' }}>CAN ID: 0x0316 변속기 패킷 내 페이로드 ff ff 00... 급격 변조 및 데이터 엔트로피 4.85 폭증.</p>
                    <p style={{ fontSize: '0.7rem', color: '#ff0055', fontWeight: 'bold', marginTop: '0.15rem' }}>➔ 섀도우 버퍼 선제 필터링으로 침입 차단 성공. 속도계 튐 및 급가속 오작동 제어 명령 완벽 무력화.</p>
                  </>
                ) : (
                  <p style={{ fontSize: '0.7rem', color: '#1e293b', marginTop: '0.15rem' }}>주행 데이터셋 대기 중 (스푸핑 공격 구간 대기)...</p>
                )}
              </div>
            </div>

            <div className={`timeline-node ${dataIndex.current >= 14 ? 'secure' : 'pending'}`} style={{ position: 'relative', opacity: dataIndex.current >= 14 ? '1' : '0.4' }}>
              <div style={{ position: 'absolute', left: '-22px', top: '4px', width: '10px', height: '10px', borderRadius: '9999px', backgroundColor: dataIndex.current >= 14 ? '#10b981' : '#475569', border: '2px stroke #0d121f' }}></div>
              <div className="node-time" style={{ fontSize: '0.65rem', color: '#1e293b' }}>14:25:14</div>
              <div className="node-content" style={{ marginTop: '0.15rem' }}>
                <h5 style={{ fontSize: '0.8rem', fontWeight: 'bold', color: dataIndex.current >= 14 ? '#10b981' : '#1e293b' }}>✓ 안전 정지 유도 및 보안 실증 완수</h5>
                {dataIndex.current >= 14 ? (
                  <p style={{ fontSize: '0.7rem', color: '#1e293b', marginTop: '0.15rem' }}>주행 로그 스트림 분석 종료. 차량 내 전 Subsystem 장치 보안 무결성 최종 통과 완료.</p>
                ) : (
                  <p style={{ fontSize: '0.7rem', color: '#1e293b', marginTop: '0.15rem' }}>주행 데이터셋 완수 대기 중...</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // 5. 위험수준 표기 탭 렌더링
  const renderThreatLevel = () => {
    let integrityScore = 100;
    if (simState === 'RUNNING') {
      if (threatLevel === 'WARNING') integrityScore = 75;
      if (threatLevel === 'CRITICAL') integrityScore = 35;
    }

    return (
      <div className="tab-page-container">
        <div className="page-header">
          <h2>ccOS 위험수준 및 무결성 진단</h2>
          <p>차량 전장 통신망의 이상 유입 확률 및 Subsystem 보안 안전성 등급 지수</p>
        </div>
        
        <div className="threat-level-layout" style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '1.5rem', marginTop: '1rem' }}>
          {/* 좌측: 실시간 위협 게이지 카드 */}
          <div className="threat-gauge-card" style={{ backgroundColor: 'rgba(13, 18, 31, 0.4)', border: '1px solid #1e293b', padding: '2rem 1.5rem', borderRadius: '1.25rem', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
            <h4 style={{ fontSize: '0.85rem', fontWeight: 'bold', color: '#1e293b', alignSelf: 'flex-start', marginBottom: '1.5rem' }}>차량 사이버 보안 무결성 지수</h4>
            <div className="circular-score-container" style={{ position: 'relative', width: '180px', height: '180px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="180" height="180" viewBox="0 0 200 200" style={{ transform: 'rotate(-90deg)' }}>
                <circle cx="100" cy="100" r="80" fill="none" stroke="#1e293b" strokeWidth="14" />
                <circle 
                  cx="100" 
                  cy="100" 
                  r="80" 
                  fill="none" 
                  stroke={integrityScore > 70 ? '#10b981' : integrityScore > 40 ? '#ff8c00' : '#ff0055'} 
                  strokeWidth="15" 
                  strokeDasharray="502"
                  strokeDashoffset={502 - (502 * integrityScore) / 100}
                  strokeLinecap="round"
                  style={{ transition: 'stroke-dashoffset 0.8s, stroke 0.8s' }}
                />
              </svg>
              <div className="score-inner-text" style={{ position: 'absolute', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <span style={{ fontSize: '8px', color: '#1e293b', letterSpacing: '0.05em' }}>SECURITY INDEX</span>
                <h3 style={{ fontSize: '2.5rem', fontWeight: '900', color: integrityScore > 70 ? '#10b981' : integrityScore > 40 ? '#ff8c00' : '#ff0055', margin: '0.1rem 0' }}>
                  {integrityScore}
                </h3>
                <span style={{ fontSize: '9px', color: '#1e293b', fontWeight: 'bold' }}>POINTS</span>
              </div>
            </div>
            <div className="integrity-status-badge" style={{ marginTop: '1.5rem' }}>
              <span className={`badge-threat ${integrityScore > 70 ? 'low' : integrityScore > 40 ? 'warning' : 'critical'}`}>
                {integrityScore > 70 ? '✓ SAFE INTEGRITY' : integrityScore > 40 ? '⚠️ SECURE WARNING' : '🚨 CRITICAL MALICIOUS'}
              </span>
            </div>
          </div>

          {/* 우측: 서브시스템 세부 건전성 */}
          <div className="subsystem-diagnostic-card" style={{ backgroundColor: 'rgba(13, 18, 31, 0.4)', border: '1px solid #1e293b', padding: '1.5rem', borderRadius: '1.25rem' }}>
            <h4 style={{ fontSize: '0.85rem', fontWeight: 'bold', color: '#1e293b', marginBottom: '1rem' }}>서브시스템 실시간 보안 무결성 진단 (Diagnostics)</h4>
            <div className="subsystem-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              
              <div className="subsystem-item" style={{ backgroundColor: 'rgba(4, 6, 11, 0.6)', border: '1px solid #1e293b', padding: '1rem', borderRadius: '0.75rem' }}>
                <div className="item-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 'bold', color: '#1e293b' }}>Engine Control Unit (ECU)</span>
                  <span className={`status-dot ${threatLevel === 'CRITICAL' ? 'critical-pulse' : 'green-glow'}`} style={{ width: '8px', height: '8px', borderRadius: '9999px', backgroundColor: threatLevel === 'CRITICAL' ? '#ff0055' : '#10b981', boxShadow: threatLevel === 'CRITICAL' ? '0 0 8px #ff0055' : '0 0 8px #10b981' }}></span>
                </div>
                <p style={{ fontSize: '0.65rem', color: '#1e293b', lineHeight: '1.4' }}>주행 속도/RPM 제어계. {threatLevel === 'CRITICAL' ? '변속기 스푸핑 해킹 차단 및 격리 작동 중' : '안전한 CAN 패킷 무결성 100% 유지'}</p>
              </div>

              <div className="subsystem-item" style={{ backgroundColor: 'rgba(4, 6, 11, 0.6)', border: '1px solid #1e293b', padding: '1rem', borderRadius: '0.75rem' }}>
                <div className="item-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 'bold', color: '#1e293b' }}>ccOS Gateway Module</span>
                  <span className={`status-dot ${threatLevel !== 'LOW' ? 'warning-pulse' : 'green-glow'}`} style={{ width: '8px', height: '8px', borderRadius: '9999px', backgroundColor: threatLevel !== 'LOW' ? '#ff8c00' : '#10b981', boxShadow: threatLevel !== 'LOW' ? '0 0 8px #ff8c00' : '0 0 8px #10b981' }}></span>
                </div>
                <p style={{ fontSize: '0.65rem', color: '#1e293b', lineHeight: '1.4' }}>통신 제어 중심 관문. {threatLevel !== 'LOW' ? '능동 섀도우 버퍼 Drop 차단 규칙 가동 중' : '정상 패킷 실시간 하드웨어 포워딩 중'}</p>
              </div>

              <div className="subsystem-item" style={{ backgroundColor: 'rgba(4, 6, 11, 0.6)', border: '1px solid #1e293b', padding: '1rem', borderRadius: '0.75rem' }}>
                <div className="item-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 'bold', color: '#1e293b' }}>Advanced Driver Assist System</span>
                  <span className="status-dot green-glow" style={{ width: '8px', height: '8px', borderRadius: '9999px', backgroundColor: '#10b981', boxShadow: '0 0 8px #10b981' }}></span>
                </div>
                <p style={{ fontSize: '0.65rem', color: '#1e293b', lineHeight: '1.4' }}>주행 ADAS 보조계. ccOS 보안 암호 키 무결성 검증 완수 (정상 바이패스 중)</p>
              </div>

              <div className="subsystem-item" style={{ backgroundColor: 'rgba(4, 6, 11, 0.6)', border: '1px solid #1e293b', padding: '1rem', borderRadius: '0.75rem' }}>
                <div className="item-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 'bold', color: '#1e293b' }}>Body Control Module (BCM)</span>
                  <span className="status-dot green-glow" style={{ width: '8px', height: '8px', borderRadius: '9999px', backgroundColor: '#10b981', boxShadow: '0 0 8px #10b981' }}></span>
                </div>
                <p style={{ fontSize: '0.65rem', color: '#1e293b', lineHeight: '1.4' }}>도어/편의계 통신 그룹. 비정상 흐름 및 침해 발생 0건 (안전 상태 유지)</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // 6. 데이터 시각화 탭 렌더링 (★ admin 개발자 전용 전형적인 시각화 보드)
  const renderDataVisualization = () => {
    /* 
    ========================================================================
      [쉽고 친절한 개념 가이드 - 차량 보안 관제(VSOC) 시각화의 표준 구성 이유]
    ========================================================================
      동료 개발자님! 이 화면이 이렇게 4가지 요소로 구성된 데는 전세계 차량 보안 
      실무에서 공통으로 쓰는 매우 뚜렷한 과학적/공학적 이유가 있답니다.
      
      1. 실시간 CAN Bus 토폴로지 연결도 (Topological Diagram)
         - 이유: 차량은 엔진(ECU), 편의장치(BCM), 계기판(Cockpit) 등 수십 개의 부품이 
           하나의 버스(Bus)선으로 연결된 거대한 통신망입니다. 특정 부품에 해킹 공격이 
           침투했을 때 "어느 경로로 위협이 흐르고 있는지"와 "Gateway가 안전하게 격리
           했는지"를 직관적인 배선도 지도로 보여주어 관제 요원이 1초 만에 격리 판정을 
           내릴 수 있게 돕는 VSOC(차량보안관제)의 가장 핵심적인 업계 표준입니다.
           
      2. 데이터 엔트로피 차트 (Entropy Plot)
         - 이유: RPM이나 가속 같은 정상 신호는 일정한 규칙(패턴)을 가져서 무질서도
           (엔트로피)가 매우 낮습니다. 하지만 무작위 값을 막 주입하는 Fuzzing 공격이나 
           명령어를 강제로 덮어씌우는 Spoofing 위장 공격이 들어오면 데이터 신호의 
           무질서도가 급증합니다. 이를 실시간으로 탐지해 임계치선과 대조해 주는 것이 
           차량 보안 관제의 표준 알고리즘 탐지 방식입니다.
           
      3. 실시간 트래픽 유입 빈도(Hz) 차트
         - 이유: DoS(서비스거부) Flooding 공격은 초당 수천 번의 신호를 특정 통신망에 
           강제 폭증시키는 공격입니다. 따라서 유입 빈도 수치(Hz)의 스파이크 스파이럴을 
           시계열 꺾은선으로 드러내는 화면이 DoS 차단 장비의 필수 모범 사례입니다.
           
      4. Shannon Entropy 기반 SVM 위상 산점도 (Scatter Plot)
         - 이유: 수백만 개의 전송 패킷 중 어떤 것이 해킹이고 정상인지 통계학적 분류를 
           한눈에 분산 패턴으로 보여주어, 분석가가 머신러닝의 정확성과 신호 군집을 
           쉽게 파악할 수 있도록 돕는 통계 시각화의 표준적인 기법입니다.
    ========================================================================
    */
    return (
      <div className="tab-page-container">
        <div className="page-header" style={{ position: 'relative', marginBottom: '1.5rem' }}>
          <h2>ccOS 차량 통신망 토폴로지 시각화</h2>
          <p>현대자동차 ccOS Gateway와 전장 시스템(Engine, Sensor, Dashboard) 간의 실시간 CAN Bus 배선도 및 위협 전파 격리 상태</p>
          
          {/* 맨 오른쪽 상단 시각화 요약 PDF 다운로드 버튼 탑재 */}
          <button 
            onClick={handleVisPdfDownload}
            className="pdf-download-btn vis-page-btn"
          >
            <FileText size={14} />
            <span>시각화 요약 PDF 다운로드</span>
          </button>
        </div>

        <div className="vis-layout-grid" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '1.5rem' }}>
          {/* 좌측: 실시간 SVG 토폴로지 배선 그래프 */}
          <div className="vis-topology-card" style={{ backgroundColor: 'rgba(13, 18, 31, 0.4)', border: '1px solid #1e293b', borderRadius: '1.25rem', padding: '1.5rem' }}>
            <h4 style={{ fontSize: '0.85rem', fontWeight: 'bold', color: '#1e293b', marginBottom: '1rem' }}>실시간 차량 CAN Bus 토폴로지 연결도 (Topological Diagram)</h4>
            <div className="topology-canvas-container" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '1rem', backgroundColor: 'rgba(4, 6, 11, 0.4)', borderRadius: '0.75rem', border: '1px solid #1e293b' }}>
              <svg width="100%" height="240" viewBox="0 0 500 240" style={{ overflow: 'visible' }}>
                {/* 배선 네트워크 연결선 (정상일 땐 파란 네온, DoS/스푸핑 침입 감지 시에는 침입 노드 선이 붉은색으로 변함) */}
                <line 
                  x1="250" y1="120" x2="100" y2="50" 
                  stroke={threatLevel === 'CRITICAL' ? '#ff0055' : '#00f2fe'} 
                  strokeWidth={threatLevel === 'CRITICAL' ? '4.5' : '2'} 
                  className={threatLevel === 'CRITICAL' ? 'line-alert-pulse' : 'line-normal-glow'} 
                />
                <line 
                  x1="250" y1="120" x2="400" y2="50" 
                  stroke={threatLevel === 'WARNING' ? '#ff8c00' : '#00f2fe'} 
                  strokeWidth={threatLevel === 'WARNING' ? '4' : '2'} 
                  className={threatLevel === 'WARNING' ? 'line-warning-pulse' : 'line-normal-glow'} 
                />
                <line x1="250" y1="120" x2="100" y2="190" stroke="#00f2fe" strokeWidth="2" className="line-normal-glow" />
                <line x1="250" y1="120" x2="400" y2="190" stroke="#00f2fe" strokeWidth="2" className="line-normal-glow" />

                {/* 중앙 Gateway 노드 */}
                <g transform="translate(250, 120)">
                  <circle cx="0" cy="0" r="26" fill="#0d121f" stroke={threatLevel !== 'LOW' ? '#ff0055' : '#00f2fe'} strokeWidth="3.5" style={{ filter: 'drop-shadow(0 0 8px rgba(0,242,254,0.4))' }} />
                  <text x="0" y="4" textAnchor="middle" fill="#ffffff" fontSize="8" fontWeight="bold">ccOS GW</text>
                </g>

                {/* Engine ECU 노드 (ID 0x316) */}
                <g transform="translate(100, 50)">
                  <circle cx="0" cy="0" r="20" fill="#0d121f" stroke={threatLevel === 'CRITICAL' ? '#ff0055' : '#00f2fe'} strokeWidth="2.5" />
                  <text x="0" y="3" textAnchor="middle" fill={threatLevel === 'CRITICAL' ? '#ff0055' : '#1e293b'} fontSize="8" fontWeight="bold">Engine</text>
                  <text x="0" y="28" textAnchor="middle" fill="#1e293b" fontSize="7" fontFamily="monospace">ID: 0x316</text>
                </g>

                {/* Sensor 노드 (ID 0x02B0) */}
                <g transform="translate(400, 50)">
                  <circle cx="0" cy="0" r="20" fill="#0d121f" stroke="#00f2fe" strokeWidth="2.5" />
                  <text x="0" y="3" textAnchor="middle" fill="#1e293b" fontSize="8" fontWeight="bold">Sensors</text>
                  <text x="0" y="28" textAnchor="middle" fill="#1e293b" fontSize="7" fontFamily="monospace">ID: 0x2B0</text>
                </g>

                {/* Body Control Module 노드 (BCM) */}
                <g transform="translate(100, 190)">
                  <circle cx="0" cy="0" r="20" fill="#0d121f" stroke="#00f2fe" strokeWidth="2.5" />
                  <text x="0" y="3" textAnchor="middle" fill="#1e293b" fontSize="8" fontWeight="bold">BCM</text>
                  <text x="0" y="28" textAnchor="middle" fill="#1e293b" fontSize="7" fontFamily="monospace">Body</text>
                </g>

                {/* 계기판 / Cockpit 노드 (ID 0x18F) */}
                <g transform="translate(400, 190)">
                  <circle cx="0" cy="0" r="20" fill="#0d121f" stroke={threatLevel === 'WARNING' ? '#ff8c00' : '#00f2fe'} strokeWidth="2.5" />
                  <text x="0" y="3" textAnchor="middle" fill="#1e293b" fontSize="8" fontWeight="bold">Cockpit</text>
                  <text x="0" y="28" textAnchor="middle" fill="#1e293b" fontSize="7" fontFamily="monospace">ID: 0x18F</text>
                </g>
              </svg>
            </div>
            <div className="topology-legend-row" style={{ display: 'flex', justifyContent: 'center', gap: '2rem', fontSize: '0.7rem', marginTop: '1rem', borderTop: '1px solid #1e293b', paddingTop: '0.75rem' }}>
              <span style={{ color: '#002c5f' }}>● ccOS Gateway 통신망 정상</span>
              {threatLevel === 'WARNING' && <span style={{ color: '#ff8c00', fontWeight: 'bold' }}>● DoS 노드 위협 차단 중 (Warning)</span>}
              {threatLevel === 'CRITICAL' && <span style={{ color: '#ff0055', fontWeight: 'bold' }}>● RPM Spoofing 공격 격리 완료 (Active Drop)</span>}
            </div>
          </div>

          {/* 우측: 페이로드 분포 분석도 */}
          <div className="vis-charts-panel" style={{ backgroundColor: 'rgba(13, 18, 31, 0.4)', border: '1px solid #1e293b', borderRadius: '1.25rem', padding: '1.5rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <h4 style={{ fontSize: '0.85rem', fontWeight: 'bold', color: '#1e293b', marginBottom: '0.75rem' }}>실시간 CAN 패킷 엔트로피 분석 (Payload Entropy Plot)</h4>
            <div className="scatter-plot-canvas" style={{ flex: '1', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {simState === 'IDLE' ? (
                <div className="empty-state-message" style={{ textAlign: 'center', padding: '2rem' }}>
                  <p className="primary" style={{ fontSize: '0.75rem', color: '#1e293b' }}>시뮬레이션을 구동하여 주행 로그를 주입하세요.</p>
                  <p className="secondary" style={{ fontSize: '0.6rem', color: '#334155', marginTop: '0.25rem' }}>정상/위협 데이터의 위상 분포도가 표출됩니다.</p>
                </div>
              ) : (
                <svg width="100%" height="260" style={{ backgroundColor: '#f8fafc', borderRadius: '0.75rem', border: '1px solid #e2e8f0' }}>
                  {[30, 60, 90, 120].map((y, idx) => (
                    <line key={idx} x1="0" y1={y} x2="100%" y2={y} stroke="#1e293b" strokeWidth="1" strokeDasharray="3 3" />
                  ))}
                  {[50, 100, 150, 200].map((x, idx) => (
                    <line key={idx} x1={x} y1="0" x2={x} y2="100%" stroke="#1e293b" strokeWidth="1" strokeDasharray="3 3" />
                  ))}

                  {/* 정상 패킷 좌표 */}
                  <circle cx="30" cy="120" r="3.5" fill="#00f2fe" opacity="0.8" />
                  <circle cx="60" cy="110" r="3.5" fill="#00f2fe" opacity="0.8" />
                  <circle cx="100" cy="130" r="3.5" fill="#00f2fe" opacity="0.8" />
                  <circle cx="130" cy="100" r="3.5" fill="#00f2fe" opacity="0.8" />
                  <circle cx="160" cy="115" r="3.5" fill="#00f2fe" opacity="0.8" />

                  {/* DoS 플러딩 */}
                  {dataIndex.current >= 5 && (
                    <>
                      <circle cx="80" cy="30" r="4.5" fill="#ff0055" />
                      <circle cx="83" cy="28" r="4.5" fill="#ff0055" />
                      <circle cx="78" cy="32" r="4.5" fill="#ff0055" />
                      <text x="92" y="34" fill="#ff0055" fontSize="7" fontWeight="bold" fontFamily="monospace">DoS (0x000)</text>
                    </>
                  )}

                  {/* Spoofing 위장 */}
                  {dataIndex.current >= 11 && (
                    <>
                      <circle cx="150" cy="50" r="5" fill="#ff8c00" />
                      <circle cx="154" cy="48" r="5" fill="#ff8c00" />
                      <text x="166" y="53" fill="#ff8c00" fontSize="7" fontWeight="bold" fontFamily="monospace">Spoofing (0x316)</text>
                    </>
                  )}
                </svg>
              )}
            </div>
            <div className="vis-info-box font-mono" style={{ fontSize: '0.65rem', borderRadius: '0.5rem', marginTop: '0.5rem', textAlign: 'center' }}>
              <span>ANALYSIS_METHOD: Shannon Entropy + SVM Hypersphere</span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // 7. SETTING 탭 렌더링
  const renderSetting = () => {
    return (
      <div className="tab-page-container">
        <div className="page-header">
          <h2 style={{ color: 'var(--text-main)', fontSize: '1.6rem', fontWeight: '900' }}>⚙️ ccOS 관제 행정 및 임계치 설정</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: '0.3rem' }}>현대차 ccOS CAN 버스 침해 사고 감지 감도 및 방화벽 차단 필터 파라미터 튜닝 패널</p>
        </div>

        <div className="settings-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginTop: '1rem' }}>
          {/* 임계치 조절 슬라이더 카드 */}
          <div className="settings-card" style={{ padding: '1.75rem' }}>
            <h4 style={{ fontSize: '0.95rem', fontWeight: 'bold', color: 'var(--text-main)', borderBottom: '1px solid var(--border-slate)', paddingBottom: '0.75rem', marginBottom: '1.5rem' }}>능동 격리 임계값 세부 조절 (Threshold Tuner)</h4>
            <div className="settings-form" style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
              
              {/* DoS 슬라이더 */}
              <div className="setting-group-slider" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                <div className="slider-label-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem' }}>
                  <span className="title" style={{ color: 'var(--text-main)', fontWeight: 'bold' }}>DoS 공격 감지 주파수 임계치</span>
                  <span className="value font-mono" style={{ color: 'var(--color-primary)', fontWeight: 'bold', fontSize: '0.85rem' }}>{dosThreshold} Hz</span>
                </div>
                <input 
                  type="range" 
                  min="50" 
                  max="200" 
                  value={dosThreshold}
                  onChange={(e) => setDosThreshold(parseInt(e.target.value))}
                  style={{ width: '100%', accentColor: 'var(--color-primary)', cursor: 'pointer' }}
                />
                <p className="help-text" style={{ fontSize: '0.65rem', color: 'var(--text-muted)', lineHeight: '1.4', marginTop: '0.15rem' }}>단일 CAN ID 패킷 유입 빈도가 이 주파수보다 크면 해킹 플러딩으로 감지하여 강제 차단(Active Drop) 처리합니다.</p>
              </div>

              {/* 엔트로피 슬라이더 */}
              <div className="setting-group-slider" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                <div className="slider-label-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem' }}>
                  <span className="title" style={{ color: 'var(--text-main)', fontWeight: 'bold' }}>스푸핑 데이터 엔트로피 임계치</span>
                  <span className="value font-mono" style={{ color: 'var(--color-primary)', fontWeight: 'bold', fontSize: '0.85rem' }}>{entropyThreshold.toFixed(1)} Shannon</span>
                </div>
                <input 
                  type="range" 
                  min="1.0" 
                  max="6.0" 
                  step="0.1"
                  value={entropyThreshold}
                  onChange={(e) => setEntropyThreshold(parseFloat(e.target.value))}
                  style={{ width: '100%', accentColor: 'var(--color-primary)', cursor: 'pointer' }}
                />
                <p className="help-text" style={{ fontSize: '0.65rem', color: 'var(--text-muted)', lineHeight: '1.4', marginTop: '0.15rem' }}>CAN 페이로드 바이트 무질서도가 설정값을 넘으면 데이터 위장 스푸핑 공격으로 감지하고 즉각 Drop 시킵니다.</p>
              </div>

            </div>
          </div>

          {/* 시스템 행정 설정 카드 */}
          <div className="settings-card" style={{ padding: '1.75rem' }}>
            <h4 style={{ fontSize: '0.95rem', fontWeight: 'bold', color: 'var(--text-main)', borderBottom: '1px solid var(--border-slate)', paddingBottom: '0.75rem', marginBottom: '1.5rem' }}>ccOS 커널 보안 관리 설정 (System Admin)</h4>
            <div className="admin-options-list" style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
              
              {/* 산뜻하고 예쁜 파란색 틴트 배경이 들어간 옵션 아이템 */}
              <div className="admin-option-item" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', padding: '1.1rem', borderRadius: '0.75rem', boxShadow: '0 2px 4px rgba(37,99,235,0.02)' }}>
                <div className="option-text" style={{ flex: '1', paddingRight: '1rem' }}>
                  <h5 style={{ fontSize: '0.8rem', fontWeight: 'bold', color: 'var(--text-main)' }}>침해 감지 비상 경고음 송출</h5>
                  <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>차단 성공 및 CRITICAL 공격 발생 시 관제 데스크에 보안 경고 알람 소리 전개</p>
                </div>
                <label className="toggle-switch-label" style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
                  <input type="checkbox" defaultChecked style={{ width: '32px', height: '18px', accentColor: 'var(--color-primary)' }} />
                </label>
              </div>

              {/* 산뜻하고 예쁜 파란색 틴트 배경이 들어간 옵션 아이템 */}
              <div className="admin-option-item" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', padding: '1.1rem', borderRadius: '0.75rem', boxShadow: '0 2px 4px rgba(37,99,235,0.02)' }}>
                <div className="option-text" style={{ flex: '1', paddingRight: '1rem' }}>
                  <h5 style={{ fontSize: '0.8rem', fontWeight: 'bold', color: 'var(--text-main)' }}>섀도우 버퍼 필터링 활성화</h5>
                  <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>위협 감지 즉시 ccOS 버퍼에서 액티브 드롭 격리 기능 연동</p>
                </div>
                <label className="toggle-switch-label" style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
                  <input type="checkbox" defaultChecked style={{ width: '32px', height: '18px', accentColor: 'var(--color-primary)' }} />
                </label>
              </div>

              {/* API 인풋 박스 구역 - 흰색 배경에 산뜻한 연파랑 테두리 */}
              <div className="admin-option-item" style={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: '0.6rem', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', padding: '1.1rem', borderRadius: '0.75rem', boxShadow: '0 2px 4px rgba(37,99,235,0.02)' }}>
                <div className="option-text">
                  <h5 style={{ fontSize: '0.8rem', fontWeight: 'bold', color: 'var(--text-main)' }}>백엔드 파이썬 서버 API 엔드포인트 URL</h5>
                  <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '0.2rem', marginBottom: '0.25rem' }}>FastAPI 서버의 실시간 데이터 연동 Websocket 스트림 주소</p>
                </div>
                <input 
                  type="text" 
                  placeholder="ws://localhost:8000/api/can-stream" 
                  defaultValue="ws://localhost:8000/api/can-stream"
                  style={{ backgroundColor: '#ffffff', border: '1px solid #bfdbfe', padding: '0.6rem 0.8rem', borderRadius: '0.5rem', color: 'var(--text-main)', fontSize: '0.75rem', outline: 'none', transition: 'border-color 0.2s' }}
                  onFocus={(e) => e.target.style.borderColor = 'var(--color-primary)'}
                  onBlur={(e) => e.target.style.borderColor = '#bfdbfe'}
                />
              </div>

            </div>
          </div>
        </div>
      </div>
    );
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
        <div className="login-screen">
          {/* 상단 보안 모니터링 라벨 */}
          <div className="login-header-label">
            <span>SYSTEM_STATUS: SECURE_INITIALIZING</span>
          </div>

          {/* 중앙 로그인 카드 */}
          <div className="login-card">
            {/* 로고 영역 */}
            <div className="login-logo">
              <h1>RT-ADS</h1>
              <p>SECURE LOGIN PORTAL</p>
            </div>

            {/* 조건부 렌더링에 따른 서브 로그인 폼 (시안 및 기증 기능 연동) */}
            {loginView === 'LOGIN' && (
              <form onSubmit={handleLogin} className="login-form">
                <div className="form-group">
                  <label className="form-label">아이디 / ID</label>
                  <div className="input-container">
                    <span className="input-icon"><User size={18} /></span>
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
                    <span className="input-icon"><Lock size={18} /></span>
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

                <button type="submit" disabled={isAuthenticating} className="btn-login">
                  {isAuthenticating ? '로그인 인증 중...' : '로그인'}
                </button>

                <div className="login-links">
                  <span className="login-link-item" onClick={() => setLoginView('REGISTER')}>회원가입</span>
                  <span>|</span>
                  <span className="login-link-item" onClick={() => setLoginView('FIND_ID')}>아이디 찾기</span>
                  <span>|</span>
                  <span className="login-link-item" onClick={() => setLoginView('FIND_PW')}>비밀번호 찾기</span>
                </div>
              </form>
            )}

            {loginView === 'REGISTER' && (
              <form onSubmit={handleRegister} className="login-form">
                <h3 className="sub-form-title">회원가입 / SIGN UP</h3>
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
                <div className="login-links" style={{ justifyContent: 'center', marginTop: '1.25rem' }}>
                  <span className="login-link-item" onClick={() => { setRegEmpId(''); setRegName(''); setRegId(''); setRegPw(''); setLoginView('LOGIN'); }}>로그인 화면으로 돌아가기</span>
                </div>
              </form>
            )}

            {loginView === 'FIND_ID' && (
              <form onSubmit={handleFindId} className="login-form">
                <h3 className="sub-form-title">아이디 찾기 / FIND ID</h3>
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
                <div className="login-links" style={{ justifyContent: 'center', marginTop: '1.25rem' }}>
                  <span className="login-link-item" onClick={() => { setFindIdEmail(''); setLoginView('LOGIN'); }}>로그인 화면으로 돌아가기</span>
                </div>
              </form>
            )}

            {loginView === 'FIND_PW' && (
              <form onSubmit={handleFindPw} className="login-form">
                <h3 className="sub-form-title">비밀번호 찾기 / FIND PASSWORD</h3>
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
                <div className="login-links" style={{ justifyContent: 'center', marginTop: '1.25rem' }}>
                  <span className="login-link-item" onClick={() => { setFindPwId(''); setFindPwEmail(''); setLoginView('LOGIN'); }}>로그인 화면으로 돌아가기</span>
                </div>
              </form>
            )}
          </div>

          {/* 푸터 저작권 라벨 */}
          <div className="login-header-label" style={{ textAlign: 'center', fontSize: '10px' }}>
            RT-ADS SECURE TERMINAL V4.2.0 • RESTRICTED ACCESS
          </div>
        </div>
      ) : (
        
        /* 
          ========================================================================
            [화면 2] RT-ADS | 메인 대시보드 화면 (로그인 성공 시 렌더링)
          ========================================================================
        */
        <div className="dashboard-layout">
          {/* 🌐 상단 탑바 헤더 (시안.png 스펙 반영) */}
          <header className="top-header">
            <div className="top-header-left">
              <div className="top-logo-section">
                <h1>RT-ADS</h1>
                
              </div>
            </div>
            <div className="top-header-center">
              <span>RT-ADS | 레이아웃 최적화 및 영역 가독성 개선 대시보드</span>
            </div>
          </header>

          <div className="dashboard-screen">
            {/* [영역 A] 좌측 고정 사이드바 (20% 너비) */}
            <aside className="sidebar">
              <div className="space-y-8">

              {/* 메뉴 리스트 */}
              <nav className="nav-menu">
                <div 
                  className={`nav-item ${currentMenu === 'HOME' ? 'active' : ''}`}
                  onClick={() => setCurrentMenu('HOME')}
                >
                  <Home size={18} />
                  <span>HOME</span>
                </div>
                <div 
                  className={`nav-item ${currentMenu === 'CAN_TRAFFIC' ? 'active' : ''}`}
                  onClick={() => setCurrentMenu('CAN_TRAFFIC')}
                >
                  <Network size={18} />
                  <span>CAN 트래픽 모니터링</span>
                </div>
                <div 
                  className={`nav-item ${currentMenu === 'RESPONSE_STATUS' ? 'active' : ''}`}
                  onClick={() => setCurrentMenu('RESPONSE_STATUS')}
                >
                  <CheckCircle size={18} />
                  <span>대응 상태</span>
                </div>
                <div 
                  className={`nav-item ${currentMenu === 'TIMELINE' ? 'active' : ''}`}
                  onClick={() => setCurrentMenu('TIMELINE')}
                >
                  <AlertTriangle size={18} />
                  <span>공격 타임라인</span>
                </div>
                <div 
                  className={`nav-item ${currentMenu === 'THREAT_LEVEL' ? 'active' : ''}`}
                  onClick={() => setCurrentMenu('THREAT_LEVEL')}
                >
                  <Sparkles size={18} />
                  <span>위험수준 표기</span>
                </div>
                
                {/* [RBAC] 개발자 admin으로 로그인했을 때만 '데이터 시각화' 메뉴 보임 */}
                {loggedInUser.toLowerCase() === 'admin' && (
                  <div 
                    className={`nav-item ${currentMenu === 'DATA_VISUALIZATION' ? 'active' : ''}`}
                    onClick={() => setCurrentMenu('DATA_VISUALIZATION')}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/></svg>
                    <span>데이터 시각화</span>
                  </div>
                )}
                
                <div 
                  className={`nav-item ${currentMenu === 'SETTING' ? 'active' : ''}`}
                  onClick={() => setCurrentMenu('SETTING')}
                >
                  <Settings size={18} />
                  <span>SETTING</span>
                </div>

                {/* 명시적인 로그아웃 메뉴 추가 (사용자 요청 반영) */}
                <div 
                  className="nav-item logout-menu-item"
                  onClick={handleLogout}
                  style={{
                    marginTop: '1.5rem',
                    borderTop: '1px solid rgba(255,255,255,0.05)',
                    paddingTop: '1rem',
                    color: '#ff4b72'
                  }}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: '#ff4b72' }}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
                  <span style={{ fontWeight: 'bold' }}>로그아웃</span>
                </div>
              </nav>
            </div>

            {/* 관리자 프로필 카드 (사이드바 최하단 - 로그인한 계정에 따른 권한 자동 노출 및 로그아웃 단축 버튼 추가) */}
            <div className="profile-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', padding: '0.85rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div className="avatar-box" style={{ background: loggedInUser.toLowerCase() === 'admin' ? 'linear-gradient(135deg, #00f2fe, #6366f1)' : 'linear-gradient(135deg, #1e293b, #475569)' }}>
                  <User size={20} />
                </div>
                <div className="profile-info">
                  <h4>{loggedInUser.toLowerCase() === 'admin' ? '개발자 admin님' : `${loggedInUser} 엔지니어`}</h4>
                  <p>{loggedInUser.toLowerCase() === 'admin' ? 'SENIOR DEVELOPER' : 'SUBSYSTEM OPERATOR'}</p>
                </div>
              </div>
              
              {/* 원버튼 로그아웃 처리 트리거 */}
              <button 
                onClick={handleLogout}
                title="로그아웃"
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#1e293b',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  padding: '0.4rem',
                  borderRadius: '0.5rem',
                  transition: 'all 0.2s',
                  marginLeft: 'auto'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.color = '#ff0055';
                  e.currentTarget.style.backgroundColor = 'rgba(255,0,85,0.08)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.color = '#1e293b';
                  e.currentTarget.style.backgroundColor = 'transparent';
                }}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
              </button>
            </div>
          </aside>

          {/* [영역 B] 메인 콘텐츠 관제 대시보드 (80% 너비) */}
          <main className="main-content">
            {currentMenu === 'HOME' && renderHome()}
            {currentMenu === 'CAN_TRAFFIC' && renderCanTraffic()}
            {currentMenu === 'RESPONSE_STATUS' && renderResponseStatus()}
            {currentMenu === 'TIMELINE' && renderTimeline()}
            {currentMenu === 'THREAT_LEVEL' && renderThreatLevel()}
            {currentMenu === 'DATA_VISUALIZATION' && loggedInUser.toLowerCase() === 'admin' && renderDataVisualization()}
            {currentMenu === 'SETTING' && renderSetting()}
          </main>
        </div>
      </div>
      )}
    </div>
  );
}
