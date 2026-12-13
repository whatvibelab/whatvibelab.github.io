/* Firebase 웹 앱 설정 (프로젝트 whatvibelab, 앱 whatvibelab-web) — 게임 랭킹용 (planning/dev.md #92).
 * 이 값들은 원래 웹 페이지에 공개되는 값이라 여기 둬도 된다. 데이터 보호는 Firestore 보안 규칙이 맡는다
 * (원본 planning/firebase/firestore.rules). 값이 null 이면 랭킹만 꺼지고 게임은 그대로 된다. */
window.WVL_FIREBASE_CONFIG = {
  apiKey: "AIzaSyCTis3Cb09kIYiMaxhSCnen4bNyXoS0c8M",
  authDomain: "whatvibelab.firebaseapp.com",
  projectId: "whatvibelab",
  storageBucket: "whatvibelab.firebasestorage.app",
  messagingSenderId: "26241110669",
  appId: "1:26241110669:web:0cce5773ac55fa9c65c8c4",
};
