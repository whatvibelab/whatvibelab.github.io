/* =========================================================
   poses.js — 네컷 포즈 그림 도감 + SVG 그리기 (planning/dev.md #89)
   - POSES: 포즈 한 개 = 인원(n)·분위기(mood)·이름·따라 하는 법·사람별 관절 목표
   - renderPose(pose, opts) → <svg> 문자열. 모델 파일 없이 관절 목표점 + 2관절 IK 로 그린다.
   좌표: 한 컷 300×220, 바닥 y=206. 팔·다리 목표는 "바깥쪽 = +x" 기준이라 좌우가 자동으로 대칭.
   ========================================================= */
(function (root) {
  "use strict";

  const COLORS = [
    { c: "#3d8ef0", t: "#dcecff", d: "#1f5fb8" }, // 하늘
    { c: "#f0609a", t: "#ffe1ec", d: "#b8306a" }, // 분홍
    { c: "#eea010", t: "#fff0cc", d: "#a86a00" }, // 노랑
    { c: "#1fae84", t: "#d6f5ea", d: "#11785a" }, // 민트
  ];
  const BG = ["#e3f1ff", "#ffe6f0", "#fff3d6", "#e0f7ee"];
  const INK = "#1c2440";
  const W = 300, H = 220, GROUND = 206;
  const LEN = { torso: 42, ua: 24, fa: 23, th: 28, sh: 27, head: 19, neck: 21, shX: 13, shY: 5, hipX: 8 };

  // 팔 [손 x(바깥쪽+), 손 y(목 기준, 아래+), 손 모양, 팔꿈치 x, 팔꿈치 y] — 팔꿈치를 안 적으면 IK 로 계산
  // 머리 중심 (0,-21) 반지름 19: 눈 (±7,-23) · 볼 (±13,-15) · 입 (0,-12) · 턱 (0,-2) · 귀 (±19,-21) · 정수리 (0,-40)
  const ARM = {
    down: [16, 46, null, 18, 26], hip: [15, 38, null, 28, 22], cheek: [17, -13, "open", 29, 6], poke: [14, -10, "point", 27, 10],
    veye: [17, -27, "v", 29, 0], vup: [26, -50, "v", 27, -18], vside: [44, 2, "v", 30, 14], vchin: [6, -2, "v", 10, 24],
    up: [6, -62, "open", 12, -28], banzai: [34, -52, "open", 26, -20], wave: [36, -30, "open", 34, 6],
    point: [52, -6, "point", 32, 0], pointup: [14, -60, "point", 16, -26], fistup: [22, -22, "fist", 32, 8], fistsky: [8, -62, "fist", 12, -28],
    flex: [34, -20, "fist", 36, 4], claw: [12, -8, "fist", 20, 20], bloom: [7, -1, "open", 8, 26],
    hearttop: [2, -50, null, 32, -30], fheart: [36, -2, "heart", 26, 16], fheartc: [14, -14, "heart", 26, 10],
    think: [3, -2, "point", 8, 26], covereye: [7, -23, "open", 24, 2], covermouth: [3, -11, "open", 18, 16],
    coverear: [20, -21, "open", 32, -2], salute: [13, -34, "open", 30, -10], cross: [-12, 20, null, 18, 22],
    pocket: [12, 40, "none", 22, 24], headhold: [13, -38, "open", 32, -14], thumb: [32, 12, "thumb", 24, 26],
    jazz: [48, -22, "open", 34, -4], hairflip: [5, -42, "open", 28, -20], glasses: [8, -24, "open", 22, 4],
    prayup: [2, -62, "open", 18, -30],
  };
  // 다리 목표 [발 x(바깥쪽+), 발 y(엉덩이 관절 기준), 무릎 방향]
  const LEG = {
    stand: [2, 55], wide: [16, 51, "out"], cross: [-8, 54], knee: [3, 28, "out"], kick: [36, 34],
    jump: [12, 40, "out"], squat: [20, 30, "out"], lunge: [26, 46, "out"],
  };

  /* ---------------- 포즈 도감 ----------------
     n: 1 혼자 · 2 둘이 · 3 셋 이상 / mood: cute 귀엽게 · funny 웃기게 · chic 시크하게 · sweet 다정하게
     f(사람): x, s(크기), lean(몸 기울기, +는 오른쪽), tilt(고개), face, L/R(팔: 프리셋 이름·배열·{to,at}·{mid,dy}), LL/RL(다리), air(점프 높이)
     deco: [종류, x, y, 크기] — heart·spark·note·sweat·bang·speed·txt */
  const POSES = [
    // ===== 혼자 =====
    { id: "bolcok", n: 1, mood: "cute", name: "볼 콕 브이", how: "한 손 검지로 볼을 콕 누르고, 다른 손 브이는 눈 옆에. 고개는 살짝 기울여요.",
      f: [{ L: "poke", R: "veye", tilt: -10, face: "wink" }], deco: [["spark", 214, 52, 1], ["spark", 86, 70, 0.7]] },
    { id: "kkotbat", n: 1, mood: "cute", name: "꽃받침", how: "두 손을 턱 밑에 꽃잎처럼 펼치고, 눈웃음과 함께 고개를 살짝 기울여요.",
      f: [{ L: "bloom", R: "bloom", tilt: 9, face: "closed" }], deco: [["heart", 96, 66, 1], ["heart", 208, 52, 0.8]] },
    { id: "nyang", n: 1, mood: "cute", name: "고양이 냥냥", how: "두 손을 가볍게 말아 고양이 손을 만들고 얼굴 옆에서 냥냥. 입은 ω 모양으로.",
      f: [{ L: "claw", R: "claw", tilt: -7, face: "cat" }], deco: [["txt", 218, 58, 1, "냥!"]] },
    { id: "bigheart", n: 1, mood: "cute", name: "머리 위 큰 하트", how: "두 팔을 머리 위로 올리고 팔꿈치를 바깥으로 둥글게 굽히면 큰 하트 완성.",
      f: [{ L: "hearttop", R: "hearttop", face: "grin" }], deco: [["heart", 214, 40, 0.8], ["heart", 86, 50, 0.6]] },
    { id: "bokeo", n: 1, mood: "cute", name: "복어 볼 빵빵", how: "볼에 바람을 빵빵하게 넣고, 두 검지로 양 볼을 콕 눌러요.",
      f: [{ L: "poke", R: "poke", face: "puff", tilt: -5 }], deco: [["spark", 212, 50, 0.8]] },
    { id: "heartshot", n: 1, mood: "cute", name: "손하트 발사", how: "한 손으로 손하트를 만들어 카메라 쪽으로 쭉 뻗고 윙크! 다른 손은 허리에.",
      f: [{ x: 140, L: "hip", R: "fheart", face: "wink", tilt: 6 }], deco: [["heart", 222, 84, 0.7], ["heart", 242, 64, 0.85], ["heart", 262, 42, 1]] },

    { id: "munk", n: 1, mood: "funny", name: "뭉크의 절규", how: "두 손으로 볼을 감싸고 입을 세로로 길게 벌려요. 눈도 최대한 크게.",
      f: [{ L: "cheek", R: "cheek", face: "scream", tilt: 4 }], deco: [["bang", 212, 56, 1], ["bang", 228, 66, 0.8]] },
    { id: "hero", n: 1, mood: "funny", name: "출동! 슈퍼 히어로", how: "한 주먹을 하늘로 쭉 뻗고 다른 손은 허리에, 한쪽 다리는 옆으로 들어 출동 자세.",
      f: [{ x: 140, L: "hip", R: "fistsky", RL: "kick", lean: 6, face: "grin" }], deco: [["speed", 70, 120, 1]] },
    { id: "muscle", n: 1, mood: "funny", name: "근육 자랑", how: "두 팔을 접어 알통을 만들고 다리는 어깨너비로. 표정은 세상 당당하게.",
      f: [{ L: "flex", R: "flex", LL: "wide", RL: "wide", face: "grin" }], deco: [["spark", 80, 66, 0.9], ["spark", 222, 60, 0.9]] },
    { id: "jumpbanzai", n: 1, mood: "funny", name: "점프 만세", how: "셔터 소리에 맞춰 두 팔을 만세 하며 점프! 무릎을 접어야 더 높아 보여요.",
      f: [{ L: "banzai", R: "banzai", LL: "jump", RL: "jump", air: 22, face: "grin" }], deco: [["speed", 150, 214, 0.9]] },
    { id: "flamingo", n: 1, mood: "funny", name: "우아한 홍학", how: "두 손을 머리 위에서 모으고 한쪽 다리를 접어 무릎에 붙여요. 표정은 백조처럼 우아하게.",
      f: [{ L: "prayup", R: "prayup", RL: "knee", tilt: 6, face: "closed" }], deco: [["note", 216, 64, 1]] },
    { id: "robot", n: 1, mood: "funny", name: "고장 난 로봇", how: "팔꿈치를 직각으로 꺾어 한 팔은 위로, 한 팔은 아래로. 고개는 삐걱 옆으로 꺾어요.",
      f: [{ L: [38, -20, "open", 38, 5], R: [36, 30, "open", 36, 5], LL: "wide", RL: "wide", lean: -5, tilt: 14, face: "robot" }], deco: [["txt", 222, 56, 0.9, "삐빅"]] },

    { id: "crossarms", n: 1, mood: "chic", name: "팔짱 사장님", how: "팔짱을 끼고 턱을 살짝 들어요. 표정은 무표정, 시선은 카메라 정면.",
      f: [{ L: "cross", R: "cross", face: "flat" }] },
    { id: "pocket", n: 1, mood: "chic", name: "주머니에 손 넣고 무심하게", how: "두 손을 주머니에 넣고 다리를 살짝 꼬아 비스듬히 서요.",
      f: [{ L: "pocket", R: "pocket", RL: "cross", lean: -5, face: "cool" }] },
    { id: "thinker", n: 1, mood: "chic", name: "턱 괴고 생각 중", how: "한 팔로 팔짱을 끼고 다른 손 검지를 턱에. 시선은 카메라 옆 먼 곳으로.",
      f: [{ L: "cross", R: "think", tilt: 8, face: "lookR" }], deco: [["txt", 214, 54, 0.8, "흠…"]] },
    { id: "shades", n: 1, mood: "chic", name: "선글라스 고쳐 쓰기", how: "검지로 선글라스(없으면 안경 흉내)를 살짝 올리며 무심하게 카메라를 봐요.",
      f: [{ L: "pocket", R: "glasses", tilt: -6, face: "cool" }], deco: [["spark", 210, 56, 0.7]] },
    { id: "hairflip", n: 1, mood: "chic", name: "머리 쓸어 넘기기", how: "한 손으로 앞머리를 뒤로 쓸어 넘기며 눈을 살짝 내리깔아요.",
      f: [{ L: "hip", R: "hairflip", tilt: -10, lean: 4, face: "lidded" }] },
    { id: "sideeye", n: 1, mood: "chic", name: "옆으로 흘깃", how: "몸은 정면, 눈동자만 옆으로 흘깃. 한 손은 허리에 올려요.",
      f: [{ R: "hip", RL: "cross", lean: 5, tilt: -4, face: "lookL" }] },

    // ===== 둘이 =====
    { id: "duoheart", n: 2, mood: "cute", name: "둘이 반쪽 하트", how: "붙어 서서 안쪽 팔을 머리 위로 둥글게 올려 손끝을 맞대면 큰 하트 완성.",
      f: [{ x: 120, L: "hip", R: { mid: [0, 1], dy: -40, e: [0, -60] }, tilt: 6, face: "grin" },
          { x: 180, R: "hip", L: { mid: [0, 1], dy: -40, e: [0, -60] }, tilt: -6, face: "smile" }], deco: [["spark", 62, 70, 0.8], ["spark", 240, 64, 0.8]] },
    { id: "cheektouch", n: 2, mood: "cute", name: "볼 맞대기 브이", how: "볼과 볼을 맞대고 바깥쪽 손으로 브이. 둘 다 고개를 서로 쪽으로 기울여요.",
      f: [{ x: 130, lean: 10, tilt: 12, L: "vside", face: "smile" }, { x: 170, lean: -10, tilt: -12, R: "vside", face: "wink" }], deco: [["heart", 150, 30, 0.8]] },
    { id: "pokepoke", n: 2, mood: "cute", name: "서로 볼 콕", how: "나란히 붙어 서서 검지로 서로의 볼을 콕. 찔린 쪽 볼은 빵빵하게!",
      f: [{ x: 116, R: { to: 1, at: "cheekL", prop: "point", bend: "down" }, L: "hip", face: "puff", tilt: 6 },
          { x: 184, L: { to: 0, at: "cheekR", prop: "point", bend: "down" }, R: "hip", face: "grin", tilt: -6 }] },
    { id: "twinheart", n: 2, mood: "cute", name: "나란히 손하트", how: "나란히 서서 얼굴 옆에 손하트를 하나씩. 윙크 타이밍을 맞추면 성공.",
      f: [{ L: "fheartc", R: "hip", face: "wink", tilt: -6 }, { R: "fheartc", L: "hip", face: "wink", tilt: 6 }], deco: [["heart", 150, 54, 0.9]] },
    { id: "twinbloom", n: 2, mood: "cute", name: "쌍둥이 꽃받침", how: "둘이 똑같이 꽃받침을 하고 고개를 서로 쪽으로 기울여요.",
      f: [{ L: "bloom", R: "bloom", tilt: 11, face: "closed" }, { L: "bloom", R: "bloom", tilt: -11, face: "closed" }], deco: [["heart", 150, 48, 0.8]] },

    { id: "mirror", n: 2, mood: "funny", name: "거울 모드", how: "한 명이 포즈를 잡으면 다른 한 명은 거울처럼 반대로 똑같이 따라 해요.",
      f: [{ L: "wave", R: "hip", LL: "knee", face: "grin", tilt: -6 }, { R: "wave", L: "hip", RL: "knee", face: "grin", tilt: 6 }], deco: [["spark", 150, 60, 0.9]] },
    { id: "shockcalm", n: 2, mood: "funny", name: "혼자 깜짝", how: "한 명은 세상 무너진 듯 깜짝 놀라고, 다른 한 명은 아무 일 없다는 듯 팔짱.",
      f: [{ L: "headhold", R: "headhold", face: "scream" }, { L: "cross", R: "cross", face: "flat" }], deco: [["bang", 56, 52, 1], ["bang", 160, 50, 0.8]] },
    { id: "sulk", n: 2, mood: "funny", name: "삐짐과 달래기", how: "한 명은 팔짱 끼고 고개를 홱, 다른 한 명은 어깨를 토닥이며 쩔쩔매요.",
      f: [{ x: 112, L: "cross", R: "cross", tilt: -16, lean: -4, face: "pout" },
          { x: 180, L: { to: 0, at: "shR", prop: "open", bend: "down" }, R: "hip", tilt: -6, face: "sorry" }], deco: [["sweat", 206, 56, 1]] },
    { id: "duomuscle", n: 2, mood: "funny", name: "근육 배틀", how: "둘 다 알통 자랑! 누가 더 센지 겨루듯 서로를 곁눈질해요.",
      f: [{ L: "flex", R: "flex", LL: "wide", RL: "wide", face: "lookR" }, { L: "flex", R: "flex", LL: "wide", RL: "wide", face: "lookL" }], deco: [["spark", 150, 40, 1]] },
    { id: "duojump", n: 2, mood: "funny", name: "같이 점프", how: "하나 둘 셋에 같이 점프! 한 명이라도 땅에 있으면 다시 찍어요.",
      f: [{ L: "banzai", R: "banzai", LL: "jump", RL: "jump", air: 22, face: "grin" }, { L: "banzai", R: "banzai", LL: "jump", RL: "jump", air: 14, face: "scream" }] },

    { id: "shoulderlean", n: 2, mood: "chic", name: "어깨 맞대고 팔짱", how: "어깨를 맞대고 나란히 팔짱. 둘 다 웃음기 없이 카메라를 똑바로 봐요.",
      f: [{ x: 122, L: "cross", R: "cross", lean: 5, face: "flat" }, { x: 178, L: "cross", R: "cross", lean: -5, face: "cool" }] },
    { id: "duopocket", n: 2, mood: "chic", name: "나란히 무심하게", how: "나란히 서서 주머니에 손. 다리를 바깥쪽으로 살짝 꼬면 화보 느낌.",
      f: [{ L: "pocket", R: "pocket", LL: "cross", lean: -4, face: "cool" }, { L: "pocket", R: "pocket", RL: "cross", lean: 4, face: "flat" }] },
    { id: "armrest", n: 2, mood: "chic", name: "어깨에 팔 걸치기", how: "한 명이 다른 사람 어깨에 팔을 툭 걸치고, 둘 다 무심한 표정.",
      f: [{ x: 116, L: "pocket", R: { to: 1, at: "shL", dy: -3, prop: "open", bend: "down" }, lean: 6, face: "cool" },
          { x: 182, L: "pocket", R: "pocket", face: "flat" }] },
    { id: "lookaway", n: 2, mood: "chic", name: "서로 다른 곳 보기", how: "시선은 서로 반대로. 각자 바깥쪽을 무심하게 봐요.",
      f: [{ L: "hip", LL: "cross", tilt: -6, face: "lookL" }, { R: "hip", RL: "cross", tilt: 6, face: "lookR" }] },

    { id: "shoulderv", n: 2, mood: "sweet", name: "어깨동무 브이", how: "서로 어깨에 팔을 두르고 바깥쪽 손은 높이 브이!",
      f: [{ x: 120, L: "vup", R: { to: 1, at: "shR", prop: "open", bend: "down" }, tilt: 6, face: "grin" },
          { x: 180, R: "vup", L: { to: 0, at: "shL", prop: "open", bend: "down" }, tilt: -6, face: "smile" }] },
    { id: "forehead", n: 2, mood: "sweet", name: "이마 맞대기", how: "마주 보듯 이마를 살짝 맞대고 눈을 감아요. 아래에서 두 손을 잡아요.",
      f: [{ x: 128, lean: 13, tilt: 12, R: { mid: [0, 1], dy: 38 }, face: "closed" }, { x: 172, lean: -13, tilt: -12, L: { mid: [0, 1], dy: 38 }, face: "closed" }],
      deco: [["heart", 150, 24, 0.9]] },
    { id: "handsup", n: 2, mood: "sweet", name: "손잡고 만세", how: "안쪽 손을 잡은 채로 같이 번쩍! 바깥쪽 손도 만세.",
      f: [{ x: 118, L: "banzai", R: { mid: [0, 1], dy: -62 }, face: "grin" }, { x: 182, R: "banzai", L: { mid: [0, 1], dy: -62 }, face: "grin" }] },
    { id: "kiss", n: 2, mood: "sweet", name: "볼 뽀뽀하는 척", how: "한 명은 볼 뽀뽀하는 척 쪽, 다른 한 명은 깜짝 놀란 표정으로 브이.",
      f: [{ x: 126, lean: 12, tilt: 10, L: "hip", R: { to: 1, at: "shL", prop: "open", bend: "down" }, face: "kiss" }, { x: 180, R: "vside", face: "shock" }],
      deco: [["heart", 152, 46, 0.8]] },

    // ===== 셋 이상 =====
    { id: "triobloom", n: 3, mood: "cute", name: "셋이 꽃받침", how: "셋이 똑같이 꽃받침. 고개를 번갈아 기울이면 꽃다발 완성.",
      f: [{ L: "bloom", R: "bloom", tilt: 11, face: "closed" }, { L: "bloom", R: "bloom", tilt: -9, face: "smile" }, { L: "bloom", R: "bloom", tilt: 11, face: "closed" }],
      deco: [["heart", 110, 40, 0.7], ["heart", 192, 40, 0.7]] },
    { id: "stairs", n: 3, mood: "cute", name: "키 계단 브이", how: "왼쪽은 무릎 굽혀 낮게, 가운데는 그대로, 오른쪽은 까치발로 계단을 만들고 브이!",
      f: [{ LL: "squat", RL: "squat", L: "veye", R: "veye", face: "wink" }, { R: "veye", face: "grin" }, { R: "vup", L: "vup", air: 8, face: "grin" }] },
    { id: "centerheart", n: 3, mood: "cute", name: "가운데 하트 몰아주기", how: "가운데 사람이 머리 위 큰 하트, 양옆은 가운데를 가리키며 몰아주기.",
      f: [{ R: { to: 1, at: "head", prop: "point" }, face: "smile", tilt: 6 }, { L: "hearttop", R: "hearttop", face: "grin" }, { L: { to: 1, at: "head", prop: "point" }, face: "smile", tilt: -6 }],
      deco: [["heart", 150, 18, 0.7]] },

    { id: "monkeys", n: 3, mood: "funny", name: "안 봐, 안 들어, 안 말해", how: "한 명은 두 손으로 눈, 한 명은 귀, 한 명은 입을 막아요. 순서는 자유!",
      f: [{ L: "covereye", R: "covereye", face: "smile" }, { L: "coverear", R: "coverear", face: "closed" }, { L: "covermouth", R: "covermouth", face: "shock" }] },
    { id: "triojump", n: 3, mood: "funny", name: "단체 점프", how: "하나 둘 셋에 다 같이 점프! 셋 다 공중에 뜬 컷이 나올 때까지.",
      f: [{ L: "banzai", R: "banzai", LL: "jump", RL: "jump", air: 24, face: "grin" }, { L: "banzai", R: "banzai", LL: "jump", RL: "jump", air: 12, face: "scream" },
          { L: "banzai", R: "banzai", LL: "jump", RL: "jump", air: 20, face: "grin" }] },
    { id: "centerproud", n: 3, mood: "funny", name: "센터 몰아주기", how: "가운데는 당당하게 알통, 양옆은 가운데를 가리키며 '이 사람이야!'",
      f: [{ R: { to: 1, at: "neck", prop: "point" }, face: "shock" }, { L: "flex", R: "flex", LL: "wide", RL: "wide", face: "grin" }, { L: { to: 1, at: "neck", prop: "point" }, face: "shock" }],
      deco: [["spark", 150, 22, 0.9]] },
    { id: "domino", n: 3, mood: "funny", name: "도미노 쓰러지기", how: "오른쪽부터 차례로 기울어지듯 몸을 옆으로. 표정은 다 같이 화들짝.",
      f: [{ x: 74, lean: -4, L: "jazz", R: "jazz", face: "shock" }, { x: 152, lean: -14, L: "jazz", R: "jazz", face: "scream" }, { x: 232, lean: -24, L: "jazz", R: "jazz", face: "shock" }],
      deco: [["bang", 268, 40, 0.8]] },

    { id: "triocross", n: 3, mood: "chic", name: "셋이 팔짱", how: "셋이 나란히 팔짱. 가운데 사람만 한 발 앞으로 나오면 앨범 표지 느낌.",
      f: [{ L: "cross", R: "cross", face: "flat" }, { L: "cross", R: "cross", face: "cool", s: 0.94 }, { L: "cross", R: "cross", face: "flat" }] },
    { id: "triolook", n: 3, mood: "chic", name: "각자 다른 곳", how: "양쪽은 바깥을 보고, 가운데만 카메라 정면. 표정은 모두 무심하게.",
      f: [{ L: "hip", tilt: -6, face: "lookL" }, { L: "pocket", R: "pocket", face: "flat" }, { R: "hip", tilt: 6, face: "lookR" }] },
    { id: "leanon", n: 3, mood: "chic", name: "가운데에 기대기", how: "양쪽 사람이 가운데 사람 어깨에 팔을 걸치고 살짝 기대요.",
      f: [{ x: 80, lean: 9, R: { to: 1, at: "shL", prop: "open", bend: "down" }, L: "pocket", face: "cool" }, { L: "cross", R: "cross", face: "flat" },
          { x: 220, lean: -9, L: { to: 1, at: "shR", prop: "open", bend: "down" }, R: "pocket", face: "cool" }] },

    { id: "trioshoulder", n: 3, mood: "sweet", name: "셋이 어깨동무", how: "셋이 어깨동무하고 양 끝 사람은 바깥 손으로 브이!",
      f: [{ x: 80, L: "vup", R: { to: 1, at: "shL", prop: "open", bend: "down" }, face: "grin" },
          { L: { to: 0, at: "shR", prop: "open", bend: "down" }, R: { to: 2, at: "shL", prop: "open", bend: "down" }, face: "smile" },
          { x: 220, R: "vup", L: { to: 1, at: "shR", prop: "open", bend: "down" }, face: "grin" }] },
    { id: "triohands", n: 3, mood: "sweet", name: "셋이 손잡고 만세", how: "셋이 손을 잡고 같이 번쩍 들어 올려요. 웃음은 크게!",
      f: [{ x: 80, L: "banzai", R: { mid: [0, 1], dy: -56 }, face: "grin" }, { L: { mid: [0, 1], dy: -56 }, R: { mid: [1, 2], dy: -56 }, face: "grin" },
          { x: 220, R: "banzai", L: { mid: [1, 2], dy: -56 }, face: "grin" }] },
    { id: "trioheart", n: 3, mood: "sweet", name: "셋이 손하트 릴레이", how: "셋이 나란히 손하트! 윙크 방향을 다 같이 맞추면 더 귀여워요.",
      f: [{ L: "fheartc", face: "wink" }, { R: "fheartc", face: "wink" }, { R: "fheartc", face: "wink" }], deco: [["heart", 110, 46, 0.7], ["heart", 192, 46, 0.7]] },
  ];

  const MOODS = { cute: "귀엽게", funny: "웃기게", chic: "시크하게", sweet: "다정하게" };
  const PEOPLE = { 1: "혼자", 2: "둘이", 3: "셋 이상" };
  const DEF = { 1: { xs: [150], s: 1.12 }, 2: { xs: [108, 192], s: 1.0 }, 3: { xs: [70, 150, 230], s: 0.86 } };

  // ---------------- 수학 ----------------
  const rot = (v, deg) => { const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return { x: v.x * c - v.y * s, y: v.x * s + v.y * c }; };
  const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
  function ik(S, T, l1, l2, bend, sg, stretch) {
    let dx = T.x - S.x, dy = T.y - S.y, d = Math.hypot(dx, dy) || 0.001;
    if (stretch && d > l1 + l2 - 0.4) { const k = Math.min(stretch, (d + 0.6) / (l1 + l2)); l1 *= k; l2 *= k; }
    const max = l1 + l2 - 0.4, min = Math.abs(l1 - l2) + 2;
    if (d > max) { T = { x: S.x + (dx / d) * max, y: S.y + (dy / d) * max }; d = max; }
    if (d < min) { T = { x: S.x + (dx / d) * min, y: S.y + (dy / d) * min }; d = min; }
    dx = T.x - S.x; dy = T.y - S.y;
    const a = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
    const b = Math.atan2(dy, dx);
    const e1 = { x: S.x + l1 * Math.cos(b + a), y: S.y + l1 * Math.sin(b + a) };
    const e2 = { x: S.x + l1 * Math.cos(b - a), y: S.y + l1 * Math.sin(b - a) };
    let e;
    if (bend === "down") e = e1.y >= e2.y ? e1 : e2;
    else if (bend === "up") e = e1.y <= e2.y ? e1 : e2;
    else if (bend === "in") e = sg * (e1.x - S.x) <= sg * (e2.x - S.x) ? e1 : e2;
    else e = sg * (e1.x - S.x) >= sg * (e2.x - S.x) ? e1 : e2;
    return { e, h: T };
  }
  const f1 = (n) => Math.round(n * 10) / 10;
  const P = (p) => f1(p.x) + " " + f1(p.y);

  // ---------------- 몸 배치 ----------------
  function layout(pose) {
    const def = DEF[pose.n] || DEF[1];
    const bodies = pose.f.map((f, i) => {
      const s = (f.s || 1) * def.s;
      const x = f.x != null ? f.x : def.xs[i] != null ? def.xs[i] : 150;
      const lean = f.lean || 0, tilt = f.tilt || 0;
      const legLocal = ["LL", "RL"].map((k, j) => {
        const sg = j === 0 ? -1 : 1;
        const spec = LEG[f[k] || "stand"] || LEG.stand;
        const J = { x: sg * LEN.hipX * s, y: 0 };
        const T = { x: J.x + sg * spec[0] * s, y: spec[1] * s };
        const r = ik(J, T, LEN.th * s, LEN.sh * s, spec[2] || "out", sg);
        return { sg, J, k: r.e, a: r.h };
      });
      const maxFoot = Math.max(...legLocal.map((l) => l.a.y));
      const hip = { x, y: GROUND - maxFoot - 5 * s - (f.air || 0) * s };
      const legs = legLocal.map((l) => ({ sg: l.sg, J: add(l.J, hip), k: add(l.k, hip), a: add(l.a, hip) }));
      const neck = add(hip, rot({ x: 0, y: -LEN.torso * s }, lean));
      const head = add(neck, rot({ x: 0, y: -LEN.neck * s }, lean + tilt));
      const b = { f, i, s, lean, tilt, hip, neck, head, legPts: legs, arms: [] };
      b.sh = (sg) => add(neck, rot({ x: sg * LEN.shX * s, y: LEN.shY * s }, lean));
      b.at = (name) => {
        const r = LEN.head * s;
        if (name === "head") return head;
        if (name === "neck") return neck;
        if (name === "shL") return b.sh(-1);
        if (name === "shR") return b.sh(1);
        if (name === "cheekL") return add(head, rot({ x: -r * 0.72, y: r * 0.25 }, lean + tilt));
        if (name === "cheekR") return add(head, rot({ x: r * 0.72, y: r * 0.25 }, lean + tilt));
        return neck;
      };
      return b;
    });
    // 팔 (다른 사람 위치를 쓰므로 몸을 다 놓은 뒤)
    bodies.forEach((b) => {
      const { f, s, lean } = b;
      ["L", "R"].forEach((k, j) => {
        const sg = j === 0 ? -1 : 1;
        let spec = f[k] || "down", T, prop = null, bend = "out";
        const S = b.sh(sg);
        if (typeof spec === "string") spec = ARM[spec] || ARM.down;
        if (Array.isArray(spec)) {
          T = add(b.neck, rot({ x: sg * spec[0] * s, y: spec[1] * s }, lean));
          prop = spec[2] || null;
          if (typeof spec[3] === "number") {
            const E = add(b.neck, rot({ x: sg * spec[3] * s, y: spec[4] * s }, lean));
            b.arms.push({ sg, S, e: E, h: T, prop });
            return;
          }
          bend = spec[3] || "out";
        } else if (spec.to != null) {
          const o = bodies[spec.to];
          T = add(o.at(spec.at || "neck"), { x: spec.dx || 0, y: spec.dy || 0 });
          prop = spec.prop || null; bend = spec.bend || "out";
        } else if (spec.mid) {
          const a = bodies[spec.mid[0]], c = bodies[spec.mid[1]];
          T = { x: (a.neck.x + c.neck.x) / 2, y: (a.neck.y + c.neck.y) / 2 + (spec.dy || 0) * s };
          prop = spec.prop || null; bend = spec.bend || "out";
        }
        if (spec.e) {
          b.arms.push({ sg, S, e: add(b.neck, rot({ x: sg * spec.e[0] * s, y: spec.e[1] * s }, lean)), h: T, prop });
          return;
        }
        const r = ik(S, T, LEN.ua * s, LEN.fa * s, bend, sg, 1.45);
        b.arms.push({ sg, S, e: r.e, h: r.h, prop });
      });
    });
    return bodies;
  }

  // ---------------- 그리기 ----------------
  function heartPath(x, y, k, fill) {
    return `<path d="M${f1(x)} ${f1(y + 4 * k)}c${f1(-7 * k)} ${f1(-5 * k)} ${f1(-9 * k)} ${f1(-11 * k)} ${f1(-4.5 * k)} ${f1(-13 * k)}c${f1(2.6 * k)} ${f1(-1.1 * k)} ${f1(4.5 * k)} ${f1(0.6 * k)} ${f1(4.5 * k)} ${f1(3 * k)}c0 ${f1(-2.4 * k)} ${f1(1.9 * k)} ${f1(-4.1 * k)} ${f1(4.5 * k)} ${f1(-3 * k)}c${f1(4.5 * k)} ${f1(2 * k)} ${f1(2.5 * k)} ${f1(8 * k)} ${f1(-4.5 * k)} ${f1(13 * k)}z" fill="${fill}"/>`;
  }
  function spark(x, y, k, fill) {
    const a = 9 * k, b = 2.6 * k;
    return `<path d="M${f1(x)} ${f1(y - a)}Q${f1(x + b)} ${f1(y - b)} ${f1(x + a)} ${f1(y)}Q${f1(x + b)} ${f1(y + b)} ${f1(x)} ${f1(y + a)}Q${f1(x - b)} ${f1(y + b)} ${f1(x - a)} ${f1(y)}Q${f1(x - b)} ${f1(y - b)} ${f1(x)} ${f1(y - a)}z" fill="${fill}"/>`;
  }
  function drawDeco(d) {
    const [t, x, y, k = 1, txt] = d;
    if (t === "heart") return heartPath(x, y, k, "#ff4d7d");
    if (t === "spark") return spark(x, y, k, "#ffc21a");
    if (t === "note") return `<text x="${x}" y="${y}" font-size="${f1(22 * k)}" fill="#7a63f0" font-family="Jua, sans-serif" text-anchor="middle">♪</text>`;
    if (t === "bang") return `<text x="${x}" y="${y}" font-size="${f1(26 * k)}" fill="#ff5f3d" font-family="Jua, sans-serif" font-weight="700" text-anchor="middle">!</text>`;
    if (t === "txt") return `<text x="${x}" y="${y}" font-size="${f1(17 * k)}" fill="${INK}" font-family="Jua, sans-serif" text-anchor="middle">${txt}</text>`;
    if (t === "sweat") return `<path d="M${x} ${y - 8 * k}q${f1(6 * k)} ${f1(8 * k)} 0 ${f1(12 * k)}q${f1(-6 * k)} ${f1(-4 * k)} 0 ${f1(-12 * k)}z" fill="#5ab8ff"/>`;
    if (t === "speed") {
      let s = "";
      for (let i = 0; i < 3; i++) s += `<path d="M${f1(x - 22 * k)} ${f1(y + i * 8 * k)}h${f1((30 - i * 6) * k)}" stroke="#9bb3d6" stroke-width="3" stroke-linecap="round"/>`;
      return s;
    }
    return "";
  }
  function drawProp(a, s, color, dark) {
    const ux = a.h.x - a.e.x, uy = a.h.y - a.e.y, ul = Math.hypot(ux, uy) || 1;
    const u = { x: ux / ul, y: uy / ul };
    const ray = (deg, len, w, col) => { const v = rot(u, deg); return `<path d="M${P(a.h)}l${f1(v.x * len * s)} ${f1(v.y * len * s)}" stroke="${col}" stroke-width="${f1(w * s)}" stroke-linecap="round"/>`; };
    switch (a.prop) {
      case "v": return ray(-17, 11, 3.6, dark) + ray(17, 11, 3.6, dark) + `<circle cx="${f1(a.h.x)}" cy="${f1(a.h.y)}" r="${f1(5.6 * s)}" fill="${color}"/>`;
      case "point": return ray(0, 11, 3.6, dark) + `<circle cx="${f1(a.h.x)}" cy="${f1(a.h.y)}" r="${f1(5.4 * s)}" fill="${color}"/>`;
      case "heart": return `<circle cx="${f1(a.h.x)}" cy="${f1(a.h.y)}" r="${f1(5.6 * s)}" fill="${color}"/>` + heartPath(a.h.x + u.x * 9 * s, a.h.y + u.y * 9 * s - 4 * s, 0.75 * s, "#ff4d7d");
      case "fist": return `<circle cx="${f1(a.h.x)}" cy="${f1(a.h.y)}" r="${f1(7 * s)}" fill="${color}" stroke="${dark}" stroke-width="${f1(1.6 * s)}"/>`;
      case "thumb": return `<path d="M${P(a.h)}l0 ${f1(-10 * s)}" stroke="${dark}" stroke-width="${f1(3.8 * s)}" stroke-linecap="round"/><circle cx="${f1(a.h.x)}" cy="${f1(a.h.y)}" r="${f1(6.4 * s)}" fill="${color}"/>`;
      case "open": return ray(-32, 7.5, 3, dark) + ray(0, 8.5, 3, dark) + ray(32, 7.5, 3, dark) + `<circle cx="${f1(a.h.x)}" cy="${f1(a.h.y)}" r="${f1(5.6 * s)}" fill="${color}"/>`;
      case "none": return "";
      default: return `<circle cx="${f1(a.h.x)}" cy="${f1(a.h.y)}" r="${f1(5.6 * s)}" fill="${color}"/>`;
    }
  }
  function drawFace(face, s, tint) {
    const e = (x, y, r = 2.3) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${INK}"/>`;
    const arcUp = (x, y) => `<path d="M${x - 3.4} ${y + 1.4}q3.4 -4.2 6.8 0" stroke="${INK}" stroke-width="2.1" fill="none" stroke-linecap="round"/>`;
    const arcDn = (x, y) => `<path d="M${x - 3.4} ${y - 1}q3.4 3.6 6.8 0" stroke="${INK}" stroke-width="2.1" fill="none" stroke-linecap="round"/>`;
    const line = (d, w = 2.1) => `<path d="${d}" stroke="${INK}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    const blush = `<ellipse cx="-10.5" cy="5" rx="3.6" ry="2.3" fill="#ff8fb1" opacity=".6"/><ellipse cx="10.5" cy="5" rx="3.6" ry="2.3" fill="#ff8fb1" opacity=".6"/>`;
    const smile = line("M-4.5 5.5q4.5 4.2 9 0");
    let g = "";
    switch (face) {
      case "grin": g = arcUp(-6, -1.5) + arcUp(6, -1.5) + `<path d="M-5.5 4.2h11q-.5 7 -5.5 7t-5.5 -7z" fill="${INK}"/><path d="M-2.6 9.6q2.6 -2.6 5.2 0q-2.6 1.6 -5.2 0z" fill="#ff7a9a"/>` + blush; break;
      case "wink": g = e(-6, -1.5) + line("M3 -1.5l3.4 -2.2M3 -1.5l3.4 2.2") + smile + blush; break;
      case "shock": g = e(-6, -2, 2.9) + e(6, -2, 2.9) + `<ellipse cx="0" cy="7" rx="3.2" ry="4.2" fill="${INK}"/>`; break;
      case "scream": g = `<ellipse cx="-6" cy="-3" rx="2.4" ry="3.4" fill="${INK}"/><ellipse cx="6" cy="-3" rx="2.4" ry="3.4" fill="${INK}"/><ellipse cx="0" cy="8" rx="3.4" ry="6" fill="${INK}"/>`; break;
      case "cool": g = `<rect x="-12.5" y="-5.5" width="10.5" height="7" rx="3" fill="${INK}"/><rect x="2" y="-5.5" width="10.5" height="7" rx="3" fill="${INK}"/><path d="M-2 -3h4" stroke="${INK}" stroke-width="2"/>` + line("M-3.5 7h6.5q1.5 0 2.4 -1.4"); break;
      case "flat": g = e(-6, -1.5) + e(6, -1.5) + line("M-4 7h8"); break;
      case "closed": g = arcUp(-6, -1) + arcUp(6, -1) + smile + blush; break;
      case "lidded": g = line("M-9 -1.6h6.4M2.6 -1.6h6.4") + e(-5.8, 0.4, 1.7) + e(5.8, 0.4, 1.7) + line("M-3.5 7q3.5 1.2 7 0"); break;
      case "kiss": g = arcDn(-6, -1) + arcDn(6, -1) + line("M1 3.6q3 1.6 0 3q3 1.6 0 3", 2) + blush; break;
      case "puff": g = e(-6, -2.5) + e(6, -2.5) + `<circle cx="-10" cy="5.5" r="4.6" fill="#ff8fb1" opacity=".55"/><circle cx="10" cy="5.5" r="4.6" fill="#ff8fb1" opacity=".55"/><circle cx="0" cy="7" r="2.2" fill="none" stroke="${INK}" stroke-width="2"/>`; break;
      case "cat": g = e(-6, -1.5) + e(6, -1.5) + line("M-5 4.6q2.5 3.4 5 0q2.5 3.4 5 0") + blush; break;
      case "lookL": g = `<circle cx="-6" cy="-1.5" r="3.6" fill="#fff"/><circle cx="6" cy="-1.5" r="3.6" fill="#fff"/>` + e(-8, -1.5, 2) + e(4, -1.5, 2) + line("M-4 7h7"); break;
      case "lookR": g = `<circle cx="-6" cy="-1.5" r="3.6" fill="#fff"/><circle cx="6" cy="-1.5" r="3.6" fill="#fff"/>` + e(-4, -1.5, 2) + e(8, -1.5, 2) + line("M-3 7h7"); break;
      case "pout": g = line("M-9 -6l5 2M9 -6l-5 2") + e(-6, -0.5) + e(6, -0.5) + line("M-3.5 8.5q3.5 -3.2 7 0"); break;
      case "sorry": g = line("M-9 -5.5l5 -2M9 -5.5l-5 -2") + e(-6, -0.5) + e(6, -0.5) + line("M-5 7.5q1.7 -2 3.3 0t3.3 0t3.3 0"); break;
      case "robot": g = `<rect x="-9" y="-4.5" width="5.5" height="5.5" fill="${INK}"/><rect x="3.5" y="-4.5" width="5.5" height="5.5" fill="${INK}"/><rect x="-5.5" y="5" width="11" height="4.5" rx="1" fill="none" stroke="${INK}" stroke-width="1.8"/><path d="M-1.8 5v4.5M1.8 5v4.5" stroke="${INK}" stroke-width="1.4"/>`; break;
      default: g = e(-6, -1.5) + e(6, -1.5) + smile + blush;
    }
    return g;
  }
  function drawAcc(i, r, dark) {
    // 사람 구분용 머리 장식: 새싹 · 리본 · 별 핀 · 바보털
    const top = -r;
    if (i === 0) return `<path d="M0 ${top}v-6" stroke="#2f9e5b" stroke-width="2.4" stroke-linecap="round"/><path d="M0 ${top - 6}q-8 -6 -10 1q6 3 10 -1zM0 ${top - 6}q8 -6 10 1q-6 3 -10 -1z" fill="#3cc46e"/>`;
    if (i === 1) return `<g transform="translate(${f1(r * 0.55)} ${f1(top + 3)}) rotate(20)"><path d="M0 0l-9 -6v12zM0 0l9 -6v12z" fill="${dark}"/><circle r="2.8" fill="${dark}"/></g>`;
    if (i === 2) return `<g transform="translate(${f1(-r * 0.6)} ${f1(top + 4)})">${spark(0, 0, 0.7, dark)}</g>`;
    return `<path d="M0 ${top + 1}q2 -10 9 -9q-5 2 -4 7" stroke="${dark}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
  }
  // 팔은 팔꿈치를 지나는 부드러운 곡선(고무호스 팔)으로
  function armPath(a, w, col) {
    const c = { x: 2 * a.e.x - (a.S.x + a.h.x) / 2, y: 2 * a.e.y - (a.S.y + a.h.y) / 2 };
    return `<path d="M${P(a.S)}Q${P(c)} ${P(a.h)}" stroke="${col}" stroke-width="${f1(w)}" stroke-linecap="round" fill="none"/>`;
  }
  function drawBody(b, colorIdx) {
    const C = COLORS[colorIdx % COLORS.length];
    const s = b.s;
    const limb = (pts, w, col) => `<path d="M${pts.map(P).join("L")}" stroke="${col}" stroke-width="${f1(w * s)}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
    let g = "";
    // 다리(바지) + 신발
    b.legPts.forEach((l) => {
      g += limb([l.J, l.k, l.a], 11, C.d);
      g += `<path d="M${P(l.a)}l${f1(l.sg * 6 * s)} 0" stroke="${INK}" stroke-width="${f1(9 * s)}" stroke-linecap="round"/>`;
    });
    // 몸통 = 연구원 가운 (밝은 색이라 몸 앞의 팔이 잘 보임)
    const tw = 30 * s, th = (LEN.torso + 8) * s;
    g += `<g transform="translate(${P(b.neck)}) rotate(${f1(b.lean)})">`;
    g += `<rect x="${f1(-tw / 2)}" y="${f1(-3 * s)}" width="${f1(tw)}" height="${f1(th)}" rx="${f1(12 * s)}" fill="#fff" stroke="${C.c}" stroke-width="${f1(3.2 * s)}"/>`;
    g += `<path d="M${f1(-7 * s)} ${f1(-2 * s)}L0 ${f1(9 * s)}L${f1(7 * s)} ${f1(-2 * s)}" fill="${C.t}" stroke="${C.c}" stroke-width="${f1(2.6 * s)}" stroke-linejoin="round"/>`;
    g += `<path d="M0 ${f1(9 * s)}V${f1(th - 6 * s)}" stroke="${C.c}" stroke-opacity=".45" stroke-width="${f1(2 * s)}"/>`;
    g += `<circle cx="${f1(-7 * s)}" cy="${f1(24 * s)}" r="${f1(1.7 * s)}" fill="${C.c}"/><circle cx="${f1(-7 * s)}" cy="${f1(32 * s)}" r="${f1(1.7 * s)}" fill="${C.c}"/>`;
    g += `</g>`;
    // 팔
    b.arms.forEach((a) => {
      g += armPath(a, 9.5 * s, C.c);
      g += drawProp(a, s, C.c, C.d);
    });
    // 머리
    const r = LEN.head * s;
    g += `<g transform="translate(${P(b.head)}) rotate(${f1(b.lean + b.tilt)})">`;
    g += `<circle r="${f1(r)}" fill="${C.t}" stroke="${C.c}" stroke-width="${f1(3.4 * s)}"/>`;
    g += `<g transform="scale(${f1(s * 1.12)})">${drawFace(b.f.face || "smile", s, C.t)}${drawAcc(colorIdx, 17, C.d)}</g>`;
    g += `</g>`;
    return g;
  }
  // 손이 얼굴·몸 앞에 오는 팔은 머리 다음에 다시 그려 앞에 보이게
  function frontArms(b, colorIdx) {
    const C = COLORS[colorIdx % COLORS.length];
    let g = "";
    b.arms.forEach((a) => {
      const nearFace = Math.hypot(a.h.x - b.head.x, a.h.y - b.head.y) < LEN.head * b.s * 1.5;
      const crossing = a.sg * (a.h.x - b.neck.x) < -2 * b.s && a.h.y > b.neck.y;
      if (nearFace || crossing) {
        g += armPath(a, 9.5 * b.s, C.c);
        g += drawProp(a, b.s, C.c, C.d);
      }
    });
    return g;
  }

  function renderPose(pose, opts) {
    opts = opts || {};
    const bodies = layout(pose);
    const bg = opts.bg || BG[0];
    let g = `<rect width="${W}" height="${H}" rx="18" fill="${bg}"/>`;
    g += `<ellipse cx="150" cy="${GROUND + 2}" rx="${pose.n === 1 ? 70 : 128}" ry="7" fill="#000" opacity=".06"/>`;
    // 자동 맞춤: 사람이 컷을 꽉 채우도록 바닥 가운데를 기준으로 키운다 (팔을 든 포즈는 덜 키움)
    let top = GROUND, minX = 150, maxX = 150;
    bodies.forEach((b) => {
      const pts = [{ x: b.head.x, y: b.head.y - LEN.head * b.s - 10 * b.s }, ...b.arms.map((a) => a.h), ...b.arms.map((a) => a.e), ...b.legPts.map((l) => l.a)];
      (pose.deco || []).forEach((d) => pts.push({ x: d[1], y: d[2] - 12 * (d[3] || 1) }));
      pts.forEach((p) => { top = Math.min(top, p.y); minX = Math.min(minX, p.x - 12 * b.s); maxX = Math.max(maxX, p.x + 12 * b.s); });
    });
    const k = Math.max(0.8, Math.min(1.32, (GROUND - 14) / (GROUND - top), 140 / Math.max(150 - minX, maxX - 150, 1)));
    g += `<g transform="translate(150 ${GROUND}) scale(${f1(k * 100) / 100}) translate(-150 -${GROUND})">`;
    bodies.forEach((b, i) => { g += drawBody(b, i); });
    bodies.forEach((b, i) => { g += frontArms(b, i); });
    (pose.deco || []).forEach((d) => { g += drawDeco(d); });
    g += `</g>`;
    const label = opts.title ? `<title>${opts.title}</title>` : "";
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img"${opts.title ? ` aria-label="${opts.title}"` : ""}>${label}${g}</svg>`;
  }

  root.WVL_POSE = { POSES, MOODS, PEOPLE, BG, renderPose, byId: (id) => POSES.find((p) => p.id === id) };
})(typeof window !== "undefined" ? window : globalThis);
