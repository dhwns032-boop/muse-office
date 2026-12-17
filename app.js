/**
 * 오준영 스튜디오 · 뮤즈 오피스
 * ------------------------------------------------------------
 *  · office/members, office/messages, office/todos, office/logs 를
 *    Firebase Realtime Database 의 onValue 로 실시간 구독합니다.
 *  · firebase-config.js 에 databaseURL 이 없으면 localStorage 기반
 *    데모 모드로 동작합니다.
 * ------------------------------------------------------------
 */

import { firebaseConfig as FILE_CONFIG, OFFICE_ROOT } from "./firebase-config.js";

/* ============================================================
   0. 인증 · 접근 제어
   ------------------------------------------------------------
   · Firebase Realtime Database 보안 규칙이 아래 두 계정만 허용합니다.
       - 대표님(웹 로그인):  dhwns032@gmail.com
       - AI 연동(REST):     muse@ohjunyeong.studio
   · 로그인 전에는 RTDB 를 구독하지 않고 잠금 화면만 보입니다.
   · AI 연동 계정의 비밀번호는 이 공개 코드에 넣지 않습니다(오직 Firebase Auth 에만).
   ============================================================ */

const ALLOWED_EMAILS = ["dhwns032@gmail.com", "muse@ohjunyeong.studio"];
const FIREBASE_SDK = "https://www.gstatic.com/firebasejs/11.0.2/";
const SUB_PATHS = ["members", "messages", "todos", "logs"];
const SIGNIN_LABEL = "dhwns032@gmail.com Google 계정으로 로그인";

const AUTH_ERROR_TEXT = {
  "auth/popup-closed-by-user": "로그인 창을 닫아 로그인하지 않았어요",
  "auth/cancelled-popup-request": "로그인 창을 닫아 로그인하지 않았어요",
  "auth/unauthorized-domain": "이 도메인이 Firebase 승인된 도메인에 없어서 로그인할 수 없어요",
  "auth/operation-not-allowed": "Firebase 에서 Google 로그인이 꺼져 있어요",
  "auth/network-request-failed": "네트워크에 연결하지 못했어요",
  "auth/internal-error": "로그인 처리 중 오류가 났어요",
};

/* ============================================================
   1. 상수
   ============================================================ */

const DEMO_KEY = "museOffice.demo.v2";
const CONFIG_KEY = "museOffice.firebaseConfig.v1";
const ORDER = ["junyeong", "opicle", "muse", "claude"];

const ZONES = [
  { id: "desk", name: "집무실 · 작업 데스크", icon: "🖥️", emptyText: "아직 아무도 없어요" },
  { id: "meeting", name: "회의실", icon: "🗣️", emptyText: "회의실이 비어 있어요" },
  { id: "lounge", name: "라운지", icon: "☕", emptyText: "조용한 라운지" },
  { id: "ai", name: "AI 코너", icon: "✨", emptyText: "AI 비서 자리" },
];

const STATUSES = [
  { id: "working", label: "작업 중", color: "#34c78a" },
  { id: "talking", label: "대화 중", color: "#7c8cf8" },
  { id: "resting", label: "휴식", color: "#f2b857" },
  { id: "away", label: "자리 비움", color: "#b3aec4" },
];

const COLUMNS = [
  { id: "todo", label: "할 일" },
  { id: "doing", label: "진행 중" },
  { id: "done", label: "완료" },
];

const QUICK_PHRASES = ["오늘 한 일 완료!", "인수인계 확인", "수고했어요 ✨"];

const LOG_ICON = {
  status: "🔄",
  todo: "✅",
  member: "👥",
  chat: "💬",
  note: "📝",
  seed: "✨",
};

const DEFAULT_MEMBERS = {
  junyeong: {
    id: "junyeong", name: "오준영", alias: "", role: "대표 · 파운더", initial: "준",
    color: "#6d5bb8", kind: "owner", zone: "desk", status: "working", task: "오늘의 오피스 점검",
  },
  opicle: {
    id: "opicle", name: "오피클", alias: "피클", role: "AI 비서 · 실행/일정", initial: "피",
    color: "#8b5cf6", kind: "ai", zone: "ai", status: "working", task: "일정과 메일 정리 중",
  },
  muse: {
    id: "muse", name: "뮤즈", alias: "Muse", role: "AI 비서 · 기획/제작", initial: "뮤",
    color: "#d47ac9", kind: "ai", zone: "ai", status: "talking", task: "오피스 화면 다듬는 중",
  },
  claude: {
    id: "claude", name: "클로드", alias: "Claude", role: "AI 비서 · 리서치/글쓰기", initial: "C",
    color: "#e0a06a", kind: "ai", zone: "meeting", status: "working", task: "참고 자료 조사 중",
  },
};

const FALLBACK_COLORS = ["#7aa7f0", "#5fc2b4", "#f08a8a", "#b08bf0", "#f0b95f", "#8fc46a"];

/* ============================================================
   2. 상태
   ============================================================ */

const state = {
  mode: "demo",
  tab: "floor",
  members: {},
  messages: {},
  todos: {},
  logs: {},
  selectedMember: "muse",
  sender: "junyeong",
  taskDraft: "",
};

let store = null;
let firebaseBundle = null;
let sessionEmail = "";
let subscribed = false;
let pendingAuthNotice = "";

/* ============================================================
   3. 도우미
   ============================================================ */

const $ = (sel, root = document) => root.querySelector(sel);

function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function statusMeta(id) {
  return STATUSES.find((s) => s.id === id) || STATUSES[0];
}

function zoneMeta(id) {
  return ZONES.find((z) => z.id === id) || ZONES[3];
}

function columnMeta(id) {
  return COLUMNS.find((c) => c.id === id) || COLUMNS[0];
}

function isOwner(member) {
  return !!member && (member.kind === "owner" || member.id === "junyeong");
}

function memberLabel(member) {
  if (!member) return "";
  if (isOwner(member)) return member.name + "(나)";
  return member.alias ? member.name + "(" + member.alias + ")" : member.name;
}

function nameOf(id) {
  const m = state.members[id];
  return m ? m.name : String(id || "");
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function fmtTime(ts) {
  const d = new Date(Number(ts) || Date.now());
  let h = d.getHours();
  const m = pad2(d.getMinutes());
  const ampm = h < 12 ? "오전" : "오후";
  h = h % 12 || 12;
  return ampm + " " + h + ":" + m;
}

function fmtDay(ts) {
  const d = new Date(Number(ts) || Date.now());
  const now = new Date();
  const yesterday = new Date(now.getTime() - 86400000);
  const head = d.getMonth() + 1 + "월 " + d.getDate() + "일";
  if (d.toDateString() === now.toDateString()) return "오늘 · " + head;
  if (d.toDateString() === yesterday.toDateString()) return "어제 · " + head;
  return d.getFullYear() + "년 " + head;
}

function fmtStamp(ts) {
  const d = new Date(Number(ts) || Date.now());
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return fmtTime(ts);
  return d.getMonth() + 1 + "/" + d.getDate() + " " + fmtTime(ts);
}

function dayStart() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function sortedMembers() {
  return Object.values(state.members).sort((a, b) => {
    const ia = ORDER.indexOf(a.id);
    const ib = ORDER.indexOf(b.id);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    return String(a.name).localeCompare(String(b.name), "ko");
  });
}

function aiMembers() {
  return sortedMembers().filter((m) => !isOwner(m));
}

function memberList() {
  return Object.entries(state.members).map(([id, m]) => Object.assign({ id: id }, m));
}

function todoList() {
  return Object.entries(state.todos).map(([id, t]) => Object.assign({ id: id }, t));
}

function messageList() {
  return Object.entries(state.messages)
    .map(([id, m]) => Object.assign({ id: id }, m))
    .sort((a, b) => (Number(a.ts) || 0) - (Number(b.ts) || 0));
}

function logList() {
  return Object.entries(state.logs)
    .map(([id, l]) => Object.assign({ id: id }, l))
    .sort((a, b) => (Number(b.ts) || 0) - (Number(a.ts) || 0));
}

function normalizeMembers(raw) {
  const out = {};
  Object.entries(raw || {}).forEach(([id, m]) => {
    if (!m || typeof m !== "object") return;
    out[id] = {
      id: id,
      name: m.name || id,
      alias: m.alias || "",
      role: m.role || "",
      initial: m.initial || String(m.name || "?").slice(0, 1),
      color: m.color || "#a78bfa",
      kind: m.kind || (id === "junyeong" ? "owner" : "ai"),
      zone: m.zone || "ai",
      status: m.status || "working",
      task: m.task || "",
      updatedAt: Number(m.updatedAt) || 0,
    };
  });
  return out;
}

/* ============================================================
   4. 시드 데이터
   ============================================================ */

function welcomeMessages(now) {
  return {
    w1: {
      senderId: "muse", senderName: "뮤즈",
      text: "오피스 오픈했어요! 저는 뮤즈입니다. 평면도에서 제 상태나 자리를 바꾸면 이 채팅방과 활동 로그에 바로 반영돼요.",
      ts: now - 9 * 60000,
    },
    w2: {
      senderId: "opicle", senderName: "오피클",
      text: "오피클입니다. 할 일 보드에 오늘 볼 일을 올려뒀어요. 담당자를 정해 맡기면 제가 확인하고 진행 상황을 남기겠습니다.",
      ts: now - 7 * 60000,
    },
    w3: {
      senderId: "claude", senderName: "클로드",
      text: "클로드입니다. 자료 조사와 글쓰기로 합류했어요. 필요한 주제가 있으면 대표실이나 이 채팅방에 남겨 주세요.",
      ts: now - 5 * 60000,
    },
  };
}

function welcomeTodos(now) {
  return {
    t1: { title: "오피스 평면도에 새 AI 자리 추가", assignee: "junyeong", status: "todo", createdAt: now - 60000, updatedAt: now - 60000 },
    t2: { title: "이번 주 콘텐츠 캘린더 초안 정리", assignee: "muse", status: "doing", createdAt: now - 120000, updatedAt: now - 60000 },
    t3: { title: "받은 메일에서 이번 주 일정 뽑아 정리", assignee: "opicle", status: "doing", createdAt: now - 180000, updatedAt: now - 120000 },
    t4: { title: "참고 자료 리서치 요약", assignee: "claude", status: "done", createdAt: now - 240000, updatedAt: now - 300000 },
    t5: { title: "금요일 회의 안건 정리", assignee: "junyeong", status: "todo", createdAt: now - 300000, updatedAt: now - 300000 },
  };
}

function welcomeLogs(now) {
  return {
    l1: { type: "seed", text: "오피스가 문을 열었어요 — 멤버 4명이 입주했습니다", ts: now - 600000 },
    l2: { type: "todo", text: '할 일 "참고 자료 리서치 요약" 완료 (클로드)', ts: now - 300000 },
    l3: { type: "status", text: "뮤즈 상태 → 대화 중", ts: now - 200000 },
  };
}

function buildSeed() {
  const now = Date.now();
  return {
    members: JSON.parse(JSON.stringify(DEFAULT_MEMBERS)),
    messages: welcomeMessages(now),
    todos: welcomeTodos(now),
    logs: welcomeLogs(now),
  };
}

/* ============================================================
   5. 저장소 — 데모(localStorage)
   ============================================================ */

function loadDemoDb() {
  try {
    const raw = localStorage.getItem(DEMO_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.members && Object.keys(parsed.members).length) return parsed;
    }
  } catch (err) {
    /* 무시하고 새로 만든다 */
  }
  return buildSeed();
}

function createDemoStore() {
  let db = loadDemoDb();
  const subs = [];

  const read = (path) =>
    String(path || "")
      .split("/")
      .filter(Boolean)
      .reduce((acc, key) => (acc && typeof acc === "object" ? acc[key] : undefined), db);

  const persist = () => {
    try {
      localStorage.setItem(DEMO_KEY, JSON.stringify(db));
    } catch (err) {
      console.warn("[muse-office] localStorage 저장 실패", err);
    }
  };

  const broadcast = () => {
    subs.forEach((sub) => sub.cb(read(sub.path) || {}));
  };

  const write = (path, updater) => {
    const keys = String(path || "").split("/").filter(Boolean);
    if (!keys.length) {
      db = updater(db) || {};
      persist();
      broadcast();
      return;
    }
    let node = db;
    for (let i = 0; i < keys.length - 1; i += 1) {
      const key = keys[i];
      if (typeof node[key] !== "object" || node[key] === null) node[key] = {};
      node = node[key];
    }
    const last = keys[keys.length - 1];
    const next = updater(node[last]);
    if (next === undefined) delete node[last];
    else node[last] = next;
    persist();
    subs.forEach((sub) => {
      if (sub.path === keys[0]) sub.cb(read(sub.path) || {});
    });
  };

  return {
    mode: "demo",
    on(path, cb) {
      subs.push({ path: path, cb: cb });
      cb(read(path) || {});
    },
    set(path, value) {
      write(path, () => value);
    },
    update(path, patch) {
      write(path, (cur) => Object.assign({}, cur && typeof cur === "object" ? cur : {}, patch));
    },
    push(path, value) {
      const key = "k" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      write(path + "/" + key, () => value);
      return key;
    },
    remove(path) {
      write(path, () => undefined);
    },
    offAll() {
      subs.length = 0;
    },
    seed(data) {
      db = JSON.parse(JSON.stringify(data));
      persist();
      broadcast();
    },
  };
}

/* ============================================================
   6. 저장소 — Firebase Realtime Database
   ============================================================ */

function resolveConfig() {
  let local = null;
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (raw) local = JSON.parse(raw);
  } catch (err) {
    local = null;
  }
  const merged = Object.assign({}, FILE_CONFIG);
  if (local && typeof local === "object") {
    Object.keys(local).forEach((key) => {
      if (local[key]) merged[key] = local[key];
    });
  }
  return merged;
}

async function ensureFirebase(cfg) {
  if (firebaseBundle) return firebaseBundle;
  const appMod = await import(FIREBASE_SDK + "firebase-app.js");
  const authMod = await import(FIREBASE_SDK + "firebase-auth.js");
  const dbMod = await import(FIREBASE_SDK + "firebase-database.js");
  const app = appMod.initializeApp(cfg);
  firebaseBundle = {
    app: app,
    auth: authMod.getAuth(app),
    db: dbMod.getDatabase(app),
    authMod: authMod,
    dbMod: dbMod,
  };
  return firebaseBundle;
}

async function createFirebaseStore(cfg) {
  const b = await ensureFirebase(cfg);
  const dbMod = b.dbMod;

  const node = (path) => dbMod.ref(b.db, path ? OFFICE_ROOT + "/" + path : OFFICE_ROOT);

  return {
    mode: "firebase",
    on(path, cb) {
      dbMod.onValue(node(path), (snap) => cb(snap.val() || {}));
    },
    offAll() {
      SUB_PATHS.forEach((path) => dbMod.off(node(path)));
    },
    async set(path, value) {
      await dbMod.set(node(path), value);
    },
    async update(path, patch) {
      await dbMod.update(node(path), patch);
    },
    async push(path, value) {
      const created = dbMod.push(node(path), value);
      return created.key;
    },
    async remove(path) {
      await dbMod.remove(node(path));
    },
    async seed(data) {
      await dbMod.update(node(""), data);
    },
  };
}

/* ============================================================
   7. 잠금 화면 · 로그인
   ============================================================ */

function showLockScreen(show) {
  const lock = $("#lockScreen");
  const main = $("#appMain");
  if (lock) lock.hidden = !show;
  if (main) main.hidden = !!show;
}

function setLockBusy(busy) {
  const btn = $("#googleSignInBtn");
  const label = $("#googleSignInLabel");
  if (btn) {
    btn.disabled = !!busy;
    btn.classList.toggle("busy", !!busy);
  }
  if (label) label.textContent = busy ? "로그인 중…" : SIGNIN_LABEL;
}

function setLockNote(text, tone) {
  const note = $("#lockNote");
  if (note) {
    note.hidden = !text;
    note.textContent = text || "";
    note.className = "lock-note" + (tone ? " " + tone : "");
  }
  const out = $("#lockSignOut");
  if (out) out.hidden = !text;
}

async function signInWithGoogle() {
  const b = firebaseBundle;
  if (!b) {
    toast("Firebase 설정을 찾지 못했어요");
    return;
  }
  setLockNote("");
  setLockBusy(true);

  const provider = new b.authMod.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  try {
    await b.authMod.signInWithPopup(b.auth, provider);
  } catch (err) {
    const code = (err && err.code) || "";
    const popupBlocked =
      code === "auth/popup-blocked" ||
      code === "auth/operation-not-supported-in-this-environment" ||
      code === "auth/web-storage-unsupported" ||
      code === "auth/cancelled-popup-request";

    if (popupBlocked) {
      try {
        await b.authMod.signInWithRedirect(b.auth, provider);
        return;
      } catch (redirectErr) {
        setLockBusy(false);
        setLockNote(
          AUTH_ERROR_TEXT[(redirectErr && redirectErr.code) || ""] ||
            "로그인하지 못했어요: " + ((redirectErr && redirectErr.message) || redirectErr),
          "error"
        );
        return;
      }
    }

    setLockBusy(false);
    setLockNote(
      AUTH_ERROR_TEXT[code] || "로그인하지 못했어요: " + ((err && err.message) || err),
      "error"
    );
  }
}

async function signOutNow() {
  const b = firebaseBundle;
  if (!b) return;
  try {
    await b.authMod.signOut(b.auth);
    toast("로그아웃했어요");
  } catch (err) {
    toast("로그아웃하지 못했어요: " + ((err && err.message) || err));
  }
}

function updateAccountUI(user) {
  const btn = $("#logoutBtn");
  if (btn) btn.hidden = !user;
  const chip = $("#connChip");
  if (chip) chip.title = user && user.email ? user.email : "";
}

async function handleAuthState(cfg, user) {
  const b = firebaseBundle;
  if (!b) return;

  /* 로그아웃 · 미로그인 */
  if (!user) {
    sessionEmail = "";
    subscribed = false;
    if (store && store.offAll) store.offAll();
    store = null;
    updateAccountUI(null);
    showLockScreen(true);
    setLockBusy(false);
    const notice = pendingAuthNotice;
    pendingAuthNotice = "";
    setLockNote(notice, notice ? "error" : "");
    return;
  }

  const email = String(user.email || "").toLowerCase();

  /* 허용되지 않은 계정 */
  if (ALLOWED_EMAILS.indexOf(email) === -1) {
    pendingAuthNotice =
      "허용되지 않은 계정입니다 (" + (email || "이메일 없음") + "). 대표님 계정으로 로그인해 주세요.";
    setLockBusy(false);
    await b.authMod.signOut(b.auth);
    return;
  }

  /* 허용된 계정 — 오피스 열기 */
  sessionEmail = email;
  try {
    store = await createFirebaseStore(cfg);
    state.mode = "firebase";
  } catch (err) {
    console.error("[muse-office] Firebase 연결 실패", err);
    showLockScreen(true);
    setLockBusy(false);
    setLockNote("오피스에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.", "error");
    return;
  }

  showLockScreen(false);
  updateAccountUI(user);
  paintMode();
  setLockBusy(false);

  if (!subscribed) {
    subscribed = true;
    subscribe();
  }
}

/* ============================================================
   8. 부팅
   ============================================================ */

function startDemo(cfg) {
  store = createDemoStore();
  state.mode = "demo";
  showLockScreen(false);
  updateAccountUI(null);
  paintMode();

  if (cfg && cfg.databaseURL) {
    toast("Firebase에 연결하지 못해 데모 모드로 시작했어요");
  }

  if (!subscribed) {
    subscribed = true;
    subscribe();
  }
}

async function boot() {
  const cfg = resolveConfig();
  wireStaticUI();

  if (!cfg || !cfg.databaseURL) {
    startDemo(cfg);
    return;
  }

  /* 로그인 전에는 잠금 화면만 — RTDB 구독은 인증 뒤에 시작합니다. */
  showLockScreen(true);
  setLockBusy(true);
  setLockNote("");

  try {
    const b = await ensureFirebase(cfg);
    b.authMod.getRedirectResult(b.auth).catch(() => null);
    b.authMod.onAuthStateChanged(b.auth, (user) => {
      handleAuthState(cfg, user).catch((err) => {
        console.error("[muse-office] 인증 처리 실패", err);
        setLockBusy(false);
        setLockNote(
          "로그인 처리 중 문제가 생겼어요: " + ((err && err.message) || err),
          "error"
        );
      });
    });
  } catch (err) {
    console.warn("[muse-office] Firebase 초기화 실패 → 데모 모드", err);
    startDemo(cfg);
  }
}

function subscribe() {
  let membersReady = false;

  store.on("members", async (val) => {
    state.members = normalizeMembers(val);
    if (!state.taskDraft) {
      const current = state.members[state.selectedMember];
      if (current) state.taskDraft = current.task || "";
    }

    if (!membersReady) {
      membersReady = true;
      if (Object.keys(state.members).length === 0) {
        await seedOffice();
        return;
      }
    }
    renderAll();
  });

  store.on("messages", (val) => {
    state.messages = val || {};
    renderAll();
  });
  store.on("todos", (val) => {
    state.todos = val || {};
    renderAll();
  });
  store.on("logs", (val) => {
    state.logs = val || {};
    renderAll();
  });
}

async function seedOffice() {
  try {
    await store.seed(buildSeed());
    toast("오피스를 열었어요 — 기본 멤버와 환영 메모를 준비했습니다");
  } catch (err) {
    console.error("[muse-office] 시드 실패", err);
    toast("초기 데이터를 저장하지 못했어요. Firebase 보안 규칙을 확인해 주세요");
  }
  renderAll();
}

/* ============================================================
   8. 렌더
   ============================================================ */

function paintMode() {
  const live = state.mode === "firebase";

  const banner = $("#demoBanner");
  if (banner) banner.hidden = live;

  const chip = $("#connChip");
  if (chip) {
    chip.hidden = false;
    chip.textContent = live
      ? "● " + (sessionEmail ? sessionEmail + " · " : "") + "Firebase 실시간 연결"
      : "데모 모드 · 이 브라우저에만 저장";
    chip.className = "conn-chip " + (live ? "live" : "demo");
  }

  const liveTag = $("#chatLive");
  if (liveTag) {
    liveTag.textContent = live ? "실시간" : "데모";
    liveTag.className = "chat-live" + (live ? "" : " demo");
  }

  const foot = $("#footMode");
  if (foot) foot.textContent = live ? "Firebase 실시간 연결" : "데모 모드 (Firebase 미연결)";
}

function renderAll() {
  renderTabs();
  renderHeader();
  renderSummary();
  renderFloor();
  renderControl();
  renderChat();
  renderBoard();
  renderOffice();
  renderLog();

  const feed = $("#chatFeed");
  if (feed) feed.dataset.ready = "1";
}

function renderTabs() {
  const tabs = document.querySelectorAll(".tab");
  tabs.forEach((tab) => tab.classList.toggle("active", tab.dataset.tab === state.tab));
  document.querySelectorAll("[data-panel]").forEach((panel) => {
    panel.hidden = panel.dataset.panel !== state.tab;
  });
}

function renderHeader() {
  const members = sortedMembers();
  const working = members.filter((m) => m.status !== "away").length;
  const badge = $("#badgeWorking");
  if (badge) badge.textContent = String(working);
  const ai = $("#badgeAiCount");
  if (ai) ai.textContent = String(aiMembers().length);
}

function renderSummary() {
  const members = sortedMembers();
  const ai = aiMembers();
  const workingAi = ai.filter((m) => m.status === "working").length;
  const start = dayStart();
  const todos = todoList();
  const todayTodos = todos.filter((t) => (Number(t.createdAt) || 0) >= start);
  const myTurn = todos.filter((t) => t.assignee === "junyeong" && t.status !== "done");
  const todayNotes = messageList().filter((m) => (Number(m.ts) || 0) >= start);

  const aiCount = $("#aiCount");
  if (aiCount) aiCount.textContent = String(ai.length);

  const stats = $("#stats");
  if (stats) {
    stats.innerHTML = [
      '<div class="stat"><div class="stat-value">' + workingAi + "<small>/" + ai.length + '</small></div><div class="stat-label">일하는 중</div></div>',
      '<div class="stat"><div class="stat-value">' + todayTodos.length + '</div><div class="stat-label">오늘 맡긴 일</div></div>',
      '<div class="stat"><div class="stat-value">' + myTurn.length + '</div><div class="stat-label">내 차례</div></div>',
      '<div class="stat"><div class="stat-value">' + todayNotes.length + '</div><div class="stat-label">협업 메모</div></div>',
    ].join("");
  }

  const chips = $("#memberChips");
  if (chips) {
    chips.innerHTML = members
      .map((m) => {
        const st = statusMeta(m.status);
        return (
          '<button type="button" class="chip" data-action="select-member" data-id="' + escapeHtml(m.id) + '">' +
          '<span class="dot" style="background:' + st.color + '"></span>' +
          '<span class="chip-name">' + escapeHtml(memberLabel(m)) + "</span>" +
          '<span class="chip-status">· ' + escapeHtml(st.label) + "</span>" +
          "</button>"
        );
      })
      .join("");
  }
}

function tokenHtml(member) {
  const st = statusMeta(member.status);
  const bubble = member.status === "away" ? "자리 비움" : member.task || st.label;
  return (
    '<button type="button" class="token' + (member.id === state.selectedMember ? " selected" : "") + '"' +
    ' data-action="select-member" data-id="' + escapeHtml(member.id) + '" data-status="' + escapeHtml(member.status) + '"' +
    ' aria-label="' + escapeHtml(member.name + " · " + st.label) + '">' +
    '<span class="bubble" title="' + escapeHtml(bubble) + '">' + escapeHtml(bubble) + "</span>" +
    '<span class="avatar" style="background:' + escapeHtml(member.color) + '">' + escapeHtml(member.initial) + "</span>" +
    '<span class="token-name' + (isOwner(member) ? " token-me" : "") + '">' + escapeHtml(member.name) + "</span>" +
    "</button>"
  );
}

function renderFloor() {
  const floor = $("#floor");
  if (!floor) return;
  const members = sortedMembers();

  floor.innerHTML = ZONES.map((zone) => {
    const inside = members.filter((m) => (m.zone || "ai") === zone.id);
    const body = inside.length
      ? inside.map(tokenHtml).join("")
      : '<span class="zone-empty">' + escapeHtml(zone.emptyText) + "</span>";
    return (
      '<div class="zone z-' + zone.id + '">' +
      '<div class="zone-head">' +
      '<span class="zone-name"><span class="zi">' + zone.icon + "</span>" + escapeHtml(zone.name) + "</span>" +
      '<span class="zone-count">' + inside.length + "명</span>" +
      "</div>" +
      '<div class="zone-members">' + body + "</div>" +
      "</div>"
    );
  }).join("");

  const legend = $("#statusLegend");
  if (legend) {
    legend.innerHTML = STATUSES.map(
      (s) => '<span><span class="dot" style="background:' + s.color + '"></span>' + escapeHtml(s.label) + "</span>"
    ).join("");
  }
}

function renderControl() {
  const box = $("#memberControl");
  if (!box) return;

  const members = sortedMembers();
  if (!members.length) {
    box.innerHTML = "";
    return;
  }
  let current = state.members[state.selectedMember];
  const fallback = members.find((m) => m.id === "muse") || members[0];
  if (!current) current = fallback;

  const hadFocus = document.activeElement && document.activeElement.id === "taskInput";

  const picker = members
    .map(
      (m) =>
        '<button type="button" class="pick' + (m.id === current.id ? " active" : "") + '" data-action="select-member" data-id="' + escapeHtml(m.id) + '">' +
        '<span class="avatar" style="background:' + escapeHtml(m.color) + '">' + escapeHtml(m.initial) + "</span>" +
        escapeHtml(isOwner(m) ? m.name + "(나)" : m.name) +
        "</button>"
    )
    .join("");

  const statusOpts = STATUSES.map(
    (s) =>
      '<button type="button" class="opt' + (s.id === current.status ? " active" : "") + '" data-action="set-status" data-id="' + escapeHtml(current.id) + '" data-status="' + s.id + '">' +
      '<span class="dot" style="background:' + s.color + '"></span>' + escapeHtml(s.label) +
      "</button>"
  ).join("");

  const zoneOpts = ZONES.map(
    (z) =>
      '<button type="button" class="opt' + (z.id === (current.zone || "ai") ? " active" : "") + '" data-action="set-zone" data-id="' + escapeHtml(current.id) + '" data-zone="' + z.id + '">' +
      z.icon + " " + escapeHtml(z.name) +
      "</button>"
  ).join("");

  box.innerHTML =
    '<div class="control-head">' +
    "<h4>" + escapeHtml(memberLabel(current)) + " · " + escapeHtml(current.role || "멤버") + " 상태 바꾸기</h4>" +
    '<span class="hint">바꾸면 평면도 · 채팅 · 활동 로그에 즉시 반영됩니다</span>' +
    "</div>" +
    '<div class="control-picker">' + picker + "</div>" +
    '<div class="control-grid">' +
    '<div class="control-block"><span class="label">상태</span><div class="opt-row">' + statusOpts + "</div></div>" +
    '<div class="control-block"><span class="label">자리</span><div class="opt-row">' + zoneOpts + "</div></div>" +
    "</div>" +
    '<div class="control-task">' +
    '<input id="taskInput" type="text" maxlength="60" placeholder="지금 하는 일을 한 줄로 (말풍선에 표시)" value="' + escapeHtml(state.taskDraft) + '" />' +
    '<button type="button" class="btn primary" data-action="save-task">저장</button>' +
    "</div>";

  if (hadFocus) {
    const input = $("#taskInput");
    if (input) {
      input.focus();
      const val = input.value;
      input.value = "";
      input.value = val;
    }
  }
}

function renderChat() {
  const feed = $("#chatFeed");
  if (!feed) return;

  const nearBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 90;
  const list = messageList();

  if (!list.length) {
    feed.innerHTML =
      '<div class="chat-empty">아직 메모가 없어요.<br />아래에서 발신자를 고르고 첫 메모를 남겨 보세요.</div>';
  } else {
    let html = "";
    let lastDay = "";
    list.forEach((msg) => {
      const ts = Number(msg.ts) || 0;
      const day = new Date(ts || Date.now()).toDateString();
      if (day !== lastDay) {
        lastDay = day;
        html += '<div class="date-sep">' + escapeHtml(fmtDay(ts)) + "</div>";
      }
      const writer = state.members[msg.senderId] || {
        name: msg.senderName || "알 수 없음",
        role: "",
        initial: String(msg.senderName || "?").slice(0, 1),
        color: "#9c94af",
      };
      html +=
        '<div class="msg' + (msg.senderId === "junyeong" ? " mine" : "") + '">' +
        '<div class="avatar" style="background:' + escapeHtml(writer.color || "#9c94af") + '">' + escapeHtml(writer.initial || "?") + "</div>" +
        '<div class="msg-body">' +
        '<div class="msg-top"><span class="msg-name">' + escapeHtml(writer.name) + "</span>" +
        '<span class="msg-role">' + escapeHtml(writer.role || "") + "</span></div>" +
        '<div class="bubble-msg">' + escapeHtml(msg.text || "") + "</div>" +
        '<div class="msg-time">' + escapeHtml(fmtTime(ts)) + "</div>" +
        "</div></div>";
    });
    feed.innerHTML = html;
  }

  if (nearBottom) feed.scrollTop = feed.scrollHeight;

  renderSenderChips();
}

function renderSenderChips() {
  const box = $("#senderChips");
  if (box) {
    box.innerHTML = sortedMembers()
      .map(
        (m) =>
          '<button type="button" class="s-btn' + (m.id === state.sender ? " active" : "") + '" data-action="sender" data-id="' + escapeHtml(m.id) + '">' +
          escapeHtml(isOwner(m) ? "대표(나)" : m.name) +
          "</button>"
      )
      .join("");
  }

  const quick = $("#quickPhrases");
  if (quick) {
    quick.innerHTML = QUICK_PHRASES.map(
      (text) => '<button type="button" class="q-btn" data-action="quick" data-text="' + escapeHtml(text) + '">' + escapeHtml(text) + "</button>"
    ).join("");
  }
}

function renderBoard() {
  const board = $("#board");
  if (!board) return;

  const todos = todoList();

  board.innerHTML = COLUMNS.map((col) => {
    let items = todos.filter((t) => (t.status || "todo") === col.id);
    if (col.id === "done") {
      items = items.sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
    } else {
      items = items.sort((a, b) => (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0));
    }

    const cards = items.length
      ? items.map((t) => todoCard(t, col.id)).join("")
      : '<div class="col-empty">' + (col.id === "todo" ? "할 일을 추가해 보세요" : "여기로 옮길 수 있어요") + "</div>";

    return (
      '<div class="col" data-status="' + col.id + '">' +
      '<div class="col-head"><span class="col-title"><span class="cdot"></span>' + escapeHtml(col.label) + "</span>" +
      '<span class="col-count">' + items.length + "</span></div>" +
      cards +
      "</div>"
    );
  }).join("");

  fillSelects();
}

function todoCard(todo, status) {
  const owner = state.members[todo.assignee] || { name: todo.assignee || "미정", initial: "?", color: "#9c94af" };
  const index = COLUMNS.findIndex((c) => c.id === status);
  const prev = index > 0 ? COLUMNS[index - 1] : null;
  const next = index < COLUMNS.length - 1 ? COLUMNS[index + 1] : null;

  return (
    '<div class="todo' + (status === "done" ? " done" : "") + '">' +
    '<div class="todo-top">' +
    '<span class="tag"><span class="avatar" style="background:' + escapeHtml(owner.color) + '">' + escapeHtml(owner.initial) + "</span>" + escapeHtml(owner.name) + "</span>" +
    '<span class="todo-time">' + escapeHtml(fmtStamp(todo.updatedAt || todo.createdAt)) + "</span>" +
    "</div>" +
    '<div class="todo-title">' + escapeHtml(todo.title || "") + "</div>" +
    '<div class="todo-actions">' +
    (prev
      ? '<button type="button" class="tbtn" data-action="todo-move" data-id="' + escapeHtml(todo.id) + '" data-status="' + prev.id + '">← ' + escapeHtml(prev.label) + "</button>"
      : "") +
    (next && status !== "done"
      ? '<button type="button" class="tbtn" data-action="todo-move" data-id="' + escapeHtml(todo.id) + '" data-status="' + next.id + '">' + escapeHtml(next.label) + " →</button>"
      : "") +
    (status === "done"
      ? '<button type="button" class="tbtn" data-action="todo-move" data-id="' + escapeHtml(todo.id) + '" data-status="todo">되돌리기</button>'
      : "") +
    '<button type="button" class="tbtn danger" data-action="todo-del" data-id="' + escapeHtml(todo.id) + '">삭제</button>' +
    "</div></div>"
  );
}

function renderOffice() {
  const myTurnList = $("#myTurnList");
  if (!myTurnList) return;

  const myTurn = todoList().filter((t) => t.assignee === "junyeong" && t.status !== "done");
  const count = $("#myTurnCount");
  if (count) count.textContent = String(myTurn.length);

  myTurnList.innerHTML = myTurn.length
    ? myTurn
        .map(
          (t) =>
            '<div class="mini-item"><div class="mi-body"><div class="mi-title">' + escapeHtml(t.title) + "</div>" +
            '<div class="mi-meta">' + escapeHtml(columnMeta(t.status).label) + " · " + escapeHtml(fmtStamp(t.updatedAt || t.createdAt)) + "</div></div></div>"
        )
        .join("")
    : '<div class="mini-empty">확인할 일이 없어요. 보드에서 대표에게 일을 맡겨 보세요.</div>';

  const officeMembers = $("#officeMembers");
  if (officeMembers) {
    officeMembers.innerHTML = sortedMembers()
      .map((m) => {
        const st = statusMeta(m.status);
        return (
          '<div class="mini-item"><span class="avatar" style="background:' + escapeHtml(m.color) + '">' + escapeHtml(m.initial) + "</span>" +
          '<div class="mi-body"><div class="mi-title">' + escapeHtml(m.name) + " · " + escapeHtml(st.label) + "</div>" +
          '<div class="mi-meta">' + escapeHtml(memberLabel(m)) + " · " + escapeHtml(m.task || "하는 일 없음") + "</div></div></div>"
        );
      })
      .join("");
  }

  const officeNotes = $("#officeNotes");
  if (officeNotes) {
    const notes = messageList().reverse().slice(0, 4);
    officeNotes.innerHTML = notes.length
      ? notes
          .map((m) => {
            const writer = state.members[m.senderId] || { name: m.senderName || "?", initial: "?", color: "#9c94af" };
            return (
              '<div class="mini-item"><span class="avatar" style="background:' + escapeHtml(writer.color) + '">' + escapeHtml(writer.initial) + "</span>" +
              '<div class="mi-body"><div class="mi-title">' + escapeHtml(m.text || "") + "</div>" +
              '<div class="mi-meta">' + escapeHtml(writer.name) + " · " + escapeHtml(fmtStamp(m.ts)) + "</div></div></div>"
            );
          })
          .join("")
      : '<div class="mini-empty">아직 메모가 없어요.</div>';
  }

  const officeLogs = $("#officeLogs");
  if (officeLogs) {
    const logs = logList().slice(0, 4);
    officeLogs.innerHTML = logs.length
      ? logs
          .map(
            (l) =>
              '<div class="mini-item"><div class="mi-body"><div class="mi-title">' + escapeHtml(l.text || "") + "</div>" +
              '<div class="mi-meta">' + escapeHtml(fmtStamp(l.ts)) + "</div></div></div>"
          )
          .join("")
      : '<div class="mini-empty">아직 기록이 없어요.</div>';
  }
}

function renderLog() {
  const list = $("#logList");
  if (!list) return;
  const logs = logList();
  list.innerHTML = logs.length
    ? logs
        .map(
          (l) =>
            '<div class="log-row"><span class="log-ico">' + escapeHtml(LOG_ICON[l.type] || "•") + "</span>" +
            '<span class="log-text">' + escapeHtml(l.text || "") + "</span>" +
            '<span class="log-time">' + escapeHtml(fmtStamp(l.ts)) + "</span></div>"
        )
        .join("")
    : '<div class="log-empty">아직 활동 기록이 없어요. 상태나 할 일을 바꾸면 여기에 쌓입니다.</div>';
}

function fillSelects() {
  const assignee = $("#todoAssignee");
  if (assignee) {
    const prev = assignee.value;
    assignee.innerHTML = sortedMembers()
      .map((m) => '<option value="' + escapeHtml(m.id) + '">' + escapeHtml(memberLabel(m)) + "</option>")
      .join("");
    if (prev) assignee.value = prev;
  }

  const zoneSel = $("#inviteZone");
  if (zoneSel && !zoneSel.options.length) {
    zoneSel.innerHTML = ZONES.map((z) => '<option value="' + z.id + '">' + escapeHtml(z.name) + "</option>").join("");
    zoneSel.value = "ai";
  }
  const statusSel = $("#inviteStatus");
  if (statusSel && !statusSel.options.length) {
    statusSel.innerHTML = STATUSES.map((s) => '<option value="' + s.id + '">' + escapeHtml(s.label) + "</option>").join("");
    statusSel.value = "working";
  }
}

/* ============================================================
   9. 동작
   ============================================================ */

async function addLog(type, text) {
  try {
    await store.push("logs", { type: type, text: text, ts: Date.now() });
  } catch (err) {
    console.warn("[muse-office] 로그 저장 실패", err);
  }
}

function setTab(tab) {
  state.tab = tab;
  renderTabs();
}

function selectMember(id) {
  if (!id || !state.members[id]) return;
  state.selectedMember = id;
  state.taskDraft = state.members[id].task || "";
  if (state.tab !== "floor") setTab("floor");
  renderFloor();
  renderControl();
}

async function setMemberField(id, patch) {
  const member = state.members[id];
  if (!member) return;

  const next = Object.assign({}, patch);
  const changes = [];
  if (next.status && next.status !== member.status) changes.push("상태 → " + statusMeta(next.status).label);
  if (next.zone && next.zone !== member.zone) changes.push("자리 → " + zoneMeta(next.zone).name);
  if (next.task !== undefined && next.task !== member.task) changes.push("작업: " + (next.task || "비움"));

  if (!changes.length) return;

  try {
    await store.update("members/" + id, Object.assign({}, next, { updatedAt: Date.now() }));
    await addLog("status", member.name + " " + changes.join(" · "));
  } catch (err) {
    console.warn(err);
    toast("변경하지 못했어요: " + err.message);
  }
}

async function saveTask() {
  const input = $("#taskInput");
  if (!input) return;
  const task = input.value.trim();
  if (!task) {
    toast("지금 하는 일을 적어 주세요");
    return;
  }
  await setMemberField(state.selectedMember, { task: task });
  toast("말풍선을 바꿨어요");
}

async function sendChat() {
  const input = $("#chatInput");
  if (!input) return;
  const text = input.value.trim();
  if (!text) return;

  const writer = state.members[state.sender] || state.members.junyeong || { id: "guest", name: "게스트" };
  input.value = "";

  try {
    await store.push("messages", {
      senderId: writer.id,
      senderName: writer.name,
      text: text,
      ts: Date.now(),
    });
  } catch (err) {
    console.warn(err);
    input.value = text;
    toast("메모를 올리지 못했어요: " + err.message);
  }
}

function quickPhrase(text) {
  const input = $("#chatInput");
  if (!input) return;
  input.value = text;
  input.focus();
}

async function addTodo(title, assignee) {
  const now = Date.now();
  try {
    await store.push("todos", {
      title: title,
      assignee: assignee,
      status: "todo",
      createdAt: now,
      updatedAt: now,
    });
    await addLog("todo", '할 일 "' + title + '" 추가 (' + nameOf(assignee) + ")");
  } catch (err) {
    console.warn(err);
    toast("할 일을 추가하지 못했어요: " + err.message);
  }
}

async function moveTodo(id, status) {
  const todo = state.todos[id];
  if (!todo) return;
  try {
    await store.update("todos/" + id, { status: status, updatedAt: Date.now() });
    const act = status === "done" ? "완료" : "→ " + columnMeta(status).label;
    await addLog("todo", '할 일 "' + todo.title + '" ' + act + " (" + nameOf(todo.assignee) + ")");
  } catch (err) {
    console.warn(err);
    toast("옮기지 못했어요: " + err.message);
  }
}

async function deleteTodo(id) {
  const todo = state.todos[id];
  if (!todo) return;
  if (!window.confirm('"' + todo.title + '" 할 일을 삭제할까요?')) return;
  try {
    await store.remove("todos/" + id);
    await addLog("todo", '할 일 "' + todo.title + '" 삭제');
    toast("삭제했어요");
  } catch (err) {
    console.warn(err);
    toast("삭제하지 못했어요: " + err.message);
  }
}

async function clearLogs() {
  if (!window.confirm("활동 로그를 모두 지울까요?")) return;
  try {
    await store.remove("logs");
    toast("로그를 비웠어요");
  } catch (err) {
    toast("비우지 못했어요: " + err.message);
  }
}

async function inviteMember() {
  const nameInput = $("#inviteName");
  const roleInput = $("#inviteRole");
  const name = nameInput ? nameInput.value.trim() : "";
  if (!name) {
    toast("이름을 적어 주세요");
    return;
  }
  const role = roleInput && roleInput.value.trim() ? roleInput.value.trim() : "AI 비서";
  const zone = $("#inviteZone") ? $("#inviteZone").value : "ai";
  const status = $("#inviteStatus") ? $("#inviteStatus").value : "working";
  const id = "ai_" + Date.now().toString(36);
  const color = FALLBACK_COLORS[Object.keys(state.members).length % FALLBACK_COLORS.length];

  const member = {
    id: id,
    name: name,
    alias: "",
    role: role,
    initial: name.slice(0, 1),
    color: color,
    kind: "ai",
    zone: zone,
    status: status,
    task: "새로 합류했어요",
    updatedAt: Date.now(),
  };

  try {
    await store.update("members/" + id, member);
    await addLog("member", name + " 님이 사무실에 합류했어요 (" + zoneMeta(zone).name + ")");
    if (nameInput) nameInput.value = "";
    if (roleInput) roleInput.value = "";
    closeModal("invite");
    state.selectedMember = id;
    state.taskDraft = "";
    if (state.tab !== "floor") setTab("floor");
    renderFloor();
    renderControl();
    toast(name + " 님을 초대했어요");
  } catch (err) {
    console.warn(err);
    toast("초대하지 못했어요: " + err.message);
  }
}

/* ============================================================
   10. 모달 · 토스트
   ============================================================ */

let toastTimer = null;

function toast(message) {
  const el = $("#toast");
  if (!el) return;
  el.textContent = message;
  el.hidden = false;
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    el.hidden = true;
  }, 2600);
}

function openModal(name) {
  const overlay = document.querySelector('[data-modal-root="' + name + '"]');
  if (!overlay) return;

  if (name === "connect") prefillConnect();
  if (name === "guide") fillGuide();

  overlay.hidden = false;
  document.body.classList.add("modal-open");

  const focusable = overlay.querySelector("input, button");
  if (focusable) focusable.focus();
}

function closeModal(name) {
  const overlay = name
    ? document.querySelector('[data-modal-root="' + name + '"]')
    : document.querySelector(".modal-overlay:not([hidden])");
  if (!overlay) return;
  overlay.hidden = true;
  if (!document.querySelector(".modal-overlay:not([hidden])")) {
    document.body.classList.remove("modal-open");
  }
}

function inputValue(sel) {
  const el = $(sel);
  return el ? el.value.trim() : "";
}

function prefillConnect() {
  const cfg = resolveConfig() || {};
  const set = (sel, value) => {
    const el = $(sel);
    if (el) el.value = value || "";
  };
  set("#cfgDatabaseURL", cfg.databaseURL);
  set("#cfgApiKey", cfg.apiKey);
  set("#cfgAuthDomain", cfg.authDomain);
  set("#cfgProjectId", cfg.projectId);
  set("#cfgAppId", cfg.appId);
  set("#cfgStorageBucket", cfg.storageBucket);
  set("#cfgSenderId", cfg.messagingSenderId);
  const box = $("#cfgTestResult");
  if (box) box.hidden = true;
}

function showResult(box, kind, message) {
  if (!box) return;
  box.hidden = false;
  box.className = "test-result" + (kind ? " " + kind : "");
  box.textContent = message;
}

async function testFirebase() {
  const box = $("#cfgTestResult");
  const raw = inputValue("#cfgDatabaseURL").replace(/\/+$/, "");
  if (!raw) {
    showResult(box, "err", "databaseURL을 먼저 입력해 주세요.");
    return;
  }
  showResult(box, "", "확인 중…");
  try {
    const res = await fetch(raw + "/" + OFFICE_ROOT + ".json?shallow=true");
    if (res.status === 401 || res.status === 403) {
      showResult(box, "err", "HTTP " + res.status + " — 보안 규칙에서 office 경로 읽기/쓰기를 허용해 주세요.");
      return;
    }
    if (!res.ok) {
      showResult(box, "err", "HTTP " + res.status + " — URL과 프로젝트를 확인해 주세요.");
      return;
    }
    const data = await res.json();
    showResult(
      box,
      "ok",
      "연결 성공 (HTTP " + res.status + "). " + (data ? "office 데이터가 이미 있습니다." : "office 경로가 비어 있어 첫 접속 때 기본 데이터를 만듭니다.")
    );
  } catch (err) {
    showResult(box, "err", "요청 실패: " + err.message);
  }
}

function saveFirebase() {
  const cfg = {
    databaseURL: inputValue("#cfgDatabaseURL").replace(/\/+$/, ""),
    apiKey: inputValue("#cfgApiKey"),
    authDomain: inputValue("#cfgAuthDomain"),
    projectId: inputValue("#cfgProjectId"),
    appId: inputValue("#cfgAppId"),
    storageBucket: inputValue("#cfgStorageBucket"),
    messagingSenderId: inputValue("#cfgSenderId"),
  };

  if (!cfg.databaseURL || !/^https?:\/\//.test(cfg.databaseURL)) {
    showResult($("#cfgTestResult"), "err", "databaseURL을 https://... 형식으로 입력해 주세요.");
    return;
  }

  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
  } catch (err) {
    showResult($("#cfgTestResult"), "err", "이 브라우저에 저장하지 못했어요: " + err.message);
    return;
  }
  window.location.reload();
}

function clearFirebase() {
  try {
    localStorage.removeItem(CONFIG_KEY);
  } catch (err) {
    /* 무시 */
  }
  window.location.reload();
}

function fillGuide() {
  const cfg = resolveConfig() || {};
  const base = (cfg.databaseURL || "https://YOUR-PROJECT-default-rtdb.firebaseio.com").replace(/\/+$/, "");
  const office = base + "/" + OFFICE_ROOT;
  const apiKey = cfg.apiKey || "<웹 API 키>";

  const baseEl = $("#guideBase");
  if (baseEl) baseEl.textContent = base;

  const authToken = "?auth=$TOKEN";

  const sections = [
    {
      id: "gc0",
      title: "0. 먼저 로그인 토큰 받기 (필수)",
      method: "AUTH",
      hint:
        "보안 규칙이 잠겨 있어 모든 요청에 ?auth=$TOKEN 이 필요합니다. AI 연동 계정은 이메일/비밀번호 로그인으로 idToken 을 받아 사용해요. 비밀번호는 공개 코드에 넣지 않고 대표님이 직접 보관합니다.",
      code:
        'curl -s -X POST "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' +
        apiKey +
        '" \\\n' +
        '  -H "Content-Type: application/json" \\\n' +
        '  -d \'{"email":"muse@ohjunyeong.studio","password":"<비밀번호>","returnSecureToken":true}\'\n\n' +
        "# 응답의 idToken 을 환경변수에 담아 두고, 아래 모든 예시에서 ?auth=$TOKEN 으로 씁니다.\n" +
        "#   TOKEN=$(위 응답에서 jq -r .idToken)\n" +
        "# idToken 은 발급 후 1시간이면 만료되니 그때 다시 받으세요.",
    },
    {
      id: "gc1",
      title: "1. 상태 · 자리 바꾸기",
      method: "PATCH",
      hint: "경로: /office/members/{memberId}.json · memberId: muse · opicle · claude · junyeong",
      code:
        'curl -X PATCH "' + office + '/members/muse.json' + authToken + '" \\\n' +
        '  -H "Content-Type: application/json" \\\n' +
        "  -d '{\"status\":\"working\",\"zone\":\"ai\",\"task\":\"랜딩 페이지 시안 검토\",\"updatedAt\":1750160000000}'\n\n" +
        "# status: working(작업 중) · talking(대화 중) · resting(휴식) · away(자리 비움)\n" +
        "# zone: desk · meeting · lounge · ai",
    },
    {
      id: "gc2",
      title: "2. 채팅 남기기",
      method: "POST",
      hint: "경로: /office/messages.json — 키 자동 생성은 POST, 직접 지정은 PUT",
      code:
        'curl -X POST "' + office + '/messages.json' + authToken + '" \\\n' +
        '  -H "Content-Type: application/json" \\\n' +
        "  -d '{\"senderId\":\"muse\",\"senderName\":\"뮤즈\",\"text\":\"시안 1차 정리해서 올렸어요!\",\"ts\":1750160000000}'",
    },
    {
      id: "gc3",
      title: "3. 할 일 추가 · 옮기기",
      method: "POST",
      hint: "경로: /office/todos.json · status: todo · doing · done",
      code:
        '# 추가\ncurl -X POST "' + office + '/todos.json' + authToken + '" \\\n' +
        '  -H "Content-Type: application/json" \\\n' +
        "  -d '{\"title\":\"주간 콘텐츠 캘린더 초안\",\"assignee\":\"muse\",\"status\":\"todo\",\"createdAt\":1750160000000,\"updatedAt\":1750160000000}'\n\n" +
        "# 진행 중으로 옮기기 (키는 GET /office/todos.json 으로 확인)\n" +
        'curl -X PATCH "' + office + '/todos/-Nabc123.json' + authToken + '" \\\n' +
        '  -H "Content-Type: application/json" \\\n' +
        "  -d '{\"status\":\"doing\",\"updatedAt\":1750160000000}'",
    },
    {
      id: "gc4",
      title: "4. 활동 로그 · 전체 읽기",
      method: "GET",
      hint: "쓰기도 읽기도 모두 로그인 토큰이 있어야 합니다(보안 규칙으로 잠금)",
      code:
        '# 활동 로그 남기기\ncurl -X POST "' + office + '/logs.json' + authToken + '" \\\n' +
        '  -H "Content-Type: application/json" \\\n' +
        "  -d '{\"type\":\"note\",\"text\":\"뮤즈: 시안 검토 요청\",\"ts\":1750160000000}'\n\n" +
        "# 전체 상태 읽기\n" +
        'curl "' + office + '.json' + authToken + '"\n\n' +
        "# 멤버만 읽기\n" +
        'curl "' + office + '/members.json' + authToken + '"',
    },
    {
      id: "gc5",
      title: "5. 보안 규칙 (지금 적용된 규칙)",
      method: "RULES",
      hint:
        "테스트 모드는 끝났습니다. 이제 대표님 계정과 AI 연동 계정만 읽고 쓸 수 있어요.",
      code:
        "{\n" +
        '  "rules": {\n' +
        '    ".read": "auth != null && (auth.token.email == \'dhwns032@gmail.com\' || auth.token.email == \'muse@ohjunyeong.studio\')",\n' +
        '    ".write": "auth != null && (auth.token.email == \'dhwns032@gmail.com\' || auth.token.email == \'muse@ohjunyeong.studio\')"\n' +
        "  }\n" +
        "}",
    },
    {
      id: "gc6",
      title: "6. JSON 구조",
      method: "JSON",
      hint: "앱이 구독하는 네 경로입니다. 값만 맞으면 어떤 언어·도구에서든 쓸 수 있어요.",
      code:
        "{\n" +
        '  "office": {\n' +
        '    "members": {\n' +
        '      "muse": { "name": "뮤즈", "alias": "Muse", "role": "AI 비서 · 기획/제작",\n' +
        '                "initial": "뮤", "color": "#d47ac9", "kind": "ai",\n' +
        '                "zone": "ai", "status": "working", "task": "랜딩 시안 검토",\n' +
        '                "updatedAt": 1750160000000 }\n' +
        "    },\n" +
        '    "messages": {\n' +
        '      "-Nabc123": { "senderId": "muse", "senderName": "뮤즈", "text": "안녕하세요!", "ts": 1750160000000 }\n' +
        "    },\n" +
        '    "todos": {\n' +
        '      "-Nabc124": { "title": "주간 캘린더 초안", "assignee": "muse", "status": "todo",\n' +
        '                    "createdAt": 1750160000000, "updatedAt": 1750160000000 }\n' +
        "    },\n" +
        '    "logs": {\n' +
        '      "-Nabc125": { "type": "status", "text": "뮤즈 상태 → 작업 중", "ts": 1750160000000 }\n' +
        "    }\n" +
        "  }\n" +
        "}",
    },
  ];

  const host = $("#guideSections");
  if (host) {
    host.innerHTML = sections
      .map(
        (s) =>
          '<h4 class="guide-h">' + escapeHtml(s.title) + ' <span class="method ' + s.method.toLowerCase() + '">' + escapeHtml(s.method) + "</span></h4>" +
          '<p class="guide-p">' + s.hint + "</p>" +
          '<div class="code-block">' +
          '<div class="code-head"><span>복사해서 바로 쓰세요</span>' +
          '<button type="button" class="copy-btn" data-action="copy" data-copy-target="' + s.id + '">복사</button></div>' +
          '<pre class="code" id="' + s.id + '"><code>' + escapeHtml(s.code) + "</code></pre>" +
          "</div>"
      )
      .join("");
  }
}

function copyBlock(targetId) {
  const el = document.getElementById(targetId);
  if (!el) return;
  const text = el.textContent || "";
  const done = () => toast("복사했어요");
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
  } else {
    fallbackCopy(text, done);
  }
}

function fallbackCopy(text, done) {
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "readonly");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  try {
    document.execCommand("copy");
    done();
  } catch (err) {
    toast("복사하지 못했어요. 직접 선택해 주세요");
  }
  document.body.removeChild(area);
}

/* ============================================================
   11. 이벤트 배선
   ============================================================ */

function wireStaticUI() {
  document.addEventListener("click", (event) => {
    const overlay = event.target.closest(".modal-overlay");
    if (overlay && event.target === overlay) {
      closeModal(overlay.dataset.modalRoot);
      return;
    }

    const target = event.target.closest("[data-action]");
    if (!target) return;
    const action = target.dataset.action;

    switch (action) {
      case "tab":
        setTab(target.dataset.tab);
        break;
      case "google-signin":
        signInWithGoogle();
        break;
      case "signout":
        signOutNow();
        break;
      case "select-member":
        selectMember(target.dataset.id);
        break;
      case "set-status":
        setMemberField(target.dataset.id, { status: target.dataset.status });
        break;
      case "set-zone":
        setMemberField(target.dataset.id, { zone: target.dataset.zone });
        break;
      case "save-task":
        saveTask();
        break;
      case "send-chat":
        sendChat();
        break;
      case "quick":
        quickPhrase(target.dataset.text || "");
        break;
      case "sender":
        state.sender = target.dataset.id;
        renderSenderChips();
        break;
      case "todo-move":
        moveTodo(target.dataset.id, target.dataset.status);
        break;
      case "todo-del":
        deleteTodo(target.dataset.id);
        break;
      case "clear-logs":
        clearLogs();
        break;
      case "open-modal":
        openModal(target.dataset.modal);
        break;
      case "close-modal":
        closeModal();
        break;
      case "test-firebase":
        testFirebase();
        break;
      case "save-firebase":
        saveFirebase();
        break;
      case "clear-firebase":
        clearFirebase();
        break;
      case "invite-submit":
        inviteMember();
        break;
      case "copy":
        copyBlock(target.dataset.copyTarget);
        break;
      default:
        break;
    }
  });

  const chatInput = $("#chatInput");
  if (chatInput) {
    chatInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendChat();
      }
    });
  }

  const taskHost = document;
  taskHost.addEventListener("input", (event) => {
    if (event.target && event.target.id === "taskInput") {
      state.taskDraft = event.target.value;
    }
  });
  taskHost.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target && event.target.id === "taskInput") {
      event.preventDefault();
      saveTask();
    }
  });

  const form = $("#addTodoForm");
  if (form) {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const input = $("#todoInput");
      const select = $("#todoAssignee");
      const title = input ? input.value.trim() : "";
      if (!title) {
        if (input) input.focus();
        return;
      }
      const assignee = select && select.value ? select.value : "junyeong";
      if (input) input.value = "";
      addTodo(title, assignee);
    });
  }

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeModal();
  });
}

/* ============================================================
   12. 시작
   ============================================================ */

boot().catch((err) => {
  console.error("[muse-office] 시작 실패", err);
  const banner = $("#demoBanner");
  if (banner) banner.hidden = false;
});
