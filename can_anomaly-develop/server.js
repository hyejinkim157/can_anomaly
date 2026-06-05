// =============================================================================
// server.js — RT-ADS 인증·파일 업로드 게이트웨이 (Express, 포트 3000)
//
// 역할:
//   1) 로그인 / 회원가입 (PostgreSQL employees 테이블 + bcrypt 해시 검증)
//   2) 로그 파일 업로드 수신 (multer → Backend/uploads 저장)
//
// 참고: 실제 CAN 분석·추론은 별도 FastAPI 서비스(process_data/main.py, 포트 8001)가
//       담당한다. 이 Express 서버는 인증/업로드 프런트엔드 게이트웨이 역할만 한다.
//       → 두 서버가 모두 'uploads' 디렉터리에 쓰고, 업로드 엔드포인트가 두 곳에
//         존재한다는 점에 주의 (리뷰 항목 #8 참고).
// =============================================================================

const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { Pool } = require('pg');     // PostgreSQL 커넥션 풀
const bcrypt = require('bcrypt');   // 비밀번호 단방향 해시/검증

const app = express();
const PORT = 3000;

// [데이터베이스 연결 설정]
// ⚠️ 보안: DB 계정/비밀번호가 소스에 하드코딩되어 있다(리뷰 항목 #3).
//    운영 시에는 반드시 환경변수(process.env.DB_PASSWORD 등)로 분리할 것.
//    또한 process_data/db.py의 DB_URL과 값이 중복되므로 한쪽이 바뀌면 동기화 누락 위험.
const dbConfig = {
  user: 'postgres',            // PostgreSQL 사용자 이름
  host: 'localhost',           // DB 호스트 (로컬 PC)
  database: 'test_db',         // 대상 데이터베이스 이름
  password: '1234',            // ⚠️ 평문 비밀번호 — 환경변수로 이전 필요
  port: 5432,                  // PostgreSQL 기본 포트
};

// =============================================================================
// DB 자동 생성 및 스키마 초기화
// =============================================================================

async function ensureDatabaseExists() {
  // test_db가 없을 수도 있으므로, 기본 postgres DB에 먼저 접속한다.
  const adminPool = new Pool({
    user: dbConfig.user,
    host: dbConfig.host,
    database: 'postgres',
    password: dbConfig.password,
    port: dbConfig.port,
  });

  try {
    const dbCheck = await adminPool.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [dbConfig.database]
    );

    if (dbCheck.rows.length === 0) {
      await adminPool.query(`CREATE DATABASE ${dbConfig.database}`);
      console.log(`✅ 데이터베이스 생성 완료: ${dbConfig.database}`);
    } else {
      console.log(`✅ 데이터베이스 존재 확인: ${dbConfig.database}`);
    }
  } finally {
    await adminPool.end();
  }
}

async function initSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS employees (
      id SERIAL PRIMARY KEY,
      emp_no VARCHAR(50) UNIQUE NOT NULL,
      user_id VARCHAR(50) UNIQUE NOT NULL,
      user_pw VARCHAR(255) NOT NULL,
      user_name VARCHAR(100) NOT NULL,
      email VARCHAR(255),
      status VARCHAR(20) DEFAULT 'USER',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  console.log('✅ employees 테이블 확인/생성 완료');
}

// 커넥션 풀: 요청마다 새 연결을 만들지 않고 재사용해 성능/동시성을 확보한다.
let pool;



// 1. 미들웨어 설정
//    cors(): 모든 출처 허용 — 프런트엔드(Vite :5173 등)에서의 호출을 받기 위함.
//            ⚠️ 운영에서는 허용 도메인을 화이트리스트로 제한하는 것이 안전하다.
//    express.json(): 요청 본문(JSON)을 자동 파싱해 req.body로 노출.
app.use(cors());
app.use(express.json());

// 2. 업로드 폴더 생성 — 없으면 한 번 생성(존재하면 건너뜀).
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir);
}

// 3. 파일 저장 규칙 설정 (multer diskStorage)
//    destination: 저장 폴더를 uploadDir로 고정.
//    filename   : 저장 파일명 결정. 브라우저가 latin1로 보낸 한글 파일명을
//                 utf8로 디코딩해 원본 이름을 복원한다.
//
//    ⚠️ 보안(리뷰 항목 #1): originalName을 검증 없이 그대로 저장 경로로 사용하면
//       "../../foo" 같은 이름으로 uploadDir 밖에 파일을 쓰는 경로 조작(path traversal)이
//       가능하다. path.basename()으로 디렉터리 구분자를 제거해야 한다.
//    ⚠️ 동작(리뷰 항목 #4): 같은 이름으로 다시 업로드하면 기존 파일을 조용히 덮어쓴다.
//       (재업로드 오류 스크린샷과 관련) 타임스탬프/UUID 접두어로 충돌을 피하는 것을 권장.
const storage = multer.diskStorage({
  destination: (req, file, cb) => { cb(null, uploadDir); },
  filename: (req, file, cb) => {
    const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
    cb(null, originalName);
  }
});
const upload = multer({ storage: storage });

// 헬스 체크용 루트 — 서버 구동 여부를 브라우저로 빠르게 확인.
app.get('/', (req, res) => { res.send('백엔드 관제 서버 작동 중'); });

// ── 로그인 처리 핸들러 ───────────────────────────────────────────────────────
// 흐름: 입력 검증 → employees에서 user_id 조회 → bcrypt로 평문/해시 비교 → 결과 반환.
//
// ⚠️ 보안(리뷰 항목 #5, 계정 열거): 아이디 부재("존재하지 않는 아이디")와
//    비밀번호 불일치("비밀번호가 일치하지 않습니다")의 메시지를 분리하면
//    공격자가 유효한 아이디를 식별할 수 있다. 두 경우 모두 동일한 일반 메시지
//    ("아이디 또는 비밀번호가 올바르지 않습니다")로 통일하는 것이 안전하다.
//    또한 실패 시에도 200을 반환하므로(success:false), 표준적으로는 401을 고려할 만하다.
const handleLogin = async (req, res) => {
  const { id, password } = req.body;

  // 필수 입력 검증 — 아이디/비밀번호 중 하나라도 비면 즉시 반려.
  if (!id || !password) {
    return res.json({ success: false, message: '아이디와 비밀번호를 모두 입력해 주세요.' });
  }

  try {
    // 1) PostgreSQL에서 사용자 조회.
    //    파라미터 바인딩($1)을 사용하므로 SQL 인젝션에 안전하다.
    const userResult = await pool.query(
      'SELECT user_id, user_pw, user_name FROM employees WHERE user_id = $1',
      [id]
    );

    if (userResult.rows.length === 0) {
      return res.json({ success: false, message: '존재하지 않는 아이디입니다.' });
    }

    const user = userResult.rows[0];

    // 2) 입력 평문 비밀번호를 DB의 bcrypt 해시(user_pw)와 비교.
    //    bcrypt.compare는 솔트를 해시에서 추출해 동일 알고리즘으로 재계산 후 비교한다.
    const isMatch = await bcrypt.compare(password, user.user_pw);

    if (isMatch) {
      console.log(`🔑 [로그인 성공] 사용자: ${user.user_name} (${user.user_id})`);
      return res.json({ 
        success: true, 
        userId: user.user_id, 
        userName: user.user_name 
      });
    } else {
      return res.json({ success: false, message: '비밀번호가 일치하지 않습니다.' });
    }

  } catch (error) {
    console.error('❌ 로그인 처리 중 DB 에러 발생:', error);
    return res.status(500).json({ success: false, message: '서버 내부 오류가 발생했습니다.' });
  }
};
// 프런트엔드 요청 경로 호환을 위해 두 경로에 동일 핸들러를 바인딩.
app.post('/login', handleLogin);
app.post('/api/login', handleLogin);


// ── 회원가입 처리 API ────────────────────────────────────────────────────────
// 흐름: 필수값 검증 → 아이디/사원번호 중복 검사 → 비밀번호 bcrypt 해시 → INSERT.
app.post('/api/signup', async (req, res) => {
  const { emp_no, user_name, user_id, user_pw, email } = req.body;

  // 필수 예외 처리
  if (!emp_no || !user_name || !user_id || !user_pw) {
    return res.status(400).json({ success: false, message: '필수 가입 정보가 누락되었습니다.' });
  }

  try {
    // 1) 아이디 혹은 사원번호가 이미 존재하는지 중복 검사
    const checkUser = await pool.query(
      'SELECT user_id, emp_no FROM employees WHERE user_id = $1 OR emp_no = $2',
      [user_id, emp_no]
    );

    if (checkUser.rows.length > 0) {
      return res.status(400).json({ 
        success: false, 
        message: '이미 가입된 사원번호이거나 존재하는 아이디입니다.' 
      });
    }

    // 2) 비밀번호 단방향 해시 암호화 (Salt Round: 10)
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(user_pw, saltRounds);

    // 3) PostgreSQL DB에 최종 저장 (INSERT)
    // status는 기본값(DEFAULT)이 'USER'이므로 쿼리에서 생략해도 자동으로 들어갑니다.
    const insertQuery = `
      INSERT INTO employees (emp_no, user_id, user_pw, user_name, email)
      VALUES ($1, $2, $3, $4, $5)
    `;
    
    // 이메일은 UI상에 없으므로 공백문자 대신 빈 스트링 혹은 기본 형식 값 대입
    const userEmail = email || `${user_id}@company.com`; 

    await pool.query(insertQuery, [emp_no, user_id, hashedPassword, user_name, userEmail]);

    console.log('====================================');
    console.log('🎉 DB 저장 완벽 성공!');
    console.log(`사원: ${user_name} (${user_id}) 등록 완료`);
    console.log('====================================');

    return res.status(200).json({ success: true, message: '회원가입이 완료되었습니다.' });

  } catch (error) {
    console.error('❌ 회원가입 DB 처리 중 에러 발생:', error);
    return res.status(500).json({ success: false, message: '서버 내부 오류가 발생했습니다.' });
  }
});


// 6. 파일 업로드 API
//    multipart/form-data의 'logFile' 단일 파일을 받아 uploads에 저장한다.
//    ⚠️ 이 엔드포인트는 파일을 저장만 할 뿐, 추론을 트리거하지 않는다.
//       실제 분석은 FastAPI(:8001)의 /api/upload가 수행한다(리뷰 항목 #8).
app.post('/upload', upload.single('logFile'), (req, res) => {
  if (!req.file) { return res.status(400).json({ success: false, message: '업로드된 파일이 없습니다.' }); }
  res.json({ success: true, filename: req.file.originalname });
});

// =========================================================================
// [추가된 부분] 실제 DB 연동 회원가입 및 로그인 API
// =========================================================================

// 1. 회원가입 API
app.post('/api/register', async (req, res) => {
  const { emp_no, user_id, user_pw, user_name, email } = req.body;

  try {
    // 비밀번호 암호화 (bcrypt)
    const hashedPassword = await bcrypt.hash(user_pw, 10);
    const userEmail = email || `${user_id}@company.com`; 

    // DB에 저장
    const insertQuery = `
      INSERT INTO employees (emp_no, user_id, user_pw, user_name, email)
      VALUES ($1, $2, $3, $4, $5)
    `;
    await pool.query(insertQuery, [emp_no, user_id, hashedPassword, user_name, userEmail]);

    res.status(200).json({ success: true, message: '회원가입이 완료되었습니다.' });
  } catch (error) {
    console.error('회원가입 에러:', error);
    // 중복된 아이디 등 DB 에러 처리
    if (error.code === '23505') {
      return res.status(400).json({ success: false, message: '이미 존재하는 사번이거나 아이디입니다.' });
    }
    res.status(500).json({ success: false, message: '서버 에러가 발생했습니다.' });
  }
});

// 7. 서버 시작
async function startServer() {
  try {
    // 1. test_db 데이터베이스가 없으면 생성
    await ensureDatabaseExists();

    // 2. 이제 test_db에 연결
    pool = new Pool(dbConfig);

    // 3. DB 연결 확인
    const client = await pool.connect();
    console.log('✅ PostgreSQL 데이터베이스 연결 성공!');
    client.release();

    // 4. employees 테이블 없으면 생성
    await initSchema();

    // 5. 서버 시작
    app.listen(PORT, () => {
      console.log(`==================================================`);
      console.log(`  백엔드 연동 서버가 ${PORT}번 포트에서 구동을 시작했습니다.`);
      console.log(`==================================================`);
    });

  } catch (error) {
    console.error('❌ 서버 시작 실패:', error);
    process.exit(1);
  }
}

startServer();