/* ====================================================================
   Outfit Log — 스크립트 파일 구성 (읽는 순서대로 실행됨)
   core.js   기본 설정·상태, 공통 도구(날짜·포맷·사진·알림·포커스·모달)
   store.js  데이터 형식·변환, 저장소(기록=localStorage, 사진=IndexedDB), 합치기, 자동 백업, 상태 표시
   closet.js 계산, 옷장, 일괄 도구, 편집창, 상품 링크
   log.js    기록 탭(착용 캘린더·코디 세트·세탁)
   stats.js  통계   shop.js  쇼핑 탭(위시·주문)   home.js  홈·잡생각
   app.js    백업·설정 창, 테마, 탭, 시작
   ==================================================================== */

/* ---------- 기본 설정 ---------- */
const DAY_MS = 864e5; // 하루(밀리초)
const IDLE_DAYS = 90; // 이만큼 안 입으면 "오래 쉬는 중"
const BACKUP_REMIND_DAYS = 7; // 마지막 백업 후 이만큼 지나면 알림
const TOAST_MS = 2600;
const TOAST_UNDO_MS = 7000; // 되돌리기 버튼이 있을 때는 더 오래 표시
const SEARCH_DELAY_MS = 150; // 검색어 입력이 멈춘 뒤 목록을 다시 그리기까지
const THUMB_PX = 360; // 옷 사진 긴 변
const LOOK_PX = 720; // 코디 사진 긴 변
const BAR_MAX_PX = 120; // 표 안 막대의 최대 길이
const MEMO_PREVIEW = 80; // 위시 카드에 보여 줄 메모 글자 수
const NO_WRITE_MSG = "이 화면에서는 저장 권한이 없습니다.";
const BAD_PHOTO_MSG = "이 사진은 읽을 수 없습니다. JPG나 PNG로 다시 시도해 주세요.";

const CATS = [
  { k: "top", n: "상의", c: "--c-top" },
  { k: "bottom", n: "하의", c: "--c-bottom" },
  { k: "outer", n: "아우터", c: "--c-outer" },
  { k: "shoes", n: "신발", c: "--c-shoes" },
  { k: "bag", n: "가방", c: "--c-bag" },
  { k: "acc", n: "액세서리", c: "--c-acc" },
  { k: "etc", n: "기타", c: "--c-etc" },
  { k: "none", n: "미분류", c: "--line" },
];
const CAT = Object.fromEntries(CATS.map((c) => [c.k, c]));
const catOf = (k) => CAT[k] || CAT.none;
const SLOT_ORDER = ["outer", "top", "bottom", "shoes", "bag", "acc", "etc", "none"]; // 홈 화면 표시 순서
const WASH_M = [
  { k: "water", n: "물세탁" },
  { k: "hand", n: "손세탁" },
  { k: "dry", n: "드라이" },
  { k: "etc", n: "기타" },
];
const WASH_N = Object.fromEntries(WASH_M.map((x) => [x.k, x.n]));

const $id = (id) => document.getElementById(id);
const getLS = (k, def) => {
  try {
    const v = localStorage.getItem(k);
    return v == null ? def : v;
  } catch (e) {
    return def;
  }
};
const setLS = (k, v) => {
  try {
    localStorage.setItem(k, v);
  } catch (e) {}
};

/* ---------- 날짜 ---------- */
function ymd(d) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function parse(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function startOfMonth(d) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}
function startOfWeek(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - x.getDay());
  return x;
}
function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
const DOW = ["일", "월", "화", "수", "목", "금", "토"];
const todayStr = () => ymd(new Date());
const kdate = (d) => `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})`;
const daysSince = (s) => Math.round((parse(todayStr()) - parse(s)) / DAY_MS);
const agoText = (s) => {
  const n = daysSince(s);
  return n <= 0 ? "오늘" : n + "일 전";
};

/* ---------- 화면 상태 ---------- */
// 가끔만 세탁하는 분류 (세탁 알림과 기본 목록에서 빠짐). 세탁 탭에서 바꿀 수 있고 이 기기에 기억됨
const WASH_RARE_DEFAULT = ["shoes", "bag", "acc", "etc", "none"];
function loadWashRare() {
  try {
    const saved = JSON.parse(getLS("wardrobe-washrare", "null"));
    if (Array.isArray(saved)) return new Set(saved.filter((k) => CAT[k]));
  } catch (e) {}
  return new Set(WASH_RARE_DEFAULT);
}
const S = {
  // 공통
  tab: "home",
  loaded: false, // 저장소에서 첫 데이터를 받았는지
  readOnly: false,
  // 데이터 (저장소에서 받아 옴)
  clothes: {}, // 옷 id → 옷 정보
  wears: {}, // 날짜 → 입은 옷 id 목록
  washes: {}, // 날짜 → [{id, m(세탁 방법)}]
  looks: {}, // 날짜 → 코디 사진
  notes: {},
  wishes: {},
  orders: {}, // 배송 중인 주문과 반품 내역
  // (코디 세트는 아래 sets)
  principle: "",
  budget: 0, // 월 예산 (0이면 미설정)
  links: [], // 홈 화면의 쇼핑몰 바로가기 [{name, url}]
  hiddenShops: [], // 자동으로 찾은 쇼핑몰 중 숨긴 곳 (도메인)
  linkEdit: false, // 바로가기 추가·편집 칸 열림
  // 옷장
  homeMode: "home", // home=홈, notes=잡생각 전체
  shopMode: getLS("wardrobe-shopmode", getLS("wardrobe-cmode", "") === "order" ? "order" : "wish"), // 쇼핑 탭: wish=위시, order=주문
  logMode: getLS("wardrobe-logmode", "cal"), // 기록 탭: cal=착용 캘린더, wash=세탁
  sets: {}, // 코디 세트 id → {name, items}
  fetchOn: getLS("wardrobe-fetch", "on") !== "off", // 상품 링크로 정보 불러오기 (외부 중계 서비스 사용)
  season: "all", // 옷장 계절 필터 (all | spring… | none=미입력)
  q: "", // 검색어
  filter: "all", // 분류
  brands: new Set(), // 골라 볼 브랜드들 (비어 있으면 전체)
  brandOpen: false, // 브랜드 고르는 칸 열림
  own: "own", // own=보유 중, sold=판매완료, all=전체
  sort: "recent",
  target: Number(getLS("wardrobe-target", "10000")), // 본전 기준 1회당 가격 (0이면 끄기)
  // 위시
  wishQ: "",
  wFilter: "all",
  wSort: "recent",
  ripen: Number(getLS("wardrobe-ripen", "14")) || 14, // 숙성 기간(일)
  // 주문
  returnDays: Number(getLS("wardrobe-returndays", "7")) || 7, // 반품 기한 (도착 후 며칠)
  // 캘린더
  calMonth: startOfMonth(new Date()),
  sel: todayStr(), // 선택한 날짜
  pickQ: "",
  pickCat: "all", // 입은 옷 고를 때 볼 분류
  // 세탁
  washSel: todayStr(), // 기록할 날짜
  washM: getLS("wardrobe-washm", "water"), // 세탁 방법
  washTh: Number(getLS("wardrobe-washth", "3")) || 3, // 세탁 후 이만큼 입으면 알림
  washQ: "",
  washRare: loadWashRare(), // 가끔만 세탁하는 분류
  washRarePicks: false, // 세탁 기록에서 가끔 세탁하는 품목도 펼쳐 보기
  washRareOpen: false, // 가끔 세탁하는 품목의 현황 표 펼침
  // 통계
  statMode: getLS("wardrobe-smode", "wear"), // wear=착용, spend=지출
  sView: getLS("wardrobe-sview", "split"), // split=분류별, all=전체 순위, 그 외=분류 하나
  period: "month", // week | month | all
  anchor: new Date(), // 보고 있는 주·월의 기준 날짜
  spYear: null,
  spMonth: null, // 선택한 달 (0~11)
  spCat: "all",
  budEdit: false, // 월 예산 입력칸 열림
  budFocus: false,
  // 잡생각
  noteEdit: null, // 수정 중인 글 id
  noteDraft: null,
  noteDel: null, // 삭제 확인 중인 글 id
  noteOpen: new Set(), // 펼친 글
  prOpen: false, // 철학 펼침
};
let store = null;

/* ---------- 포맷 ---------- */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const digits = (s) => String(s ?? "").replace(/[^\d]/g, ""); // 숫자만 남기기
const shortDate = (s) =>
  esc(
    String(s || "")
      .slice(2)
      .replace(/-/g, "."),
  );
const won = (n) => ((n || n === 0) && n !== "" ? "₩" + Number(n).toLocaleString("ko-KR") : "–");
const man = (n) => {
  if (!n) return "0";
  if (n >= 10000) {
    const v = n / 10000;
    return (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10) + "만";
  }
  return n.toLocaleString("ko-KR");
};
const scoreMarks = (cls, label, mark, r) => {
  r = Math.max(0, Math.min(5, Number(r) || 0));
  return `<span class="${cls}" role="img" aria-label="${label} ${r}점">${mark.repeat(r)}<span class="off">${mark.repeat(5 - r)}</span></span>`;
};
const stars = (r) => scoreMarks("stars", "별점", "★", r);
const want = (r) => scoreMarks("want", "갖고 싶은 정도", "♥", r);
const catTag = (k) => {
  const c = catOf(k);
  return `<span class="cat" style="--cc:var(${c.c})"><i></i>${c.n}</span>`;
};
const subLine = (...parts) => parts.filter(Boolean).map(esc).join(" · ");
const safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? u : "");
const newId = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const byName = (a, b) => String(a.name).localeCompare(b.name, "ko");
const sum = (list, pick) => list.reduce((a, x) => a + (Number(pick(x)) || 0), 0);
function debounce(fn, ms) {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
}
const options = (pairs, cur) =>
  pairs.map(([k, n]) => `<option value="${esc(k)}" ${String(cur) === String(k) ? "selected" : ""}>${esc(n)}</option>`).join("");

/* ---------- 사진 ----------
   사진은 data URL(글자) 형태로 보관한다. 길어서 매번 검사하거나 HTML에 통째로 넣으면 느리므로
   (1) 검사는 사진당 한 번만 하고 (2) 화면에는 짧은 Blob 주소로 바꿔서 넣는다. */
const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const photoCache = new Map(); // 검사를 통과한 사진 → 화면용 Blob 주소 (아직 안 만들었으면 "")
let blobOK = false; // 이 환경에서 Blob 주소 이미지를 쓸 수 있는지 (시작할 때 확인)

function safePhoto(p) {
  if (!p || typeof p !== "string") return "";
  if (photoCache.has(p)) return p;
  if (!PHOTO_RE.test(p)) return "";
  photoCache.set(p, "");
  return p;
}
function dataUrlToBlob(p) {
  const bin = atob(p.slice(p.indexOf(",") + 1));
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return new Blob([buf], { type: p.slice(5, p.indexOf(";")) });
}
function photoSrc(p) {
  p = safePhoto(p);
  if (!p || !blobOK) return p;
  let u = photoCache.get(p);
  if (!u) {
    try {
      u = URL.createObjectURL(dataUrlToBlob(p));
    } catch (e) {
      return p;
    }
    photoCache.set(p, u);
  }
  return u;
}
function sweepPhotos() {
  // 더 이상 쓰지 않는 사진의 Blob 주소를 정리
  const live = new Set(Object.values(S.looks));
  for (const v of Object.values(S.clothes)) if (v.photo) live.add(v.photo);
  for (const v of Object.values(S.wishes)) if (v.photo) live.add(v.photo);
  for (const v of Object.values(S.orders)) if (v.photo) live.add(v.photo);
  for (const [p, u] of photoCache) {
    if (live.has(p)) continue;
    if (u) URL.revokeObjectURL(u);
    photoCache.delete(p);
  }
}
// 사진 압축 (긴 변 max px, JPEG)
function compressImage(file, max = THUMB_PX, quality = 0.72) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      res(c.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      rej(new Error("image"));
    };
    img.src = url;
  });
}

/* ---------- 알림(토스트) ---------- */
let toastTimer;
// undo: 넘기면 "되돌리기" 버튼이 함께 나옴
function toast(msg, undo) {
  const t = $id("toast");
  t.textContent = msg; // 내용이 바뀌면 스크린리더가 읽어 줌
  if (undo) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "toast-undo";
    b.textContent = "되돌리기";
    b.onclick = () => {
      t.textContent = "";
      undo();
    };
    t.appendChild(b);
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.textContent = ""), undo ? TOAST_UNDO_MS : TOAST_MS);
}
function canWrite() {
  if (!S.readOnly) return true;
  toast(NO_WRITE_MSG);
  return false;
}
// 입력칸에 오류 표시 + 포커스 + 안내
function fieldError(input, msg) {
  input.setAttribute("aria-invalid", "true");
  input.addEventListener("input", () => input.removeAttribute("aria-invalid"), { once: true });
  input.focus();
  toast(msg);
}

/* ---------- 포커스 유지 ----------
   화면을 다시 그리면 누른 버튼이 새 요소로 바뀌어 키보드 포커스가 사라진다.
   다시 그리기 전에 "어느 요소였는지"(id·data-* 로 만든 선택자)를 적어 두었다가 되찾아 준다. */
function focusKey(el) {
  if (!el || el === document.body || !el.isConnected) return null;
  const hasData = (n) => [...n.attributes].some((a) => a.name.startsWith("data-"));
  if (!el.id && !hasData(el)) return null; // 요소 자신을 가리킬 단서가 없으면 되찾을 수 없음
  const parts = [];
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    if (n.id) {
      parts.unshift("#" + CSS.escape(n.id));
      break;
    }
    const data = [...n.attributes]
      .filter((a) => a.name.startsWith("data-"))
      .map((a) => `[${a.name}="${a.value.replace(/["\\]/g, "\\$&")}"]`)
      .join("");
    if (data) parts.unshift(n.tagName.toLowerCase() + data);
  }
  const key = parts.join(" ");
  return /[#[]/.test(key) ? key : null;
}
function focusByKey(key, caret) {
  const el = key && document.querySelector(key);
  if (!el) return;
  el.focus({ preventScroll: true });
  if (caret != null) {
    try {
      el.setSelectionRange(caret, caret);
    } catch (e) {}
  }
}
function keepFocus(render) {
  return function (...args) {
    const before = document.activeElement;
    const key = focusKey(before);
    let caret = null;
    try {
      caret = key ? before.selectionStart : null;
    } catch (e) {}
    const out = render.apply(this, args);
    const now = document.activeElement;
    if (key && !before.isConnected && (!now || now === document.body)) focusByKey(key, caret);
    return out;
  };
}

/* ---------- 이벤트 위임 ----------
   화면(섹션)마다 리스너를 한 번만 달고, 요소에 적힌 이름으로 할 일을 찾는다.
   data-act="이름" → 클릭, data-chg → 값 변경, data-inp → 입력 중, data-sub → 폼 제출 */
function delegate(root, handlers) {
  const run = (attr, e) => {
    const t = e.target.closest(`[data-${attr}]`);
    const fn = t && root.contains(t) && handlers[t.dataset[attr]];
    if (fn) fn(t, e);
  };
  root.addEventListener("click", (e) => run("act", e));
  root.addEventListener("change", (e) => run("chg", e));
  root.addEventListener("input", (e) => run("inp", e));
  root.addEventListener("submit", (e) => {
    e.preventDefault();
    run("sub", e);
  });
  root.addEventListener("keydown", (e) => {
    // 검색칸에서 Esc: 검색어 지우기
    const t = e.target;
    if (e.key === "Escape" && t.type === "search" && t.value) {
      e.stopPropagation();
      t.value = "";
      t.dispatchEvent(new Event("input", { bubbles: true }));
    }
  });
}

/* ---------- 검색칸 (옷장·위시·캘린더·세탁 공통) ---------- */
const SEARCH_ICON = `<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M13 13l4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/></svg>`;
// name: 입력 처리 함수 이름(data-inp)이자 입력칸 id
const searchBox = (name, label, placeholder, value = "") => `<div class="search">${SEARCH_ICON}
  <input id="${name}" data-inp="${name}" type="search" placeholder="${esc(placeholder)}" autocomplete="off" aria-label="${esc(label)}" value="${esc(value)}">
  <button type="button" data-act="clearQ" aria-label="검색어 지우기" ${value ? "" : "hidden"}>×</button>
</div>`;
// 검색어가 바뀌면: 값 저장 → 지우기 버튼 표시 → 목록 다시 그리기
const onSearch = (save, render) => (inp) => {
  save(inp.value);
  inp.nextElementSibling.hidden = !inp.value;
  render();
};
const clearQ = (btn) => {
  const inp = btn.parentElement.querySelector("input");
  inp.value = "";
  inp.dispatchEvent(new Event("input", { bubbles: true }));
  inp.focus();
};

/* ---------- 모달 (열기·닫기·포커스 가두기·작성 중 닫기 확인) ---------- */
const modalRoot = $id("modal-root");
const appRoot = $id("app");
const coarse = window.matchMedia && matchMedia("(pointer:coarse)").matches; // 터치 기기
const reduceMotion = window.matchMedia && matchMedia("(prefers-reduced-motion:reduce)").matches;
let modalReturn = null; // 모달을 연 버튼 (닫을 때 포커스를 돌려줄 곳)
let modalDirty = false; // 모달에서 무언가 고쳤는지
const modalOpen = () => modalRoot.childElementCount > 0;
const markDirty = () => (modalDirty = true);
modalRoot.addEventListener("input", markDirty);
modalRoot.addEventListener("change", markDirty);

// html: <form class="modal"> 또는 <div class="modal"> (제목은 <h2 id="modal-title">)
// focusSel: 열자마자 포커스를 둘 곳. 터치 기기에서는 키보드가 튀어나오지 않게 제목에 둠
function openModal(html, focusSel) {
  if (!modalOpen()) modalReturn = focusKey(document.activeElement);
  modalRoot.innerHTML = `<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="modal-title">${html}</div>`;
  modalDirty = false;
  appRoot.inert = true; // 뒤 화면은 포커스·클릭 불가
  const title = modalRoot.querySelector("#modal-title");
  title.tabIndex = -1;
  ((!coarse && focusSel && modalRoot.querySelector(focusSel)) || title).focus();
  return modalRoot;
}
function closeModal() {
  modalRoot.innerHTML = "";
  modalDirty = false;
  appRoot.inert = false;
  refresh();
  const key = modalReturn;
  modalReturn = null;
  focusByKey(key);
}
function askClose() {
  // 작성 중에 Esc를 누르면 바로 닫지 않고 확인
  const m = modalRoot.querySelector(".modal");
  m.insertAdjacentHTML(
    "beforeend",
    `<div class="confirm" id="close-ask" role="alert">작성 중인 내용이 있습니다. 저장하지 않고 닫을까요?
      <button type="button" class="btn small" id="close-no">계속 작성</button>
      <button type="button" class="btn danger small" id="close-yes">닫기</button></div>`,
  );
  m.querySelector("#close-no").onclick = () => m.querySelector("#close-ask").remove();
  m.querySelector("#close-yes").onclick = closeModal;
  m.querySelector("#close-no").focus();
}

/* ---------- 사진 크게 보기 ----------
   사진을 누르면 화면에 맞춰 크게 보여 주고, 한 번 더 누르면(또는 [확대]) 더 크게 확대해 끌어서 볼 수 있다. */
const ZOOM_SCALE = 2.5; // [확대] 배율 (화면에 맞춘 크기 기준)
const FIT_UPSCALE_MAX = 2; // 작은 사진을 화면에 맞출 때 원본의 몇 배까지 키울지 (너무 흐려지지 않게)
// 누르면 크게 볼 수 있는 사진. name: 무엇의 사진인지 (스크린리더 안내·사진 아래 설명에 쓰임)
const zoomImg = (src, name, imgAttrs = "", btnClass = "") =>
  `<button type="button" class="zoom-btn ${btnClass}" data-act="zoom" data-cap="${esc(name)}" aria-label="${esc(name)} 사진 크게 보기"><img src="${src}" alt="" ${imgAttrs}></button>`;
let viewerReturn = null;
function openViewer(src, opener, caption = "") {
  const v = document.createElement("div");
  v.className = "viewer";
  v.setAttribute("role", "dialog");
  v.setAttribute("aria-modal", "true");
  v.setAttribute("aria-label", `${caption} 사진 크게 보기`.trim());
  v.innerHTML = `<div class="viewer-stage" tabindex="0" aria-label="사진. 확대하면 방향키로 움직여 볼 수 있습니다"><img src="${esc(src)}" alt="${esc(caption || "사진")}"></div>
    ${caption ? `<p class="viewer-cap">${esc(caption)}</p>` : ""}
    <div class="viewer-tools">
      <button type="button" class="viewer-btn" data-v="zoom" aria-pressed="false">＋ 확대</button>
      <button type="button" class="viewer-btn" data-v="close" aria-label="닫기">×</button>
    </div>`;
  const stage = v.querySelector(".viewer-stage");
  const img = stage.querySelector("img");
  const zoomBtn = v.querySelector('[data-v="zoom"]');
  // 크기 정하기. at: 누른 지점(사진 안에서의 비율) — 확대했을 때 그 지점이 화면 가운데에 오도록 함
  const setZoom = (on, at = { x: 0.5, y: 0.5 }) => {
    if (!img.naturalWidth) return;
    const pad = 32;
    const fit = Math.min((stage.clientWidth - pad) / img.naturalWidth, (stage.clientHeight - pad) / img.naturalHeight, FIT_UPSCALE_MAX);
    const scale = fit * (on ? ZOOM_SCALE : 1);
    const w = Math.round(img.naturalWidth * scale);
    const h = Math.round(img.naturalHeight * scale);
    img.style.width = w + "px";
    img.style.height = h + "px";
    v.classList.toggle("zoomed", on);
    zoomBtn.setAttribute("aria-pressed", on);
    zoomBtn.textContent = on ? "－ 원래 크기" : "＋ 확대";
    stage.scrollLeft = on ? w * at.x - stage.clientWidth / 2 : 0;
    stage.scrollTop = on ? h * at.y - stage.clientHeight / 2 : 0;
  };
  const relayout = () => setZoom(v.classList.contains("zoomed"));
  img.onload = relayout;
  window.addEventListener("resize", relayout);
  v.cleanup = () => window.removeEventListener("resize", relayout);
  v.onclick = (e) => {
    const btn = e.target.closest("[data-v]");
    const zoomed = v.classList.contains("zoomed");
    if (btn) return btn.dataset.v === "close" ? closeViewer() : setZoom(!zoomed);
    if (e.target !== img) return closeViewer(); // 사진 바깥을 누르면 닫기
    const r = img.getBoundingClientRect();
    setZoom(!zoomed, { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height });
  };
  document.body.appendChild(v);
  relayout();
  viewerReturn = focusKey(opener);
  appRoot.inert = true;
  v.querySelector('[data-v="close"]').focus();
}
function closeViewer() {
  const v = document.querySelector(".viewer");
  if (!v) return;
  v.cleanup();
  v.remove();
  appRoot.inert = modalOpen();
  focusByKey(viewerReturn);
}
// 화면 어디에 있든(카드·편집창·홈) 확대 가능한 사진을 누르면 크게 보기
document.addEventListener("click", (e) => {
  const btn = e.target.closest('[data-act="zoom"]');
  if (btn) openViewer(btn.querySelector("img").src, btn, btn.dataset.cap);
});

// Esc: 사진 보기 → 닫기 확인 → 모달 순으로 닫기 / Tab: 모달 안에서만 돌기
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (document.querySelector(".viewer")) return closeViewer();
    if (!modalOpen()) return;
    const ask = modalRoot.querySelector("#close-ask");
    if (ask) return ask.remove();
    return modalDirty ? askClose() : closeModal();
  }
  if (e.key !== "Tab") return;
  const box = document.querySelector(".viewer") || (modalOpen() && modalRoot);
  if (!box) return;
  const items = [...box.querySelectorAll("a[href],button:not([disabled]),input,select,textarea")].filter(
    (x) => x.offsetParent !== null || x.closest(".viewer"),
  );
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (!box.contains(document.activeElement)) {
    e.preventDefault();
    first.focus();
  } else if (e.shiftKey && (document.activeElement === first || document.activeElement.id === "modal-title")) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
});

