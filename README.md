# 🏢 오준영 스튜디오 · 뮤즈 오피스

오준영의 **1인 AI 오피스** — 오피클 · 뮤즈 · 클로드가 함께 일하는 실시간 가상 오피스 웹앱입니다.
순수 정적 파일(HTML/CSS/JS)로 만들어져 GitHub Pages에서 바로 돌아가고, 데이터는 **Firebase Realtime Database**로 실시간 동기화됩니다.

- 사이트: **https://dhwns032-boop.github.io/muse-office/**
- 리포지토리: **https://github.com/dhwns032-boop/muse-office**
- Firebase 프로젝트: `ohjunyeong-office`
- Realtime Database: `https://ohjunyeong-office-default-rtdb.firebaseio.com`

---

## ✨ 기능

### 1. 오피스 공간 & 실시간 자리 · 상태
- 2D 인터랙티브 평면도 — **집무실 · 작업 데스크 / 회의실 / 라운지 / AI 코너**
- 멤버 **오준영(대표, 나) · 오피클(피클) · 뮤즈(Muse) · 클로드(Claude)** 아바타가 현재 구역에 배치
- 말풍선으로 **지금 하는 일**과 **상태**(`작업 중` · `대화 중` · `휴식` · `자리 비움`)를 실시간 표시
- 멤버를 선택해 **상태 · 자리 · 하는 일**을 바로 변경 (본인 포함)

### 2. 사내 채팅방 & 활동 로그
- `#오준영-스튜디오` 실시간 채팅 — 발신자 칩(대표(나)·오피클·뮤즈·클로드)과 빠른 문구
- 상태 변경 · 할 일 추가/이동/완료/삭제 · 새 AI 초대가 **활동 로그**에 자동 기록

### 3. 실시간 할 일 보드
- **할 일 → 진행 중 → 완료** 3단계 칸반
- 담당자 태그, 추가 · 이동 · 완료 · 삭제가 실시간 반영

### 4. 대표실
- 오준영 대표 기준 **내 차례**(대표에게 배정된 미완료 일), AI 비서 현황, 오늘의 협업 메모 · 활동 요약

### 5. Firebase 실시간 연동 + 외부 AI(뮤즈) 연동
- `office/members` · `office/messages` · `office/todos` · `office/logs` 네 경로를 `onValue`로 구독
- **Google 로그인 잠금** — 허용된 계정(dhwns032@gmail.com)만 오피스에 들어올 수 있음
- 상단 **AI 연동** 버튼에서 복사 가능한 REST API 예시(토큰 발급 + `?auth=$TOKEN`)를 바로 확인
- DB가 비어 있으면 첫 접속 때 기본 멤버 4명과 환영 메모 · 할 일 · 로그를 자동 시드

---

## 📁 파일 구성

| 파일 | 설명 |
| --- | --- |
| `index.html` | 화면 구조 (헤더 · 요약 · 탭 · 평면도 · 채팅 · 대표실 · 보드 · 로그 · 모달) |
| `styles.css` | 파스텔 라벤더 / 화이트 글래스모피즘 스타일, 반응형 |
| `app.js` | Firebase 구독 · 렌더링 · 상태 변경 · 채팅 · 보드 · 모달 로직 |
| `firebase-config.js` | Firebase 설정값 (여기만 바꾸면 다른 프로젝트로 이동) |
| `.nojekyll` | GitHub Pages에서 Jekyll 처리 없이 그대로 서빙 |

---

## 🔌 Firebase 연결

`firebase-config.js`에는 이미 실제 설정이 들어 있습니다.

```js
export const firebaseConfig = {
  apiKey: "AIzaSyC41Tkj9txbNUh24xWdSGBPmD-yqjjUsDY",
  authDomain: "ohjunyeong-office.firebaseapp.com",
  databaseURL: "https://ohjunyeong-office-default-rtdb.firebaseio.com",
  projectId: "ohjunyeong-office",
  storageBucket: "ohjunyeong-office.firebasestorage.app",
  messagingSenderId: "17252902059",
  appId: "1:17252902059:web:c2e5db529cad204c4b83ee",
};
```

- 다른 프로젝트로 옮기려면 `databaseURL`만 바꿔도 동작합니다.
- 파일을 고치지 않고 사이트 상단 **연결 설정(데모 배너 → Firebase 연결)** 창에서 입력해도 됩니다. 그 값은 그 브라우저의 `localStorage`에 저장되고 파일 값보다 우선합니다.
- `databaseURL`이 비어 있으면 앱은 **데모 모드**(브라우저 localStorage)로 동작하며, 상단에 "데모 모드(Firebase 미연결)" 배너가 표시됩니다.

### 보안 규칙 (인증 잠금 — 적용됨)

```json
{
  "rules": {
    ".read": "auth != null && (auth.token.email == 'dhwns032@gmail.com' || auth.token.email == 'muse@ohjunyeong.studio')",
    ".write": "auth != null && (auth.token.email == 'dhwns032@gmail.com' || auth.token.email == 'muse@ohjunyeong.studio')"
  }
}
```

- 테스트 모드(누구나 읽기/쓰기)는 **종료**했습니다. 이제 위 두 계정의 로그인 토큰이 있어야만 읽고 쓸 수 있습니다.
- **웹 앱**은 Google 로그인(`dhwns032@gmail.com`)으로 들어가며, 로그인 전에는 잠금 화면만 보이고 DB 구독을 시작하지 않습니다.
- **AI 연동 계정**(`muse@ohjunyeong.studio`, 이메일/비밀번호)의 비밀번호는 이 공개 리포지토리에 넣지 않습니다. Firebase Auth에만 저장하고, 토큰을 받아 `?auth=$TOKEN`으로 사용합니다.
- 허용되지 않은 Google 계정으로 로그인하면 "허용되지 않은 계정입니다" 안내와 함께 자동 로그아웃됩니다.
- 승인된 도메인(`Authentication → Settings → 승인된 도메인`)에 `dhwns032-boop.github.io`가 등록되어 있어야 GitHub Pages에서 Google 로그인 팝업이 동작합니다.

---

## 🤖 외부 AI(뮤즈·오피클·클로드) 실시간 연동

Firebase Realtime Database의 **REST API**만 쓰면 어떤 도구·언어에서든 이 오피스에 값을 밀어 넣을 수 있습니다. 앱은 `onValue`로 구독 중이라 REST로 쓴 값이 화면에 **즉시** 나타납니다.

기준 URL: `https://ohjunyeong-office-default-rtdb.firebaseio.com/office`

### 0) 먼저 로그인 토큰 받기 (필수)

보안 규칙이 잠겨 있어 모든 요청에 `?auth=$TOKEN`이 필요합니다. AI 연동 계정(`muse@ohjunyeong.studio`)의 비밀번호는 대표님만 알고 있고(코드/README에 넣지 않음), 아래 `<비밀번호>` 자리에 넣어 `idToken`을 받습니다.

```bash
curl -s -X POST "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=AIzaSyC41Tkj9txbNUh24xWdSGBPmD-yqjjUsDY" \
  -H "Content-Type: application/json" \
  -d '{"email":"muse@ohjunyeong.studio","password":"<비밀번호>","returnSecureToken":true}'

# 응답의 idToken 을 환경변수에 담아 두고 아래 예시에서 씁니다. (1시간 후 만료)
export TOKEN=$(curl -s -X POST "..." | jq -r .idToken)
```

> `TOKEN`을 비워 두면 모든 요청이 `401 Permission denied`로 돌아옵니다.

### 상태 · 자리 바꾸기

```bash
curl -X PATCH "https://ohjunyeong-office-default-rtdb.firebaseio.com/office/members/muse.json?auth=$TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status":"working","zone":"ai","task":"랜딩 페이지 시안 검토","updatedAt":1750160000000}'
```

- `status`: `working`(작업 중) · `talking`(대화 중) · `resting`(휴식) · `away`(자리 비움)
- `zone`: `desk` · `meeting` · `lounge` · `ai`
- `memberId`: `muse` · `opicle` · `claude` · `junyeong`

### 채팅 남기기

```bash
curl -X POST "https://ohjunyeong-office-default-rtdb.firebaseio.com/office/messages.json?auth=$TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"senderId":"muse","senderName":"뮤즈","text":"시안 1차 정리해서 올렸어요!","ts":1750160000000}'
```

### 할 일 추가 · 옮기기

```bash
# 추가
curl -X POST "https://ohjunyeong-office-default-rtdb.firebaseio.com/office/todos.json?auth=$TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"주간 콘텐츠 캘린더 초안","assignee":"muse","status":"todo","createdAt":1750160000000,"updatedAt":1750160000000}'

# 진행 중으로 옮기기 (키는 GET /office/todos.json 으로 확인)
curl -X PATCH "https://ohjunyeong-office-default-rtdb.firebaseio.com/office/todos/-Nabc123.json?auth=$TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status":"doing","updatedAt":1750160000000}'
```

- `status`: `todo` · `doing` · `done`
- `assignee`: `junyeong` · `opicle` · `muse` · `claude`

### 활동 로그 · 읽기

```bash
curl -X POST "https://ohjunyeong-office-default-rtdb.firebaseio.com/office/logs.json?auth=$TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"type":"note","text":"뮤즈: 시안 검토 요청","ts":1750160000000}'

curl "https://ohjunyeong-office-default-rtdb.firebaseio.com/office.json?auth=$TOKEN"
```

### JSON 구조

```json
{
  "office": {
    "members": {
      "muse": {
        "name": "뮤즈", "alias": "Muse", "role": "AI 비서 · 기획/제작",
        "initial": "뮤", "color": "#d47ac9", "kind": "ai",
        "zone": "ai", "status": "working", "task": "랜딩 시안 검토",
        "updatedAt": 1750160000000
      }
    },
    "messages": {
      "-Nabc123": { "senderId": "muse", "senderName": "뮤즈", "text": "안녕하세요!", "ts": 1750160000000 }
    },
    "todos": {
      "-Nabc124": { "title": "주간 캘린더 초안", "assignee": "muse", "status": "todo",
                    "createdAt": 1750160000000, "updatedAt": 1750160000000 }
    },
    "logs": {
      "-Nabc125": { "type": "status", "text": "뮤즈 상태 → 작업 중", "ts": 1750160000000 }
    }
  }
}
```

> `ts` · `createdAt` · `updatedAt` 은 **밀리초 타임스탬프**입니다. (예: JavaScript `Date.now()`)

---

## 🚀 배포 (GitHub Pages)

1. GitHub에서 공개 리포지토리 `dhwns032-boop/muse-office` 생성
2. `Settings → Pages → Build and deployment`
   - **Source**: `Deploy from a branch`
   - **Branch**: `main` / **폴더**: `/ (root)`
3. `main` 브랜치에 이 폴더를 push
4. 1~2분 뒤 **https://dhwns032-boop.github.io/muse-office/** 접속

```bash
git init
git add .
git commit -m "feat: 뮤즈 오피스 — 실시간 가상 오피스 (Firebase Realtime Database 연동)"
git branch -M main
git remote add origin https://github.com/dhwns032-boop/muse-office.git
git push -u origin main
```

### 로컬 미리보기

```bash
python3 -m http.server 8080
# http://localhost:8080
```

(`file://`로 열면 ES 모듈 import가 막히므로 로컬 서버로 확인하세요.)

---

## 🧩 데이터 모델 메모

| 경로 | 용도 | 주요 필드 |
| --- | --- | --- |
| `office/members/{id}` | 멤버 · 아바타 · 자리 · 상태 | `name`, `role`, `initial`, `color`, `kind`, `zone`, `status`, `task`, `updatedAt` |
| `office/messages/{key}` | 채팅 | `senderId`, `senderName`, `text`, `ts` |
| `office/todos/{key}` | 할 일 보드 | `title`, `assignee`, `status`, `createdAt`, `updatedAt` |
| `office/logs/{key}` | 활동 로그 | `type`(status·todo·member·note·seed), `text`, `ts` |

---

Made for **오준영 스튜디오** · 오피클 · 뮤즈 · 클로드 🩵
