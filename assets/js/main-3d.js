// ===== 3D 실험대: 코너마다 장난감 하나, 모델 파일 없이 기본 도형으로만 만든다 =====
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const stage = document.getElementById("stage");
const canvas = document.getElementById("lab-canvas");
const tagEls = [...stage.querySelectorAll(".tag")];
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- 실험체·이름표를 누르면: 운영 중이면 그 코너 페이지로, 준비 중이면 말풍선만 ----------
let jump = null; // 3D 가 켜지면 장난감 점프 함수
const toast = document.getElementById("stage-toast");
let toastTimer = 0;
function goTo(i) {
  const el = tagEls[i];
  if (jump) jump(i);
  if (el.hasAttribute("data-soon")) {
    toast.textContent = "🧪 " + el.querySelector(".name").textContent + " — 준비 중이에요. 곧 열려요!";
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2200);
    return;
  }
  setTimeout(() => (location.href = el.href), jump && !reduce ? 380 : 0);
}
tagEls.forEach((el, i) => el.addEventListener("click", (e) => { e.preventDefault(); goTo(i); }));

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
} catch (e) {
  renderer = null; // WebGL 이 안 되면 이름표 격자(기본 화면)를 그대로 둔다
}
if (renderer) start();

function start() {
  stage.classList.add("gl-on");
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  const hemi = new THREE.HemisphereLight(0xffffff, 0xd4e3f7, 0.8);
  scene.add(hemi);
  const keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
  keyLight.position.set(4, 8, 7);
  scene.add(keyLight);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

  // ---------- 재료 ----------
  const toy = (color, o = {}) =>
    new THREE.MeshPhysicalMaterial({ color, roughness: 0.36, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.28, envMapIntensity: 0.9, ...o });
  const mesh = (geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    return m;
  };
  const DARK = toy(0x2b3245, { roughness: 0.5 });
  const WHITE = toy(0xffffff, { roughness: 0.45 });

  function canvasTex(w, h, paint) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    paint(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const shadowTex = canvasTex(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(28,52,90,0.38)");
    gr.addColorStop(1, "rgba(28,52,90,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  });
  const beamTex = canvasTex(4, 128, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, "rgba(255,255,255,0)");
    gr.addColorStop(1, "rgba(255,255,255,0.55)");
    g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
  });

  // ---------- 받침대 (실험체 전시 패드) ----------
  function pedestal(color) {
    const g = new THREE.Group();
    const topMat = toy(0xffffff, { roughness: 0.5, clearcoat: 0.2 });
    const rimMat = toy(0xdfe8f4, { roughness: 0.6 });
    g.add(mesh(new THREE.CylinderGeometry(0.92, 1.02, 0.24, 48), topMat));
    g.add(mesh(new THREE.CylinderGeometry(1.03, 1.06, 0.05, 48), rimMat, 0, -0.12, 0));
    const ringMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.4 });
    const ring = mesh(new THREE.TorusGeometry(0.8, 0.04, 12, 72), ringMat, 0, 0.125, 0);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    const shadow = mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }), 0, 0.123, 0);
    shadow.rotation.x = -Math.PI / 2;
    g.add(shadow);
    const beam = mesh(
      new THREE.CylinderGeometry(0.78, 0.78, 2.4, 48, 1, true),
      new THREE.MeshBasicMaterial({ map: beamTex, color, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
      0, 0.12 + 1.2, 0
    );
    g.add(beam);
    return { g, ringMat, shadow, beam, topMat, rimMat };
  }

  // ---------- 장난감 7종 ----------
  // EXP-01 물음표 플라스크 (로고 모티프)
  function makeFlask() {
    const g = new THREE.Group();
    const V = (a) => a.map(([x, y]) => new THREE.Vector2(x, y));
    const liquid = mesh(
      new THREE.LatheGeometry(V([[0, -0.68], [0.57, -0.68], [0.68, -0.6], [0.71, -0.5], [0.45, -0.05], [0, -0.05]]), 48),
      toy(0x3a95ff, { emissive: 0x0b3a80, emissiveIntensity: 0.25, roughness: 0.2 })
    );
    g.add(liquid);
    const glass = mesh(
      new THREE.LatheGeometry(V([[0.6, -0.72], [0.72, -0.64], [0.76, -0.52], [0.27, 0.3], [0.23, 0.42], [0.23, 0.9]]), 48),
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.3, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.2 })
    );
    g.add(glass);
    g.add(mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.02, 48), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.3 }), 0, -0.72, 0));
    const rim = mesh(new THREE.TorusGeometry(0.235, 0.035, 10, 40), WHITE, 0, 0.9, 0);
    rim.rotation.x = Math.PI / 2;
    g.add(rim);
    g.add(mesh(new THREE.CylinderGeometry(0.27, 0.24, 0.22, 32), toy(0xffc93c), 0, 1.0, 0));
    // 떠 있는 물음표
    const q = new THREE.Group();
    const curve = new THREE.CatmullRomCurve3([
      [-0.2, 0.16], [-0.17, 0.33], [0, 0.42], [0.19, 0.34], [0.21, 0.16], [0.07, 0.03], [0, -0.07], [0, -0.17],
    ].map(([x, y]) => new THREE.Vector3(x, y, 0)));
    const qMat = toy(0xffc93c, { emissive: 0xffa000, emissiveIntensity: 0.25 });
    q.add(mesh(new THREE.TubeGeometry(curve, 40, 0.068, 12), qMat));
    q.add(mesh(new THREE.SphereGeometry(0.068, 16, 12), qMat, -0.2, 0.16, 0));
    q.add(mesh(new THREE.SphereGeometry(0.068, 16, 12), qMat, 0, -0.17, 0));
    q.add(mesh(new THREE.SphereGeometry(0.085, 16, 12), qMat, 0, -0.36, 0));
    q.position.y = 1.62;
    g.add(q);
    // 액체 속 거품
    const bubbles = [];
    const bMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 6; i++) {
      const b = mesh(new THREE.SphereGeometry(0.035 + Math.random() * 0.03, 10, 8), bMat);
      b.userData.sp = 0.25 + Math.random() * 0.3;
      b.position.set((Math.random() - 0.5) * 0.6, -0.65 + Math.random() * 0.55, (Math.random() - 0.5) * 0.4);
      g.add(b);
      bubbles.push(b);
    }
    g.position.y = -0.15;
    return {
      obj: g,
      update(t, dt) {
        q.rotation.y = Math.sin(t * 1.6) * 0.5;
        q.position.y = 1.62 + Math.sin(t * 2.2) * 0.05;
        for (const b of bubbles) {
          b.position.y += b.userData.sp * dt;
          if (b.position.y > -0.1) b.position.set((Math.random() - 0.5) * 0.6, -0.66, (Math.random() - 0.5) * 0.4);
        }
      },
    };
  }

  // EXP-02 네컷 카메라 (사진 띠가 위로 나왔다 들어갔다)
  function makeCamera() {
    const g = new THREE.Group();
    const pink = toy(0xff8fb1);
    g.add(mesh(new RoundedBoxGeometry(1.55, 1.0, 0.62, 4, 0.16), pink));
    const lensRing = mesh(new THREE.CylinderGeometry(0.37, 0.39, 0.18, 40), DARK, 0.05, -0.04, 0.36);
    lensRing.rotation.x = Math.PI / 2;
    g.add(lensRing);
    const lens = mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 40), toy(0x7cc4ff, { roughness: 0.05, clearcoat: 1 }), 0.05, -0.04, 0.46);
    lens.rotation.x = Math.PI / 2;
    g.add(lens);
    g.add(mesh(new THREE.SphereGeometry(0.06, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }), -0.03, 0.05, 0.5));
    g.add(mesh(new RoundedBoxGeometry(0.34, 0.2, 0.08, 2, 0.03), WHITE, -0.5, 0.3, 0.31));
    g.add(mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 24), toy(0xffc93c), 0.5, 0.53, 0));
    g.add(mesh(new THREE.BoxGeometry(0.62, 0.02, 0.1), DARK, -0.1, 0.505, -0.06));
    // 네컷 사진 띠
    const strip = new THREE.Group();
    strip.add(mesh(new THREE.BoxGeometry(0.5, 1.36, 0.025), WHITE));
    const photoCols = [0x82cbff, 0xffc93c, 0x3cc8a0, 0xff8a6b];
    photoCols.forEach((c, i) => strip.add(mesh(new THREE.PlaneGeometry(0.38, 0.25), new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }), 0, 0.49 - i * 0.32, 0.014)));
    strip.position.set(-0.1, 0.3, -0.06);
    g.add(strip);
    return {
      obj: g,
      update(t) {
        strip.position.y = 0.32 + 0.32 * (0.5 + 0.5 * Math.sin(t * 0.9));
      },
    };
  }

  // EXP-05 희귀도 측정기 — 빙글 도는 보석 + 주위를 도는 반짝이
  function makeGem() {
    const g = new THREE.Group();
    const V = (a) => a.map(([x, y]) => new THREE.Vector2(x, y));
    // 브릴리언트 컷 느낌: 면이 보이게 8각 회전체 + flatShading
    const gemGeo = new THREE.LatheGeometry(V([[0, -0.78], [0.66, 0.02], [0.62, 0.18], [0.36, 0.42], [0, 0.42]]), 8);
    const gemMat = new THREE.MeshPhysicalMaterial({ color: 0xa996ff, emissive: 0x3b1fb0, emissiveIntensity: 0.25, roughness: 0.08, metalness: 0.1, clearcoat: 1, flatShading: true, envMapIntensity: 1.4 });
    const gem = mesh(gemGeo, gemMat);
    const pivot = new THREE.Group();
    pivot.add(gem);
    pivot.position.y = 0.05;
    g.add(pivot);
    // 맨 위 왕관 반짝 (노란 별)
    const starShape = new THREE.Shape();
    for (let i = 0; i < 8; i++) {
      const rr = i % 2 ? 0.07 : 0.2, a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      i ? starShape.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : starShape.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.06, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 });
    starGeo.center();
    const starMat = toy(0xffc93c, { emissive: 0xffa000, emissiveIntensity: 0.35 });
    const sparks = [0, 1, 2].map((i) => {
      const st = mesh(starGeo, starMat);
      st.scale.setScalar(i === 0 ? 1 : 0.65);
      g.add(st);
      return st;
    });
    return {
      obj: g,
      update(t) {
        pivot.rotation.y = t * 0.9;
        pivot.position.y = 0.05 + Math.sin(t * 1.8) * 0.05;
        sparks.forEach((st, i) => {
          const a = t * 1.2 + (i * Math.PI * 2) / 3;
          st.position.set(Math.cos(a) * 0.95, 0.15 + Math.sin(t * 2 + i) * 0.25, Math.sin(a) * 0.5);
          st.rotation.z = t * 2 + i;
          const k = 0.75 + 0.35 * Math.sin(t * 4 + i * 2);
          st.scale.setScalar((i === 0 ? 1 : 0.65) * k);
        });
      },
    };
  }

  // EXP-03 게임 패드
  function makeController() {
    const g = new THREE.Group();
    const mint = toy(0x3cc8a0);
    g.add(mesh(new RoundedBoxGeometry(1.6, 0.68, 0.42, 4, 0.2), mint));
    [-1, 1].forEach((s) => {
      const grip = mesh(new THREE.SphereGeometry(0.36, 28, 20), mint, s * 0.56, -0.3, 0);
      grip.scale.set(1, 1.15, 0.85);
      g.add(grip);
    });
    g.add(mesh(new RoundedBoxGeometry(0.38, 0.12, 0.08, 2, 0.03), DARK, -0.47, 0.04, 0.22));
    g.add(mesh(new RoundedBoxGeometry(0.12, 0.38, 0.08, 2, 0.03), DARK, -0.47, 0.04, 0.22));
    [[0, 0.13, 0xffc93c], [0.13, 0, 0xff8a6b], [0, -0.13, 0x4dabf7], [-0.13, 0, 0xff8fb1]].forEach(([x, y, c]) =>
      g.add(mesh(new THREE.SphereGeometry(0.078, 18, 12), toy(c), 0.47 + x, 0.04 + y, 0.21))
    );
    [-0.11, 0.11].forEach((x) => g.add(mesh(new RoundedBoxGeometry(0.14, 0.05, 0.04, 2, 0.02), toy(0xe9fff8), x, 0.16, 0.21)));
    g.rotation.x = 0.28;
    return { obj: g, update() {} };
  }

  // EXP-04 이미지 프롬프트 — 그림 액자 + 쓱쓱 움직이는 연필 + 반짝이 (dev.md #101)
  function makePicture() {
    const g = new THREE.Group();
    g.add(mesh(new RoundedBoxGeometry(1.5, 1.24, 0.16, 4, 0.08), toy(0xd65fb9)));
    const art = canvasTex(256, 204, (c, w, h) => {
      const sky = c.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#8fd0ff"); sky.addColorStop(1, "#ffe3f1");
      c.fillStyle = sky; c.fillRect(0, 0, w, h);
      c.fillStyle = "#ffd23c"; c.beginPath(); c.arc(64, 58, 24, 0, 7); c.fill();
      const hill = (color, x, y, r) => { c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
      hill("#7ad6a8", 70, 262, 124); hill("#46b98a", 206, 258, 112);
      c.fillStyle = "#fff"; [[170, 52, 14], [188, 46, 18], [207, 53, 13]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); });
    });
    g.add(mesh(new THREE.PlaneGeometry(1.26, 1.0), new THREE.MeshBasicMaterial({ map: art, toneMapped: false }), 0, 0, 0.085));
    // 연필: 심이 왼쪽 아래를 향한다
    const pen = new THREE.Group();
    pen.add(mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.74, 6), toy(0xffc93c), 0, 0.12, 0));
    pen.add(mesh(new THREE.CylinderGeometry(0.087, 0.087, 0.1, 6), toy(0xff8fb1), 0, 0.54, 0));
    const wood = mesh(new THREE.ConeGeometry(0.085, 0.2, 6), toy(0xffe2b8), 0, -0.35, 0);
    wood.rotation.x = Math.PI;
    pen.add(wood);
    const lead = mesh(new THREE.ConeGeometry(0.032, 0.076, 6), DARK, 0, -0.414, 0);
    lead.rotation.x = Math.PI;
    pen.add(lead);
    pen.rotation.z = -0.62;
    g.add(pen);
    const spark = mesh(new THREE.OctahedronGeometry(0.11), toy(0xffd23c, { emissive: 0xffa000, emissiveIntensity: 0.35 }), -0.72, 0.72, 0.15);
    g.add(spark);
    return {
      obj: g,
      update(t, dt, hot) {
        const k = t * (hot ? 7 : 2.2);
        pen.position.set(0.62 + Math.sin(k) * 0.09, -0.12 + Math.sin(k * 2) * 0.035, 0.3);
        spark.rotation.y = t * 3;
        spark.scale.setScalar(0.6 + Math.abs(Math.sin(t * 2)) * 0.6);
      },
    };
  }

  // EXP-06 연말정산 미리보기 — 계산기 + 위로 톡톡 튀며 도는 금화 (dev.md #69)
  function makeCalc() {
    const g = new THREE.Group();
    const amber = toy(0xffb000);
    g.add(mesh(new RoundedBoxGeometry(1.08, 1.46, 0.34, 4, 0.14), amber));
    // 화면 + 초록 숫자 막대
    g.add(mesh(new RoundedBoxGeometry(0.84, 0.36, 0.06, 2, 0.04), DARK, 0, 0.4, 0.17));
    const glow = new THREE.MeshBasicMaterial({ color: 0x7dffb6 });
    [[-0.22, 0.12], [-0.02, 0.12], [0.18, 0.12], [0.3, 0.06]].forEach(([x, w]) => g.add(mesh(new THREE.BoxGeometry(w, 0.13, 0.02), glow, x, 0.4, 0.205)));
    // 버튼 4줄 × 3칸 (맨 아래 오른쪽은 빨간 = 버튼)
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const last = r === 2 && c === 2;
      g.add(mesh(new RoundedBoxGeometry(0.2, 0.15, 0.07, 2, 0.03), last ? toy(0xe8505b) : WHITE, -0.28 + c * 0.28, 0.0 - r * 0.24, 0.18));
    }
    // 금화
    const coin = new THREE.Group();
    const gold = toy(0xffd23c, { roughness: 0.25, metalness: 0.35 });
    const face = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 40), gold);
    face.rotation.x = Math.PI / 2;
    coin.add(face);
    const rim = mesh(new THREE.TorusGeometry(0.3, 0.035, 12, 48), toy(0xf0a800, { roughness: 0.3, metalness: 0.35 }));
    coin.add(rim);
    // 동전 가운데 ₩ 느낌의 막대 두 개
    [0.05, -0.05].forEach((y) => coin.add(mesh(new THREE.BoxGeometry(0.26, 0.035, 0.1), toy(0xf0a800), 0, y, 0)));
    coin.position.set(0.66, 0.92, 0.3);
    g.add(coin);
    g.rotation.z = -0.08;
    let ang = 0, hop = 0;
    return {
      obj: g,
      update(t, dt, hot) {
        ang += dt * (hot ? 7 : 1.6);
        coin.rotation.y = ang;
        hop = hot ? Math.abs(Math.sin(t * 6)) * 0.22 : Math.abs(Math.sin(t * 1.8)) * 0.08;
        coin.position.y = 0.92 + hop;
      },
    };
  }

  // EXP-07 연구 카드 — 학생증·면허증 모양 (dev.md #84, 예전 현미경 → #83 결과 카드)
  function makeResultCard() {
    const g = new THREE.Group();
    const card = new THREE.Group();
    const F = 0.04; // 앞면 높이
    card.add(mesh(new RoundedBoxGeometry(1.6, 1.04, 0.07, 3, 0.07), WHITE));
    // 위 띠 + 띠 안 글자 줄
    card.add(mesh(new RoundedBoxGeometry(1.6, 0.26, 0.02, 2, 0.01), toy(0x2f7be6), 0, 0.39, F));
    card.add(mesh(new RoundedBoxGeometry(0.62, 0.07, 0.02, 2, 0.01), WHITE, 0.2, 0.39, F + 0.015));
    // 띠 왼쪽 플라스크 로고(작은 원)
    const logo = mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 24), toy(0xffc93c), -0.6, 0.39, F + 0.02);
    logo.rotation.x = Math.PI / 2;
    card.add(logo);
    // 증명사진 칸 + 연구원 얼굴
    card.add(mesh(new RoundedBoxGeometry(0.44, 0.56, 0.02, 2, 0.03), toy(0xd8ebff), -0.5, -0.12, F));
    const face = mesh(new THREE.SphereGeometry(0.12, 20, 16), toy(0xffd9b8), -0.5, -0.05, F + 0.03);
    face.scale.z = 0.4;
    card.add(face);
    card.add(mesh(new RoundedBoxGeometry(0.28, 0.08, 0.04, 2, 0.02), DARK, -0.5, 0.06, F + 0.04));
    card.add(mesh(new RoundedBoxGeometry(0.32, 0.14, 0.03, 2, 0.06), toy(0x2f7be6), -0.5, -0.28, F + 0.02));
    // 이름·정보 줄
    card.add(mesh(new RoundedBoxGeometry(0.62, 0.09, 0.02, 2, 0.012), toy(0x14223d), 0.22, 0.12, F + 0.005));
    [[0.7, -0.04], [0.56, -0.16], [0.64, -0.28]].forEach(([w, y]) =>
      card.add(mesh(new RoundedBoxGeometry(w, 0.05, 0.02, 2, 0.01), toy(0xc9dcf2), -0.09 + w / 2 + 0.01, y, F + 0.003)));
    // 금색 IC칩
    card.add(mesh(new RoundedBoxGeometry(0.2, 0.15, 0.025, 2, 0.02), toy(0xffc93c, { metalness: 0.4, roughness: 0.3 }), 0.6, -0.36, F + 0.008));
    g.add(card);
    // 목걸이 줄 고리
    const clip = mesh(new THREE.TorusGeometry(0.09, 0.025, 10, 24), toy(0x9fb4d4, { metalness: 0.5, roughness: 0.3 }), 0, 0.62, 0);
    g.add(clip);
    // 반짝이
    const spark = mesh(new THREE.OctahedronGeometry(0.08), new THREE.MeshBasicMaterial({ color: 0xffe066 }), 0.72, 0.62, 0.1);
    g.add(spark);
    g.scale.setScalar(1.05);
    g.position.y = -0.12;
    return {
      obj: g,
      update(t) {
        card.rotation.y = Math.sin(t * 0.9) * 0.22;
        card.rotation.z = Math.sin(t * 0.7) * 0.04;
        card.rotation.x = 0.12;
        spark.rotation.y = t * 3;
        spark.scale.setScalar(0.6 + Math.abs(Math.sin(t * 2)) * 0.6);
      },
    };
  }

  const DEFS = [
    { make: makeFlask, color: 0x1d6fdc, s: 0.98, yaw: 0 },
    { make: makeCamera, color: 0xff8fb1, s: 0.95, yaw: -0.25 },
    { make: makeController, color: 0x3cc8a0, s: 1.0, yaw: 0.2 },
    { make: makePicture, color: 0xe07ac6, s: 1.0, yaw: -0.15 },
    { make: makeGem, color: 0x8c7bff, s: 1.0, yaw: 0 },
    { make: makeCalc, color: 0xffb000, s: 0.95, yaw: 0.15 },
    { make: makeResultCard, color: 0x4dabf7, s: 1.08, yaw: -0.12 },
  ];

  const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
  const hitGeo = new THREE.SphereGeometry(1.25, 12, 8);
  const corners = DEFS.map((d, i) => {
    const root = new THREE.Group();
    const ped = pedestal(d.color);
    ped.g.position.y = -1.18;
    root.add(ped.g);
    const holder = new THREE.Group();
    const t = d.make();
    t.obj.scale.multiplyScalar(d.s);
    holder.add(t.obj);
    root.add(holder);
    const hit = mesh(hitGeo, hitMat, 0, -0.15, 0);
    hit.userData.i = i;
    root.add(hit);
    scene.add(root);
    return { root, ped, holder, toy: t, hit, yaw: d.yaw, phase: i * 1.3, hot: 0, spinExtra: 0, jump: -1 };
  });
  const hits = corners.map((c) => c.hit);

  // ---------- 배경 거품 ----------
  const bubbleGeo = new THREE.SphereGeometry(1, 16, 12);
  const bubbleMat = new THREE.MeshPhysicalMaterial({ color: 0xcfe7ff, roughness: 0.1, transparent: true, opacity: 0.55, clearcoat: 1, depthWrite: false });
  const bubbles = Array.from({ length: 34 }, () => {
    const b = new THREE.Mesh(bubbleGeo, bubbleMat);
    b.scale.setScalar(0.04 + Math.random() * 0.1);
    b.userData = { sp: 0.15 + Math.random() * 0.35, ph: Math.random() * 6.28 };
    scene.add(b);
    return b;
  });

  // ---------- 낮/밤 테마 ----------
  let ringBase = 0.35;
  function applyTheme(t) {
    const dark = t === "dark";
    hemi.intensity = dark ? 0.55 : 0.8;
    hemi.groundColor.set(dark ? 0x1a2c50 : 0xd4e3f7);
    keyLight.intensity = dark ? 1.25 : 1.5;
    ringBase = dark ? 0.9 : 0.35; // 밤에는 받침대 고리가 더 빛난다
    corners.forEach((c) => {
      c.ped.topMat.color.set(dark ? 0x23365c : 0xffffff);
      c.ped.rimMat.color.set(dark ? 0x162642 : 0xdfe8f4);
      c.ped.shadow.material.color.set(dark ? 0x000000 : 0xffffff);
    });
    bubbleMat.color.set(dark ? 0x6cb8ff : 0xcfe7ff);
    bubbleMat.opacity = dark ? 0.35 : 0.55;
  }
  applyTheme(document.documentElement.dataset.theme);
  window.addEventListener("wvl-theme", (e) => applyTheme(e.detail));

  // ---------- 배치·카메라 ----------
  // 넓은 화면: 한 줄 지그재그 / 중간: 위 4·아래 3 / 휴대폰: 두 칸씩 세 줄 + 가운데 하나
  const WIDE = [[-8.4, 0.5, 0], [-5.6, -0.5, 0.3], [-2.8, 0.5, -0.2], [0, -0.5, 0.2], [2.8, 0.5, -0.2], [5.6, -0.5, 0.2], [8.4, 0.5, 0]];
  const MID = [[-4.8, 2.05, 0], [-1.6, 2.3, -0.3], [1.6, 2.05, 0], [4.8, 2.3, -0.3], [-3.2, -2.2, 0.15], [0, -1.95, -0.2], [3.2, -2.2, 0.15]];
  const MOBILE = [[-1.78, 6, 0], [1.78, 6, 0], [-1.78, 2, 0], [1.78, 2, 0], [-1.78, -2, 0], [1.78, -2, 0], [0, -6, 0]];
  let camBase = new THREE.Vector3(), lookY = 0, bounds = { x: 6, top: 4, bottom: -4 }, W = 1, H = 1;
  function layout() {
    W = stage.clientWidth; H = stage.clientHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    const vw = window.innerWidth; // 스크롤바까지 포함한 폭 = CSS 의 화면 폭 기준과 같게
    const P = vw < 720 ? MOBILE : vw < 1100 ? MID : WIDE;
    P.forEach((p, i) => corners[i].root.position.set(...p));
    const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
    const halfW = Math.max(...xs.map(Math.abs)) + 1.4;
    const top = Math.max(...ys) + 2.45; // 플라스크 위 물음표(흔들림·점프 포함)가 잘리지 않을 만큼 (dev.md #83)
    const bottom = Math.min(...ys) - 1.25 - (W < 720 ? 1.05 : 0.95) - 0.55; // 이름표 + 안내 문구 자리
    const halfH = (top - bottom) / 2;
    lookY = (top + bottom) / 2;
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const dist = Math.max(halfW / (tan * camera.aspect), halfH / tan) * 1.03;
    camBase.set(0, lookY + dist * 0.13, dist);
    camera.updateProjectionMatrix();
    bounds = { x: halfW + 2, top: top + 1, bottom: bottom - 1 };
    bubbles.forEach((b) => b.position.set((Math.random() * 2 - 1) * bounds.x, bottom + Math.random() * (top - bottom), -1.5 - Math.random() * 4));
  }
  layout();
  window.addEventListener("resize", layout);
  if ("ResizeObserver" in window) new ResizeObserver(layout).observe(stage);

  // ---------- 마우스·터치 ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const mouse = { x: 0, y: 0 };
  let hover = -1, tagHover = -1;
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    mouse.x = ndc.x; mouse.y = ndc.y;
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(hits, false)[0];
    hover = hit ? hit.object.userData.i : -1;
    canvas.style.cursor = hover >= 0 ? "pointer" : "default";
  }
  canvas.addEventListener("pointermove", pick);
  canvas.addEventListener("pointerdown", pick);
  canvas.addEventListener("pointerleave", () => { hover = -1; mouse.x = 0; mouse.y = 0; });
  canvas.addEventListener("click", (e) => { pick(e); if (hover >= 0) goTo(hover); });
  tagEls.forEach((el, i) => {
    el.addEventListener("pointerenter", () => (tagHover = i));
    el.addEventListener("pointerleave", () => (tagHover = -1));
    el.addEventListener("focus", () => (tagHover = i));
    el.addEventListener("blur", () => (tagHover = -1));
  });
  jump = (i) => { corners[i].jump = 0; };

  // ---------- 그리기 ----------
  const clock = new THREE.Clock();
  const v = new THREE.Vector3();
  const TAU = Math.PI * 2;
  let visible = true;
  if ("IntersectionObserver" in window) new IntersectionObserver(([en]) => (visible = en.isIntersecting)).observe(stage);

  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    if (!visible || document.hidden) return;
    const t = clock.elapsedTime;
    const amp = reduce ? 0.2 : 1;

    // 카메라: 마우스 쪽으로 살짝 기운다
    camera.position.set(camBase.x + (reduce ? 0 : mouse.x * 0.7), camBase.y + (reduce ? 0 : mouse.y * 0.4), camBase.z);
    camera.lookAt(0, lookY, 0);

    corners.forEach((c, i) => {
      const isHot = i === hover || i === tagHover;
      c.hot += ((isHot ? 1 : 0) - c.hot) * Math.min(1, dt * 8);
      // 둥실: 기본 흔들림 + 마우스 올리면 살짝 떠오름 + 눌렀을 때 점프
      let y = Math.sin(t * 1.15 + c.phase) * 0.13 * amp + c.hot * 0.18;
      if (c.jump >= 0) {
        c.jump += dt;
        const k = c.jump / 0.5;
        y += Math.sin(Math.min(k, 1) * Math.PI) * 0.6;
        if (k >= 1) c.jump = -1;
      }
      c.holder.position.y = y;
      // 회전: 평소엔 좌우로 살랑, 올리면 한 바퀴씩 돈다
      if (isHot && !reduce) c.spinExtra += dt * 2.6;
      else {
        const target = Math.round(c.spinExtra / TAU) * TAU;
        c.spinExtra += (target - c.spinExtra) * Math.min(1, dt * 3);
      }
      c.holder.rotation.y = c.yaw + Math.sin(t * 0.55 + c.phase) * 0.32 * amp + c.spinExtra;
      c.holder.rotation.z = Math.sin(t * 0.8 + c.phase) * 0.04 * amp;
      const s = 1 + c.hot * 0.1;
      c.holder.scale.setScalar(s);
      // 받침대: 그림자는 높이 뜰수록 작고 옅게, 고리·빛기둥은 올렸을 때 밝게
      const sh = 1 - (y + 0.15) * 0.55;
      c.ped.shadow.scale.setScalar(Math.max(0.5, sh));
      c.ped.shadow.material.opacity = Math.max(0.35, Math.min(1, sh));
      c.ped.ringMat.emissiveIntensity = ringBase + c.hot * 0.9;
      c.ped.beam.material.opacity = c.hot * 0.85;
      c.toy.update(t, dt, isHot);

      // 이름표를 받침대 아래에 붙인다
      v.set(0, -1.38, 0);
      c.root.localToWorld(v);
      v.project(camera);
      const x = (v.x * 0.5 + 0.5) * W, yy = (-v.y * 0.5 + 0.5) * H;
      tagEls[i].style.transform = `translate(${x.toFixed(1)}px, ${yy.toFixed(1)}px) translate(-50%, 0)`;
      tagEls[i].classList.toggle("is-hot", isHot);
    });

    if (!reduce) {
      for (const b of bubbles) {
        b.position.y += b.userData.sp * dt;
        b.position.x += Math.sin(t * 0.8 + b.userData.ph) * 0.003;
        if (b.position.y > bounds.top) b.position.y = bounds.bottom;
      }
    }
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(frame);
}
