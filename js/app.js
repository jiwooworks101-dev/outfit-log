/* ---------- 백업·설정 창 ----------
   자동 백업 폴더 · 백업 파일 내보내기 · 불러오기(합치기/통째로 바꾸기) · 상품 정보 불러오기 · 저장 공간 */
const fileInput = $id("bk-file");
let importMode = "merge"; // 다음에 고른 백업 파일을 어떻게 불러올지

function backupNotReady() {
  if (store && S.loaded) return false;
  toast("아직 불러오는 중입니다. 잠시 후 다시 눌러 주세요.");
  return true;
}
function exportBackup() {
  if (backupNotReady()) return;
  const text = JSON.stringify(backupData(), null, 2);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  a.download = `outfit-log-backup-${todayStr()}.json`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 500);
  setLS("wardrobe-lastbk", todayStr());
  updateStatus();
  toast("백업 파일을 저장했습니다. (다운로드 폴더)");
}
function autoStateText() {
  if (!AUTO.supported) return "이 브라우저는 폴더 자동 백업을 지원하지 않습니다. PC의 크롬·엣지에서 켜 주세요.";
  if (AUTO.state === "on")
    return `켜짐 · 폴더 "${esc(AUTO.dir && AUTO.dir.name)}" · ${AUTO.last ? "마지막 백업 " + hhmm(AUTO.last) : "아직 백업 전"}`;
  if (AUTO.state === "prompt") return `멈춤 · 폴더 "${esc(AUTO.dir && AUTO.dir.name)}"에 다시 쓰려면 허용이 필요합니다.`;
  if (AUTO.state === "error") return "오류 · 폴더에 쓰지 못했습니다. 폴더를 다시 골라 주세요.";
  return "꺼짐";
}
async function openSettings() {
  const use = store && S.loaded ? await store.usage() : { text: "–" };
  const persisted = await askPersist();
  const root = openModal(
    `<div class="modal">
      <h2 id="modal-title">백업·설정</h2>

      <div class="set-sec">
        <h3>자동 백업</h3>
        <p class="status" id="auto-state">${autoStateText()}</p>
        <p class="hint-p">폴더를 한 번 골라 두면 기록을 바꿀 때마다 그 폴더에 <b>${AUTO_FILE}</b>(최신)과 날짜별 사본(최근 ${AUTO_KEEP}일)이 저장됩니다. 원드라이브·구글 드라이브 폴더를 고르면 클라우드에도 함께 올라갑니다.</p>
        <div class="row">
          ${
            AUTO.supported
              ? `<button type="button" class="btn small primary" id="auto-pick">${AUTO.dir ? "폴더 바꾸기" : "폴더 고르고 켜기"}</button>
          ${AUTO.state === "prompt" ? `<button type="button" class="btn small primary" id="auto-resume">다시 켜기</button>` : ""}
          ${AUTO.state === "on" ? `<button type="button" class="btn small" id="auto-now">지금 백업</button>` : ""}
          ${AUTO.dir ? `<button type="button" class="btn small" id="auto-off">끄기</button>` : ""}`
              : ""
          }
        </div>
      </div>

      <div class="set-sec">
        <h3>백업 파일</h3>
        <div class="row">
          <button type="button" class="btn small" id="bk-export">백업 파일 내보내기</button>
          <button type="button" class="btn small" id="bk-merge">다른 기기 백업 합치기</button>
          <button type="button" class="btn small" id="bk-replace">백업으로 통째로 바꾸기</button>
        </div>
        <p class="hint-p"><b>합치기</b>: 휴대폰 등 다른 기기에서 내보낸 백업을 지금 기록에 더합니다. 같은 옷은 나중에 고친 쪽을 남기고, 착용·세탁 기록은 양쪽을 모두 남깁니다.<br><b>통째로 바꾸기</b>: 지금 기록을 지우고 백업 내용으로 바꿉니다.</p>
      </div>

      <div class="set-sec">
        <h3>상품 링크로 정보 불러오기</h3>
        <label class="check"><input type="checkbox" id="fetch-on" ${S.fetchOn ? "checked" : ""}>사용하기</label>
        <p class="hint-p">상품 주소를 붙여넣으면 이름·가격·사진을 채웁니다. 이때 상품 주소가 외부 중계 서비스(r.jina.ai, allorigins.win, microlink.io, 사진은 wsrv.nl)로 전달됩니다. 끄면 링크는 저장·열기만 합니다.</p>
      </div>

      <div class="set-sec">
        <h3>저장 공간</h3>
        <p class="status">이 브라우저에 ${use.text} 사용 중 · ${
          persisted ? "브라우저에 영구 보관 요청됨" : "영구 보관이 허용되지 않음 (디스크가 부족하면 지워질 수 있으니 자동 백업을 켜 두세요)"
        }</p>
      </div>

      <div class="row-end"><button type="button" class="btn" id="set-close">닫기</button></div>
    </div>`,
    "#set-close",
  );
  const $ = (s) => root.querySelector(s);
  const redraw = () => {
    closeModal();
    openSettings();
  };
  const run = async (fn, okMsg) => {
    try {
      if (await fn()) toast(okMsg);
      else if (AUTO.state !== "on") toast("자동 백업을 켜지 못했습니다.");
    } catch (e) {
      if (!(e && e.name === "AbortError")) toast("폴더에 저장하지 못했습니다. 다른 폴더를 골라 보세요.");
    }
    redraw();
  };
  $("#set-close").onclick = closeModal;
  $("#auto-pick") && ($("#auto-pick").onclick = () => run(autoPick, "자동 백업을 켰습니다. 지금 내용도 저장했습니다."));
  $("#auto-resume") && ($("#auto-resume").onclick = () => run(autoResume, "자동 백업을 다시 켰습니다."));
  $("#auto-now") && ($("#auto-now").onclick = () => run(autoWrite, "백업했습니다."));
  $("#auto-off") &&
    ($("#auto-off").onclick = async () => {
      await autoOff();
      toast("자동 백업을 껐습니다.");
      redraw();
    });
  $("#bk-export").onclick = exportBackup;
  $("#bk-merge").onclick = () => pickBackup("merge");
  $("#bk-replace").onclick = () => pickBackup("replace");
  $("#fetch-on").onchange = (e) => {
    S.fetchOn = e.target.checked;
    setLS("wardrobe-fetch", S.fetchOn ? "on" : "off");
    toast(S.fetchOn ? "상품 정보 불러오기를 켰습니다." : "상품 정보 불러오기를 껐습니다.");
  };
}
function pickBackup(mode) {
  if (backupNotReady()) return;
  importMode = mode;
  fileInput.value = "";
  fileInput.click();
}
fileInput.onchange = () => {
  const file = fileInput.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    let backup;
    try {
      backup = JSON.parse(reader.result);
    } catch (e) {
      return toast("백업 파일을 읽지 못했습니다. Outfit Log에서 내보낸 .json 파일인지 확인해 주세요.");
    }
    if (!backup || typeof backup !== "object" || !("clothes" in backup)) return toast("Outfit Log 백업 파일이 아닙니다.");
    const merge = importMode === "merge";
    const clothes = Object.keys(asObj(backup.clothes)).length;
    const wearDays = Object.keys(asObj(backup.wears)).length;
    const when = backup.exportedAt ? ` (${hhmm(backup.exportedAt)} 내보냄)` : "";
    const root = openModal(
      `<div class="modal">
          <h2 id="modal-title">${merge ? "백업 합치기" : "백업으로 바꾸기"}</h2>
          <p>옷 ${clothes}벌, 착용 기록 ${wearDays}일이 들어 있는 백업입니다${when}.<br>${
            merge
              ? "지금 기록은 그대로 두고, 백업에만 있거나 백업 쪽이 더 최근에 고친 내용을 더합니다."
              : "<b>지금 기록은 모두 백업 내용으로 바뀝니다.</b> 필요하면 먼저 현재 기록을 내보내 두세요."
          }</p>
          <div class="row-end">
            <button class="btn" type="button" id="bk-no">취소</button>
            <button class="btn primary" type="button" id="bk-yes">${merge ? "합치기" : "바꾸기"}</button>
          </div>
        </div>`,
      "#bk-no",
    );
    root.querySelector("#bk-no").onclick = closeModal;
    root.querySelector("#bk-yes").onclick = async (e) => {
      e.target.disabled = true;
      e.target.textContent = "처리 중…";
      try {
        if (merge) {
          const st = await store.mergeAll(backup);
          closeModal();
          toast(`합쳤습니다 · 새 항목 ${st.added} · 갱신 ${st.updated} · 삭제 반영 ${st.removed} · 착용 기록 바뀐 날 ${st.days}`);
        } else {
          await store.replaceAll(backup);
          location.reload();
        }
      } catch (err) {
        closeModal();
        toast(
          err && err.code === "quota_exceeded" ? "백업 용량이 너무 커서 불러오지 못했습니다." : "불러오는 중 문제가 생겼습니다. 잠시 후 다시 시도하세요.",
        );
      }
    };
  };
  reader.readAsText(file);
};
$id("bk-open").onclick = openSettings;

/* ---------- 테마 전환 (자동 → 라이트 → 다크) ---------- */
(function () {
  const ORDER = ["auto", "light", "dark"];
  const LABEL = { auto: "◐ 자동", light: "☀ 라이트", dark: "☾ 다크" };
  const NAME = { auto: "기기 설정에 맞춤", light: "밝게", dark: "어둡게" };
  const btn = $id("theme-btn");
  const systemDark = window.matchMedia ? matchMedia("(prefers-color-scheme:dark)") : null;
  let theme = getLS("wardrobe-theme", "auto");
  if (!ORDER.includes(theme)) theme = "auto";
  const apply = () => {
    const shown = theme === "auto" ? (systemDark && systemDark.matches ? "dark" : "light") : theme;
    document.documentElement.setAttribute("data-theme", shown);
    btn.textContent = LABEL[theme];
    btn.setAttribute("aria-label", `화면 테마: ${NAME[theme]}. 눌러서 바꾸기`);
    // 휴대폰 브라우저의 주소창 색을 배경에 맞춤
    const bg = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
    if (bg) document.querySelector('meta[name="theme-color"]').content = bg;
  };
  apply();
  if (systemDark && systemDark.addEventListener) systemDark.addEventListener("change", apply); // 자동일 때 기기 설정을 따라감
  btn.onclick = () => {
    theme = ORDER[(ORDER.indexOf(theme) + 1) % ORDER.length];
    setLS("wardrobe-theme", theme);
    apply();
  };
})();

/* ---------- 탭·화면 전환 ----------
   탭 5개: 홈(홈·잡생각) / 옷장 / 쇼핑(위시·주문) / 기록(착용 캘린더·세탁) / 통계 */
const VIEWS = ["home", "notes", "closet", "wish", "order", "cal", "wash", "stats"];
const TAB_VIEW = {
  home: () => (S.homeMode === "notes" ? "notes" : "home"),
  closet: () => "closet",
  shop: () => (S.shopMode === "order" ? "order" : "wish"),
  log: () => (S.logMode === "wash" ? "wash" : "cal"),
  stats: () => "stats",
};
const currentView = () => (TAB_VIEW[S.tab] || TAB_VIEW.home)();
const tabButtons = [...document.querySelectorAll('nav.tabs [role="tab"]')];
// 지금 보이는 화면을 다시 그림
function refresh() {
  const render = {
    home: renderHome,
    notes: renderNotes,
    closet: renderCloset,
    wish: renderWish,
    order: renderOrder,
    cal: renderCal,
    wash: renderWash,
    stats: renderStats,
  };
  render[currentView()]();
}
function applyViews() {
  const visible = currentView();
  VIEWS.forEach((k) => ($id("view-" + k).hidden = k !== visible));
  // 탭이 지금 보이는 화면을 가리키도록 (스크린리더용)
  tabButtons.forEach((b) => b.setAttribute("aria-controls", "view-" + (b.dataset.tab === S.tab ? visible : TAB_VIEW[b.dataset.tab]())));
}
function gotoTab(name, focusTab) {
  S.tab = TAB_VIEW[name] ? name : "home";
  tabButtons.forEach((b) => {
    const on = b.dataset.tab === S.tab;
    b.setAttribute("aria-selected", on);
    b.tabIndex = on ? 0 : -1; // 탭 묶음은 Tab 한 번에 지나가고, 안에서는 방향키로 이동
    if (on && focusTab) b.focus();
  });
  applyViews();
  refresh();
  window.scrollTo(0, 0);
}
// 화면 이름으로 이동 (탭과 탭 안의 화면을 함께 정함): home, notes, closet, wish, order, cal, wash, stats
function gotoView(view) {
  if (view === "wish" || view === "order") {
    S.shopMode = view;
    setLS("wardrobe-shopmode", view);
    return gotoTab("shop");
  }
  if (view === "cal" || view === "wash") {
    S.logMode = view;
    setLS("wardrobe-logmode", view);
    return gotoTab("log");
  }
  if (view === "notes" || view === "home") {
    S.homeMode = view;
    return gotoTab("home");
  }
  gotoTab(view);
}
// 탭 안의 화면 바꾸기 버튼(위시/주문, 캘린더/세탁, 홈/잡생각)
function switchSub(act, key, lsKey, value) {
  S[key] = value;
  if (lsKey) setLS(lsKey, value);
  applyViews();
  refresh();
  // 같은 자리의 버튼으로 포커스 이동 (보이는 화면이 바뀌므로)
  document.querySelector(`main > section:not([hidden]) [data-act="${act}"][data-v="${value}"]`)?.focus();
}
const setShopMode = (btn) => switchSub("smode", "shopMode", "wardrobe-shopmode", btn.dataset.v);
const setLogMode = (btn) => switchSub("lmode", "logMode", "wardrobe-logmode", btn.dataset.v);
const setHomeMode = (btn) => switchSub("hmode", "homeMode", "", btn.dataset.v);
delegate($id("view-notes"), { hmode: setHomeMode });

const tabBar = document.querySelector("nav.tabs");
tabBar.addEventListener("click", (e) => {
  const b = e.target.closest('[role="tab"]');
  if (!b) return;
  if (b.dataset.tab === "home") S.homeMode = "home"; // 홈 탭을 누르면 언제나 홈 첫 화면
  gotoTab(b.dataset.tab);
});
tabBar.addEventListener("keydown", (e) => {
  const i = tabButtons.indexOf(e.target);
  if (i < 0) return;
  const last = tabButtons.length - 1;
  const to = { ArrowRight: i === last ? 0 : i + 1, ArrowLeft: i === 0 ? last : i - 1, Home: 0, End: last }[e.key];
  if (to == null) return;
  e.preventDefault();
  gotoTab(tabButtons[to].dataset.tab, true);
});

// 화면을 다시 그려도 키보드 포커스가 제자리에 남도록, 그리기 함수들을 keepFocus 로 감쌈
renderHome = keepFocus(renderHome);
renderCloset = keepFocus(renderCloset);
renderWish = keepFocus(renderWish);
renderOrder = keepFocus(renderOrder);
renderCal = keepFocus(renderCal);
renderWash = keepFocus(renderWash);
renderStats = keepFocus(renderStats);
renderNotes = keepFocus(renderNotes);

/* ---------- 시작 ---------- */
applyViews();
refresh();

// Blob 주소 이미지를 쓸 수 있는 환경인지 확인. 되면 사진을 짧은 주소로 그림
(function () {
  try {
    const url = URL.createObjectURL(dataUrlToBlob("data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="));
    const img = new Image();
    img.onload = () => {
      blobOK = true;
      URL.revokeObjectURL(url);
      if (!modalOpen()) refresh();
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  } catch (e) {}
})();

function useStore(s) {
  store = s;
  // 저장소가 데이터를 줄 때마다(처음 + 바뀔 때마다) 화면 상태에 반영
  s.start((cur) => {
    S.clothes = { ...cur.clothes };
    S.wears = { ...cur.wears };
    S.washes = { ...cur.washes };
    S.looks = { ...cur.looks };
    S.notes = { ...cur.notes };
    S.wishes = { ...cur.wishes };
    S.orders = { ...cur.orders };
    S.sets = { ...cur.sets };
    S.principle = cur.principle || "";
    S.budget = Number(cur.budget) || 0;
    S.links = cur.links || [];
    S.hiddenShops = cur.hiddenShops || [];
    S.loaded = true;
    sweepPhotos();
    updateStatus();
    if (!modalOpen()) refresh();
  });
}
useStore(localStore());
askPersist();
autoInit();

/* ---------- 휴대폰 홈 화면에 설치 (웹 주소로 열었을 때만) ----------
   PC에서 파일로 열 때(file://)는 쓰지 않음. GitHub Pages 등에 올리면 앱처럼 설치되고 오프라인에서도 열림 */
if (/^https?:$/.test(location.protocol)) {
  const link = document.createElement("link");
  link.rel = "manifest";
  link.href = "manifest.webmanifest";
  document.head.appendChild(link);
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}