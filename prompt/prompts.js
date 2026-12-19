/* 이미지 프롬프트 코너 데이터 (planning/dev.md #101, 기획 planning/프롬프트코너_기획_2026-12-16.md)
 * 시즌 항목을 더할 때는 이 파일만 고친다. 화면 = index.html + prompt.js
 *
 * 항목:
 *   id       주소에 쓰는 이름 (/prompt/#id). 한 번 공개하면 바꾸지 않는다
 *   tab      "photo" 내 사진 바꾸기 · "new" 새 이미지 만들기
 *   open     이 날부터 보임 (없으면 항상) · close 이 날이 지나면 목록 아래 "지난 시즌"으로 내려감 (없으면 계속 위에)
 *   season   카드에 붙는 시즌 이름표 (선택)
 *   example  예시 그림 파일 (예: "img/profile.webp"). 시험(기획서 6번)을 통과한 그림만. 비어 있으면 빈 자리로 나온다
 *   picks    선택 줄. 첫 번째 선택지가 기본값. 선택지 = { v 저장 이름, label 버튼 글자, say 프롬프트에 들어갈 말, also 다른 자리도 함께 채울 때 }
 *            say 는 조사까지 붙여서 쓴다 (고른 말에 따라 "로/으로"가 어긋나지 않게)
 *   text     프롬프트. {줄 이름} 자리에 고른 선택지의 say 가 들어간다
 *   photo    사진이 필요한지: true · false · "줄이름:선택지" (그 선택지를 골랐을 때만)
 *   warn     화면에 적는 주의 글 (선택) · fix 마음에 안 들 때 이어서 보낼 말
 * 넣지 않는 것: 작품·회사·작가 이름, 연예인 이름, 신분증처럼 보이는 것, 유형 코드 네 글자 */
window.WVL_PROMPTS = [
  {
    id: "profile", tab: "photo", emoji: "👔", color: "#4a8ef0", example: "",
    name: "프로필 사진 만들기", desc: "평소 사진을 이력서·회사·SNS용으로",
    picks: [
      { key: "use", label: "어디에 쓸까요?", options: [
        { v: "resume", label: "이력서용", say: "이력서용" },
        { v: "work", label: "회사 프로필용", say: "회사 소개용" },
        { v: "sns", label: "SNS용", say: "SNS용" },
      ] },
      { key: "wear", label: "옷", options: [
        { v: "suit", label: "검은 정장", say: "검은 정장" },
        { v: "shirt", label: "흰 셔츠", say: "흰 셔츠" },
        { v: "knit", label: "니트", say: "차분한 색의 니트" },
      ] },
      { key: "bg", label: "배경", options: [
        { v: "gray", label: "밝은 회색", say: "밝은 회색 단색으로" },
        { v: "sky", label: "하늘색", say: "연한 하늘색 단색으로" },
        { v: "window", label: "햇살 드는 창가", say: "햇살이 드는 창가로" },
      ] },
    ],
    text: "첨부한 사진 속 인물로 {use} 프로필 사진을 만들어 줘. 얼굴 생김새, 나이, 피부 특징은 원본과 똑같이 유지해 줘. 옷은 {wear}, 배경은 {bg} 하고, 정면을 바라보는 가슴 위 구도로 해 줘. 스튜디오에서 찍은 것처럼 조명은 부드럽게, 피부 보정은 자연스럽게 해 줘. 세로 3:4 비율.",
    photo: true,
    warn: "여권·주민등록증 같은 공식 신분증에는 쓰지 마세요.",
    fix: ["얼굴은 원본 사진과 똑같이 유지해 줘.", "피부 보정을 줄이고 원래 피부결을 살려 줘.", "어깨선까지 보이게 조금 더 멀리서 찍은 구도로 바꿔 줘."],
  },
  {
    id: "christmas", tab: "photo", emoji: "🎄", color: "#1f9d62", example: "",
    season: "크리스마스", open: "2026-12-16", close: "2026-12-31",
    name: "크리스마스·연말 사진", desc: "내 사진을 트리와 전구 불빛 속으로",
    picks: [
      { key: "place", label: "장소", options: [
        { v: "tree", label: "트리가 있는 거실", say: "크리스마스트리가 있는 거실" },
        { v: "snow", label: "눈 내리는 거리", say: "눈 내리는 밤거리" },
        { v: "market", label: "크리스마스 마켓", say: "작은 가게가 늘어선 크리스마스 마켓" },
      ] },
      { key: "wear", label: "옷", options: [
        { v: "knit", label: "빨간 니트", say: "옷은 빨간 니트로 하고" },
        { v: "coat", label: "흰 코트와 목도리", say: "옷은 흰 코트와 목도리로 하고" },
        { v: "same", label: "원래 옷 그대로", say: "옷은 원본 사진과 똑같이 두고" },
      ] },
      { key: "mood", label: "느낌", options: [
        { v: "film", label: "필름 사진", say: "필름 카메라로 찍은 사진처럼" },
        { v: "instant", label: "즉석 사진", say: "흰 테두리가 있는 즉석 사진처럼" },
        { v: "clear", label: "또렷한 사진", say: "새 카메라로 찍은 것처럼 또렷하게" },
      ] },
    ],
    text: "첨부한 사진 속 인물이 {place}에 있는 모습으로 바꿔 줘. 얼굴과 머리 모양은 원본과 똑같이 유지해 줘. {wear}, 따뜻한 전구 불빛이 은은하게 비치게 해 줘. 전체 느낌은 {mood} 해 줘. 세로 4:5 비율.",
    photo: true,
    fix: ["얼굴은 원본 사진과 똑같이 유지해 줘.", "장식을 줄이고 인물이 더 잘 보이게 해 줘.", "전체를 조금 더 밝게 해 줘."],
  },
  {
    id: "character", tab: "photo", emoji: "🧸", color: "#e2703a", example: "",
    name: "캐릭터로 바꾸기", desc: "내 특징을 살린 귀여운 캐릭터로",
    picks: [
      { key: "style", label: "그림체", options: [
        { v: "toy", label: "동글동글 3D 인형", say: "동글동글한 3D 인형" },
        { v: "pencil", label: "색연필 그림책", say: "색연필로 그린 그림책" },
        { v: "pixel", label: "도트 그림", say: "옛날 게임 같은 도트 그림" },
      ] },
      { key: "size", label: "크기", options: [
        { v: "full", label: "온몸", say: "온몸이 다 보이게" },
        { v: "face", label: "얼굴만", say: "얼굴만 크게 보이게" },
      ] },
      { key: "bg", label: "배경", options: [
        { v: "plain", label: "단색", say: "배경은 연한 단색으로 해 줘" },
        { v: "sticker", label: "투명 배경 스티커", say: "배경이 투명한 스티커로 만들고 둘레에 하얀 테두리를 넣어 줘" },
      ] },
    ],
    text: "첨부한 사진 속 인물을 {style} 느낌의 귀여운 캐릭터로 그려 줘. 머리 모양, 안경, 옷 색깔 같은 특징은 알아볼 수 있게 살려 줘. {size} 하고 {bg}. 기존 만화나 영화의 캐릭터와 비슷하지 않은 새로운 디자인으로 해 줘. 정사각형.",
    photo: true,
    fix: ["머리 모양과 안경을 원본 사진과 더 비슷하게 해 줘.", "표정을 더 밝게 웃는 모습으로 바꿔 줘.", "배경을 없애고 캐릭터만 남겨 줘."],
  },
  {
    id: "newyear", tab: "new", emoji: "🐑", color: "#d9468f", example: "",
    season: "새해", open: "2026-12-16", close: "2027-02-09",
    name: "새해 카드 만들기", desc: "2027년 양띠 해 인사 카드",
    picks: [
      { key: "hero", label: "주인공", options: [
        { v: "lamb", label: "아기 양", say: "아기 양이고" },
        { v: "sunrise", label: "해돋이", say: "바다 위로 떠오르는 해돋이고" },
        { v: "pouch", label: "복주머니", say: "알록달록한 복주머니고" },
      ] },
      { key: "style", label: "그림체", options: [
        { v: "water", label: "수채화", say: "수채화로" },
        { v: "paper", label: "종이 오리기", say: "색종이를 오려 붙인 느낌으로" },
        { v: "d3", label: "3D", say: "말랑한 3D 느낌으로" },
      ] },
      { key: "words", label: "문구", options: [
        { v: "bok", label: "새해 복 많이 받으세요", say: "카드 가운데에 \"새해 복 많이 받으세요\"라는 한글을 또박또박 정확하게 넣어 줘. 다른 글자는 넣지 마" },
        { v: "again", label: "2027년도 잘 부탁해요", say: "카드 가운데에 \"2027년도 잘 부탁해요\"라는 한글을 또박또박 정확하게 넣어 줘. 다른 글자는 넣지 마" },
        { v: "none", label: "글자 없이", say: "글자는 하나도 넣지 마" },
      ] },
    ],
    text: "2027년 새해 인사 카드를 그려 줘. 주인공은 {hero} 그림체는 {style} 해 줘. {words}. 여백을 넉넉히 두고 밝고 따뜻한 색으로 해 줘. 세로 4:5 비율.",
    photo: false,
    fix: ["글자를 빼고 그림만 다시 그려 줘.", "한글 글자를 하나씩 확인해서 틀린 글자를 고쳐 줘.", "가운데 여백을 더 넓게 해 줘."],
  },
  {
    id: "wallpaper", tab: "new", emoji: "🌌", color: "#6a5ae0", example: "",
    name: "폰 배경화면 만들기", desc: "시계가 잘 보이는 세로 배경",
    picks: [
      { key: "view", label: "풍경", options: [
        { v: "snow", label: "눈 덮인 마을", say: "눈 덮인 마을" },
        { v: "star", label: "밤하늘과 은하수", say: "은하수가 흐르는 밤하늘" },
        { v: "sea", label: "노을 진 바다", say: "노을 진 바다" },
      ] },
      { key: "tone", label: "색", options: [
        { v: "pastel", label: "파스텔", say: "파스텔 톤으로" },
        { v: "navy", label: "짙은 남색", say: "짙은 남색 톤으로" },
        { v: "mono", label: "흑백", say: "흑백으로" },
      ] },
      { key: "style", label: "그림체", options: [
        { v: "illust", label: "일러스트", say: "일러스트로 그리고" },
        { v: "photo", label: "실제 사진", say: "실제로 찍은 사진처럼 만들고" },
      ] },
    ],
    text: "스마트폰 배경화면을 만들어 줘. {view} 풍경을 {style}, 전체 색은 {tone} 해 줘. 위쪽 3분의 1은 시계가 잘 보이게 단순하게 비워 줘. 글자와 사람은 넣지 마. 세로 9:16 비율.",
    photo: false,
    fix: ["위쪽을 더 단순하게 비워 줘.", "세로로 더 긴 9:16 비율로 다시 만들어 줘.", "색을 조금 더 차분하게 해 줘."],
  },
  {
    // 조선시대 직업 테스트 결과 화면의 "내 결과를 캐릭터로 그리기"에서 job 이 채워져 들어온다 (/prompt/?job=uiwon#joseon)
    id: "joseon", tab: "new", emoji: "📜", color: "#a8743a", example: "",
    name: "조선시대 직업 캐릭터", desc: "테스트에서 나온 내 직업을 그림으로",
    from: { label: "조선시대 직업 테스트 하러 가기", href: "../tests/joseon-job/index.html" },
    picks: [
      { key: "job", label: "직업", options: [
        { v: "uiwon", label: "약방 의원", say: "마을 사람을 살피는 약방 의원", also: { prop: "작은 서랍이 많은 약재장 앞에 서 있는" } },
        { v: "sagwan", label: "사관", say: "하루도 빠짐없이 기록하는 사관", also: { prop: "붓과 두루마리를 들고 있는" } },
        { v: "pungmul", label: "풍물패", say: "장터를 들썩이게 하는 풍물패", also: { prop: "장구를 메고 신나게 치는" } },
        { v: "bobusang", label: "보부상", say: "전국 장터를 누비는 보부상", also: { prop: "큰 봇짐을 지고 지팡이를 짚은" } },
        { v: "cheonmun", label: "천문관", say: "밤하늘을 기록하는 천문관", also: { prop: "별자리 그림을 펼쳐 들고 있는" } },
        { v: "balmyeong", label: "발명가", say: "신기한 물건을 궁리하는 발명가", also: { prop: "나무 톱니바퀴로 만든 장치를 들고 있는" } },
        { v: "dopyeonsu", label: "도편수", say: "한옥을 통째로 설계하는 도편수", also: { prop: "집 설계 그림과 나무 자를 들고 있는" } },
        { v: "jeongisu", label: "전기수", say: "장터에서 이야기책을 읽어 주는 전기수", also: { prop: "이야기책과 부채를 들고 있는" } },
        { v: "somokjang", label: "소목장", say: "말없이 가구를 짜는 소목장", also: { prop: "대패를 들고 나무 장롱 옆에 서 있는" } },
        { v: "jumak", label: "주막 주인", say: "나그네가 쉬어 가는 주막의 주인", also: { prop: "김이 나는 국밥을 쟁반에 받쳐 든" } },
        { v: "hwawon", label: "화원", say: "산과 강을 화폭에 담는 화원", also: { prop: "붓을 들고 산수화 앞에 서 있는" } },
        { v: "haengsu", label: "상단 행수", say: "큰 상단을 이끄는 행수", also: { prop: "짐을 실은 말의 고삐를 잡고 있는" } },
        { v: "dogong", label: "도공", say: "흙을 빚어 그릇을 만드는 도공", also: { prop: "갓 구운 백자 항아리를 안고 있는" } },
        { v: "hunjang", label: "서당 훈장", say: "원칙대로 가르치는 서당 훈장", also: { prop: "책을 펼쳐 들고 낮은 책상 옆에 서 있는" } },
        { v: "yeokgwan", label: "역관", say: "낯선 나라 말을 익히는 역관", also: { prop: "외국 책 여러 권을 안고 있는" } },
        { v: "suksu", label: "잔칫집 숙수", say: "마을 잔치 음식을 만드는 숙수", also: { prop: "큰 가마솥 옆에서 국자를 든" } },
      ] },
      { key: "style", label: "그림체", options: [
        { v: "toy", label: "3D 인형", say: "동글동글한 3D 인형" },
        { v: "ink", label: "수묵 담채화", say: "옅은 색을 입힌 수묵화" },
        { v: "book", label: "그림책", say: "따뜻한 그림책" },
      ] },
      { key: "who", label: "얼굴", options: [
        { v: "only", label: "캐릭터만", say: "" },
        { v: "me", label: "내 얼굴 넣기", say: "첨부한 사진 속 인물의 얼굴과 머리 특징을 살려서 " },
      ] },
    ],
    text: "{who}조선시대 {job} 캐릭터를 {style} 느낌으로 그려 줘. 시대에 맞는 한복을 입고 {prop} 온몸 모습으로 해 줘. 표정은 다정하게, 배경은 단순하게 해 줘. 글자는 넣지 마. 세로 4:5 비율.",
    photo: "who:me",
    fix: ["조선시대에 맞는 옷과 소품으로 다시 그려 줘.", "손에 든 소품이 더 잘 보이게 해 줘.", "배경을 더 단순하게 해 줘."],
  },
];
