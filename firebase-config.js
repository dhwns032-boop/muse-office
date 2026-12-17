/**
 * ============================================================
 *  Firebase 설정 파일
 * ============================================================
 *  값이 채워져 있으면 Firebase Realtime Database 에 실시간으로
 *  연결되고, 비어 있으면 앱이 자동으로 "데모 모드"(이 브라우저의
 *  localStorage)로 동작합니다.
 *
 *  ▶ 이 파일은 공개 리포지토리에 그대로 올라갑니다. databaseURL 과
 *    apiKey 는 원래 웹에 공개되는 값이지만, 서비스 계정 키(JSON)나
 *    비밀번호는 절대 넣지 마세요.
 *  ▶ 사이트의 "Firebase 연결" 창에서 입력한 값은 이 브라우저의
 *    localStorage 에 저장되며 이 파일의 값보다 우선합니다.
 * ============================================================
 */

export const firebaseConfig = {
  apiKey: "AIzaSyC41Tkj9txbNUh24xWdSGBPmD-yqjjUsDY",
  authDomain: "ohjunyeong-office.firebaseapp.com",
  databaseURL: "https://ohjunyeong-office-default-rtdb.firebaseio.com",
  projectId: "ohjunyeong-office",
  storageBucket: "ohjunyeong-office.firebasestorage.app",
  messagingSenderId: "17252902059",
  appId: "1:17252902059:web:c2e5db529cad204c4b83ee",
};

/** Realtime Database 루트 경로 (office/members, office/messages ...) */
export const OFFICE_ROOT = "office";
