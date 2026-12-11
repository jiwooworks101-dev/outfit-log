/* ---------- 계산 ---------- */
// 기간 안의 옷별 착용 횟수와 기록한 날 수. from/to: "YYYY-MM-DD" 포함, null이면 전체
function wearCounts(from, to) {
  const c = {};
  let days = 0;
  for (const [day, items] of Object.entries(S.wears)) {
    if ((from && day < from) || (to && day > to)) continue;
    const live = items.filter((id) => S.clothes[id]);
    if (live.length) days++;
    live.forEach((id) => (c[id] = (c[id] || 0) + 1));
  }
  return { c, days };
}
// 누적 실착 = 캘린더 기록 + 직접 입력분
function totalWorn(id, calCounts) {
  const v = S.clothes[id];
  return Math.max(0, (calCounts[id] || 0) + ((v && v.wornAdj) || 0));
}
// 옷별 세탁 정보 {n: 기록된 세탁 수, last: 마지막 세탁일, m: 방법별 횟수}
function washInfo() {
  const info = {};
  for (const [day, items] of Object.entries(S.washes)) {
    items.forEach((w) => {
      const i = info[w.id] || (info[w.id] = { n: 0, last: "", m: {} });
      i.n++;
      if (day > i.last) i.last = day;
      i.m[w.m] = (i.m[w.m] || 0) + 1;
    });
  }
  return info;
}
const totalWash = (id, info) => Math.max(0, ((info[id] && info[id].n) || 0) + ((S.clothes[id] && S.clothes[id].washAdj) || 0));
// 옷별 "마지막 세탁 이후 착용 횟수". 착용 기록을 한 번만 훑어서 계산 (세탁한 날 입은 것은 세탁 전으로 봄)
function wearsSinceWash(info) {
  const n = {};
  for (const [day, items] of Object.entries(S.wears)) {
    for (const id of new Set(items)) {
      const last = info[id] && info[id].last;
      if (!last || day > last) n[id] = (n[id] || 0) + 1;
    }
  }
  return n;
}
const mainMethod = (i) => {
  if (!i) return "";
  const top = Object.entries(i.m).sort((a, b) => b[1] - a[1])[0];
  return top ? WASH_N[top[0]] : "";
};
// 오늘까지 기준, 옷별 마지막 착용일
function lastWornMap() {
  const today = todayStr();
  const m = {};
  for (const [day, items] of Object.entries(S.wears)) {
    if (day > today) continue;
    items.forEach((id) => {
      if (!m[id] || day > m[id]) m[id] = day;
    });
  }
  return m;
}
function monthSpent(d = new Date()) {
  const month = ymd(d).slice(0, 7);
  return sum(
    Object.values(S.clothes).filter((v) => (v.purchased || "").startsWith(month)),
    (v) => v.price,
  );
}
function periodRange() {
  if (S.period === "all") return { from: null, to: null, label: "전체 기간" };
  if (S.period === "week") {
    const s = startOfWeek(S.anchor);
    const e = addDays(s, 6);
    return {
      from: ymd(s),
      to: ymd(e),
      label: `${s.getFullYear()}. ${s.getMonth() + 1}. ${s.getDate()} – ${e.getMonth() + 1}. ${e.getDate()}`,
    };
  }
  const s = startOfMonth(S.anchor);
  const e = new Date(s.getFullYear(), s.getMonth() + 1, 0);
  return { from: ymd(s), to: ymd(e), label: `${s.getFullYear()}년 ${s.getMonth() + 1}월` };
}
// 검색: 띄어 쓴 낱말이 모두 들어 있으면 일치
function matchQuery(x, q) {
  if (!q) return true;
  const hay = [x.name, x.brand, x.color, x.size, x.memo, x.shop, catOf(x.category).n, x.sold ? "판매완료" : "", REBUY_N[x.rebuy] || "", seasonText(x)].join(" ").toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => hay.includes(w));
}
// 많이 쓴 순서의 구입처 목록 [[이름, 횟수], …]
function shopNames() {
  const c = {};
  [...Object.values(S.clothes), ...Object.values(S.wishes)].forEach((v) => {
    const k = String(v.shop || "").trim();
    if (k) c[k] = (c[k] || 0) + 1;
  });
  return Object.entries(c).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ko"));
}
const shopDatalist = () =>
  `<datalist id="shop-list">${shopNames()
    .map(([k]) => `<option value="${esc(k)}">`)
    .join("")}</datalist>`;

/* ---------- 화면: 옷장 ---------- */
const CLOSET_SORT = {
  recent: (a, b) => (b.createdAt || 0) - (a.createdAt || 0),
  bought: (a, b) => (b.purchased || "").localeCompare(a.purchased || "") || (b.createdAt || 0) - (a.createdAt || 0), // 구매일 없는 옷은 맨 뒤
  boughtOld: (a, b) =>
    !a.purchased - !b.purchased || (a.purchased || "").localeCompare(b.purchased || "") || (a.createdAt || 0) - (b.createdAt || 0),
  price: (a, b) => (b.price || 0) - (a.price || 0),
  rebuy: (a, b) => REBUY_ORDER[a.rebuy || ""] - REBUY_ORDER[b.rebuy || ""] || byName(a, b),
  worn: (a, b) => b.worn - a.worn,
  idle: (a, b) => (a.last || "").localeCompare(b.last || "") || (a.createdAt || 0) - (b.createdAt || 0),
  brand: (a, b) => (a.brand || " ").localeCompare(b.brand || " ", "ko") || byName(a, b),
  name: byName,
};
const CLOSET_SORT_LABELS = [
  ["recent", "최근 등록순"],
  ["bought", "구매일 최신순"],
  ["boughtOld", "구매일 오래된순"],
  ["price", "가격 높은순"],
  ["rebuy", "재구매 의사순"],
  ["worn", "많이 입은순"],
  ["idle", "오래 안 입은순"],
  ["brand", "브랜드순"],
  ["name", "이름순"],
];
const TARGET_LABELS = [
  [0, "본전 표시 끄기"],
  [5000, "본전 기준 회당 5천원"],
  [10000, "본전 기준 회당 1만원"],
  [20000, "본전 기준 회당 2만원"],
  [30000, "본전 기준 회당 3만원"],
  [50000, "본전 기준 회당 5만원"],
];
const REBUY_ORDER = { yes: 0, maybe: 1, "": 2, no: 3 }; // 재구매 의사순: 또 산다 → 글쎄 → 미입력 → 안 산다
const seasonText = (x) => (x.seasons || []).map((s) => SEASON_N[s]).join("·");
const SEASON_FILTER = [["all", "계절: 전체"], ...SEASONS.map(([k, n]) => [k, `계절: ${n}`]), ["none", "계절: 미입력"]];
const rebuyBadge = (x) =>
  x.rebuy === "yes"
    ? `<span class="badge good">또 살 옷</span>`
    : x.rebuy === "no"
      ? `<span class="badge warn">다신 안 살 옷</span>`
      : x.rebuy === "maybe"
        ? `<span class="badge">재구매 고민</span>`
        : "";
const NO_BRAND = "__none"; // 브랜드를 적지 않은 옷
const brandName = (b) => (b === NO_BRAND ? "브랜드 미기재" : b);
const OWN_LABELS = [
  ["own", "보유 중"],
  ["sold", "판매완료"],
  ["all", "전체"],
];

// 본전 뽑기: 1회당 가격이 기준 이하가 될 때까지 남은 횟수
function goalHtml(x) {
  const price = Number(x.price) || 0;
  const t = S.target;
  if (!t || !price || x.sold) return "";
  const need = Math.ceil(price / t);
  const left = Math.max(0, need - x.worn);
  const pct = Math.min(100, Math.round((x.worn / need) * 100));
  if (!left) return `<div class="goal done">본전 달성 ✓ 회당 ${won(Math.round(price / Math.max(1, x.worn)))}</div>`;
  return `<div class="goal"><span>회당 ${man(t)}원까지 <b class="strong">${left}회</b> 남음</span><div class="bbar"><i style="width:${pct}%"></i></div></div>`;
}

// 옷 카드 한 장. ctx: {todayIds, wash(세탁 정보), since(세탁 후 착용 횟수)}
function clothCard(x, ctx) {
  const ph = photoSrc(x.photo);
  const sub = subLine(x.brand, x.size, x.color, seasonText(x));
  const idle = !x.sold && x.last && daysSince(x.last) >= IDLE_DAYS;
  const lastText = x.sold
    ? `판매완료${x.soldDate ? " " + shortDate(x.soldDate) : ""}${x.soldPrice ? " · " + won(x.soldPrice) + "에 판매" : ""}`
    : x.last
      ? `마지막 착용 ${shortDate(x.last)} · ${agoText(x.last)}${idle ? " · 오래 쉬는 중" : ""}`
      : "아직 착용 기록이 없습니다";
  const url = safeUrl(x.url);
  const wornToday = ctx.todayIds.includes(x.id);
  let washLine = "";
  if (!x.sold) {
    const rare = isWashRare(x); // 가끔 세탁하는 분류: 알림 없이, 세탁한 적이 있을 때만 횟수를 보여 줌
    const since = ctx.since[x.id] || 0;
    const need = !rare && since >= S.washTh;
    const w = ctx.wash[x.id];
    const n = totalWash(x.id, ctx.wash);
    if (!rare || n) {
      washLine = `<div class="wash-line${need ? " need" : ""}">세탁 ${n}회${w ? ` · 마지막 ${shortDate(w.last)}` : ""}${rare ? "" : ` · 세탁 후 ${since}회 착용`}${need ? " · 세탁할 때예요" : ""}</div>`;
    }
  }
  return `<article class="item${x.sold ? " is-sold" : ""}" data-act="open" data-id="${esc(x.id)}">
    <div class="top">${catTag(x.category)}${x.sold ? `<span class="badge">판매완료</span>` : ""}${x.trial && !x.sold ? trialBadge(x) : ""}<span class="top-end">${rebuyBadge(x)}</span></div>
    <div class="namebox">
      ${ph ? zoomImg(ph, x.name, 'class="thumb" width="56" height="56" loading="lazy" decoding="async"') : ""}
      <div class="min0">
        <h3 class="name"><button type="button" class="name-btn" data-act="open" data-id="${esc(x.id)}">${esc(x.name)}</button></h3>
        ${sub ? `<div class="brandname">${sub}</div>` : ""}
      </div>
    </div>
    <div class="meta">
      <div><span>가격</span><b class="num">${won(x.price)}</b></div>
      <div><span>착용</span><b class="num">${x.worn}회</b></div>
      <div><span>1회당</span><b class="num">${x.price && x.worn ? won(Math.round(x.price / x.worn)) : "–"}</b></div>
    </div>
    ${priceLine(x)}
    ${
      x.shop || url
        ? `<div class="shop-row">${x.shop ? `<span class="shop">구입처 · ${esc(x.shop)}</span>` : ""}${
            url ? `<a class="go-link" href="${esc(url)}" target="_blank" rel="noopener" data-act="link">상품 페이지 ↗</a>` : ""
          }</div>`
        : ""
    }
    ${goalHtml(x)}
    ${washLine}
    <div class="card-foot">
      <div class="lastworn${idle ? " idle" : ""}">${lastText}</div>
      ${x.sold ? "" : `<button type="button" class="today-btn" data-act="today" data-id="${esc(x.id)}" aria-pressed="${wornToday}">${wornToday ? "✓ 오늘 입음" : "오늘 입음"}</button>`}
    </div>
  </article>`;
}

// listOnly: 검색어만 바뀐 경우 — 개수와 목록만 갈아 끼움
function renderCloset(listOnly) {
  const counts = wearCounts(null, null).c;
  const last = lastWornMap();
  let list = Object.entries(S.clothes).map(([id, v]) => ({ id, ...v, worn: totalWorn(id, counts), last: last[id] || "" }));
  const hasAny = list.length > 0;
  if (S.own === "own") list = list.filter((x) => !x.sold);
  else if (S.own === "sold") list = list.filter((x) => x.sold);
  const total = list.length;
  const spend = sum(list, (x) => x.price);
  const brandOf = (x) => (x.brand || "").trim() || NO_BRAND;
  const brandCount = {}; // 브랜드 → 벌 수 (상태 필터까지만 적용한 기준)
  list.forEach((x) => (brandCount[brandOf(x)] = (brandCount[brandOf(x)] || 0) + 1));
  const brands = Object.keys(brandCount)
    .filter((b) => b !== NO_BRAND)
    .sort((a, b) => a.localeCompare(b, "ko"));
  if (brandCount[NO_BRAND]) brands.push(NO_BRAND); // 미기재는 맨 뒤
  for (const b of [...S.brands]) if (!brandCount[b]) S.brands.delete(b); // 목록에서 사라진 브랜드는 선택 해제
  if (S.filter !== "all") list = list.filter((x) => x.category === S.filter);
  if (S.brands.size) list = list.filter((x) => S.brands.has(brandOf(x))); // 고른 브랜드 중 하나라도 맞으면 표시
  if (S.season === "none") list = list.filter((x) => !x.seasons.length);
  else if (S.season !== "all") list = list.filter((x) => x.seasons.includes(S.season));
  const q = S.q.trim();
  if (q) list = list.filter((x) => matchQuery(x, q));
  list.sort(CLOSET_SORT[S.sort] || CLOSET_SORT.recent);

  const filtered = q || S.filter !== "all" || S.brands.size || S.season !== "all";
  const scope = { own: "보유", sold: "판매완료", all: "전체" }[S.own] || "보유";
  const countText = `${filtered ? `${list.length}벌 표시 / ` : ""}${scope} ${total}벌 · ${won(spend)}`;
  const wash = washInfo();
  const ctx = { todayIds: (S.wears[todayStr()] || []).filter((id) => S.clothes[id]), wash, since: wearsSinceWash(wash) };
  const listHtml = !S.loaded
    ? `<div class="empty">옷장을 불러오는 중입니다…</div>`
    : !hasAny
      ? `<div class="empty"><b class="strong">아직 등록한 옷이 없습니다</b>제품명, 분류, 가격, 별점을 적어 첫 번째 옷을 등록하세요.<button type="button" class="btn primary" data-act="add">+ 첫 옷 등록하기</button></div>`
      : !list.length
        ? `<div class="empty">${q ? `"${esc(q)}"에 맞는 옷이 없습니다. 검색어나 필터를 바꿔 보세요.` : "이 조건에 맞는 옷이 없습니다."}</div>`
        : `<div class="closet">${list.map((x) => clothCard(x, ctx)).join("")}</div>`;

  if (listOnly && $id("closet-list")) {
    $id("closet-count").textContent = countText;
    $id("closet-list").innerHTML = listHtml;
    return;
  }
  const picked = brands.filter((b) => S.brands.has(b));
  const brandLabel = !picked.length
    ? "전체"
    : picked.length === 1
      ? brandName(picked[0])
      : `${brandName(picked[0])} 외 ${picked.length - 1}`;
  const undated = Object.values(S.clothes).filter((v) => !v.sold && !v.purchased).length;
  const noSeason = Object.values(S.clothes).filter((v) => !v.sold && !v.seasons.length).length;
  $id("closet-body").innerHTML = `<div class="stack">
    <div class="toolbar">
      <button type="button" class="btn primary" data-act="add" id="add-btn">+ 옷 추가</button>
      <span class="grow"></span>
      <span class="status" id="closet-count">${countText}</span>
    </div>
    ${
      hasAny
        ? `<div class="tool-row">
      <button type="button" class="btn small" data-act="shopTool" id="shop-tool">구입처 정리</button>
      ${undated ? `<button type="button" class="btn small" data-act="dateTool" id="date-tool">구매일 채우기 (${undated}벌)</button>` : ""}
      ${noSeason ? `<button type="button" class="btn small" data-act="seasonTool" id="season-tool">계절 채우기 (${noSeason}벌)</button>` : ""}
      <select class="inline compact" id="target" data-chg="target" aria-label="본전 기준">${options(TARGET_LABELS, S.target)}</select>
    </div>`
        : ""
    }
    <div class="toolbar">
      <select class="inline" id="own" data-chg="own" aria-label="상태">${options(OWN_LABELS, S.own)}</select>
      <button type="button" class="btn select-like" data-act="brandOpen" id="brand-btn" aria-expanded="${S.brandOpen}" aria-controls="brand-panel">브랜드: ${esc(brandLabel)} <span aria-hidden="true">${S.brandOpen ? "▴" : "▾"}</span></button>
      <select class="inline" id="season" data-chg="season" aria-label="계절">${options(SEASON_FILTER, S.season)}</select>
      <select class="inline" id="sort" data-chg="sort" aria-label="정렬">${options(CLOSET_SORT_LABELS, S.sort)}</select>
    </div>
    ${
      S.brandOpen
        ? `<div class="chips multi-panel" id="brand-panel" role="group" aria-label="브랜드 선택. 여러 개를 함께 고를 수 있습니다">
      <button type="button" class="chip" data-act="brandClear" aria-pressed="${!S.brands.size}">모든 브랜드</button>
      ${brands
        .map(
          (b) =>
            `<button type="button" class="chip" data-act="brandPick" data-v="${esc(b)}" aria-pressed="${S.brands.has(b)}">${esc(brandName(b))} <span class="num">${brandCount[b]}</span></button>`,
        )
        .join("")}
    </div>`
        : ""
    }
    <div class="chips" role="group" aria-label="분류 필터">
      <button type="button" class="chip" data-act="filter" data-v="all" aria-pressed="${S.filter === "all"}">전체</button>
      ${CATS.map((c) => `<button type="button" class="chip" data-act="filter" data-v="${c.k}" aria-pressed="${S.filter === c.k}">${c.n}</button>`).join("")}
    </div>
    <div id="closet-list">${listHtml}</div>
  </div>`;
}

// 카드의 "오늘 입음" 버튼
async function toggleToday(id) {
  if (!canWrite()) return;
  const day = todayStr();
  const cur = (S.wears[day] || []).filter((x) => S.clothes[x]);
  const on = cur.includes(id);
  const next = on ? cur.filter((x) => x !== id) : [...cur, id];
  if (next.length) S.wears[day] = next;
  else delete S.wears[day];
  renderCloset();
  if (await guard(store.setWear(day, next))) toast(on ? "오늘 기록에서 뺐습니다." : "오늘 입은 옷으로 기록했습니다.");
}


$id("closet-search").innerHTML = searchBox("closetQ", "옷 검색", "제품명, 브랜드, 구입처, 색상, 메모로 검색");
const closetSearchLater = debounce(() => renderCloset(true), SEARCH_DELAY_MS);
delegate($id("view-closet"), {
  clearQ,
  closetQ: onSearch((v) => (S.q = v), closetSearchLater),
  add: () => openEditor(null),
  shopTool: () => openShopTool(),
  dateTool: () => openDateTool(),
  seasonTool: () => openSeasonTool(),
  season(t) {
    S.season = t.value;
    renderCloset();
  },
  open: (t) => openEditor(t.dataset.id),
  link() {}, // 링크는 그대로 열리게 두고, 카드가 대신 열리는 것만 막음
  today: (t) => toggleToday(t.dataset.id),
  filter(t) {
    S.filter = t.dataset.v;
    renderCloset();
  },
  target(t) {
    S.target = Number(t.value) || 0;
    setLS("wardrobe-target", String(S.target));
    renderCloset();
  },
  own(t) {
    S.own = t.value;
    renderCloset();
  },
  brandOpen() {
    S.brandOpen = !S.brandOpen;
    renderCloset();
  },
  brandPick(t) {
    const b = t.dataset.v;
    if (S.brands.has(b)) S.brands.delete(b);
    else S.brands.add(b);
    renderCloset();
  },
  brandClear() {
    S.brands.clear();
    renderCloset();
  },
  sort(t) {
    S.sort = t.value;
    renderCloset();
  },
});

// 브랜드 고르는 칸에서 Esc: 칸을 닫고 여는 버튼으로 돌아감
$id("view-closet").addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || !S.brandOpen || !e.target.closest("#brand-panel, #brand-btn")) return;
  S.brandOpen = false;
  renderCloset();
  $id("brand-btn").focus();
});

/* ---------- 구입처 정리: 이름 바꾸기·합치기 ---------- */
function openShopTool() {
  const names = shopNames();
  const root = openModal(
    `<form class="modal" id="shop-form" novalidate>
    <h2 id="modal-title">구입처 정리</h2>
    <p class="status">이름을 고치면 같은 구입처를 쓴 옷과 위시가 한꺼번에 바뀝니다. 같은 이름으로 바꾸면 하나로 합쳐집니다. 예: "공홈" → "폴리테루 공식몰"</p>
    ${
      names.length
        ? `<div class="bulk-list">${names
            .map(
              ([name, n]) => `<label class="bulk-row two"><span class="nm">${esc(name)}<span>${n}개 사용 중</span></span>
              <input data-old="${esc(name)}" list="shop-list" value="${esc(name)}"></label>`,
            )
            .join("")}</div>${shopDatalist()}`
        : `<div class="empty">아직 입력된 구입처가 없습니다.</div>`
    }
    <div class="row-end">
      <button type="button" class="btn" id="st-cancel">닫기</button>
      ${names.length ? `<button type="submit" class="btn primary">바꾸기</button>` : ""}
    </div>
  </form>`,
    "[data-old]",
  );
  root.querySelector("#st-cancel").onclick = closeModal;
  root.querySelector("#shop-form").onsubmit = async (e) => {
    e.preventDefault();
    const rename = {}; // 예전 이름 → 새 이름
    root.querySelectorAll("[data-old]").forEach((i) => {
      const to = i.value.trim();
      if (to && to !== i.dataset.old) rename[i.dataset.old] = to;
    });
    if (!Object.keys(rename).length) return closeModal();
    let changed = 0;
    let ok = true;
    for (const [id, v] of Object.entries(S.clothes)) {
      if (!rename[v.shop]) continue;
      const next = cleanCloth({ ...v, shop: rename[v.shop] });
      S.clothes[id] = next;
      changed++;
      if (!(ok = await guard(store.saveCloth(id, next)))) break;
    }
    if (ok) {
      for (const [id, v] of Object.entries(S.wishes)) {
        if (!rename[v.shop]) continue;
        const next = { ...v, shop: rename[v.shop] };
        S.wishes[id] = next;
        changed++;
        if (!(ok = await guard(store.saveWish(id, next)))) break;
      }
    }
    closeModal();
    if (ok) toast(`구입처 ${Object.keys(rename).length}곳, ${changed}개 항목을 바꿨습니다.`);
  };
}

/* ---------- 구매일 채우기: 구매일 없는 옷을 한 화면에서 ---------- */
function openDateTool() {
  const list = Object.entries(S.clothes)
    .filter(([, v]) => !v.sold && !v.purchased)
    .sort((a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0));
  const row = ([id, v]) => {
    const ph = photoSrc(v.photo);
    return `<div class="bulk-row">${ph ? zoomImg(ph, v.name) : `<span class="noimg"></span>`}
      <span class="nm">${esc(v.name)}<span>${subLine(v.shop, v.price || v.price === 0 ? won(v.price) : "")}</span></span>
      <input type="date" data-did="${esc(id)}" class="inline-date" aria-label="${esc(v.name)} 구매일"></div>`;
  };
  const root = openModal(
    `<form class="modal" id="date-form" novalidate>
    <h2 id="modal-title">구매일 채우기</h2>
    <p class="status">구매일을 넣어야 월별 지출과 예산에 잡힙니다. 정확히 모르면 대략적인 달의 1일로 넣어도 괜찮습니다.</p>
    <div class="toolbar">
      <label for="dt-all">전부 같은 날로</label>
      <input type="date" id="dt-all" class="inline-date">
      <button type="button" class="btn small" id="dt-apply">비어 있는 칸에 넣기</button>
    </div>
    <div class="bulk-list">${list.map(row).join("")}</div>
    <div class="row-end">
      <button type="button" class="btn" id="dt-cancel">취소</button>
      <button type="submit" class="btn primary">저장</button>
    </div>
  </form>`,
    "#dt-all",
  );
  root.querySelector("#dt-cancel").onclick = closeModal;
  root.querySelector("#dt-apply").onclick = () => {
    const d = root.querySelector("#dt-all").value;
    if (!d) return toast("날짜를 먼저 고르세요.");
    root.querySelectorAll("[data-did]").forEach((i) => {
      if (!i.value) i.value = d;
    });
    markDirty();
  };
  root.querySelector("#date-form").onsubmit = async (e) => {
    e.preventDefault();
    const rows = [...root.querySelectorAll("[data-did]")].filter((i) => i.value);
    if (!rows.length) return closeModal();
    let saved = 0;
    for (const i of rows) {
      const id = i.dataset.did;
      const next = cleanCloth({ ...S.clothes[id], purchased: i.value });
      S.clothes[id] = next;
      if (!(await guard(store.saveCloth(id, next)))) break;
      saved++;
    }
    closeModal();
    if (saved) toast(`${saved}벌의 구매일을 저장했습니다.`);
  };
}

/* ---------- 계절 채우기: 계절이 비어 있는 옷을 한 화면에서 ---------- */
const seasonChips = (attr, id, cur) =>
  `<div class="chips" role="group">${SEASONS.map(
    ([k, n]) => `<button type="button" class="chip" ${attr}="${esc(id)}" data-s="${k}" aria-pressed="${cur.includes(k)}">${n}</button>`,
  ).join("")}</div>`;
// 계절 칩 누르기 (눌림 상태만 바꿈, 저장은 따로)
function bindSeasonChips(root, sel) {
  root.querySelectorAll(sel).forEach((b) => {
    b.onclick = () => {
      b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") !== "true");
      markDirty();
    };
  });
}
const readSeasons = (root, sel) => [...root.querySelectorAll(sel)].filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.dataset.s);
function openSeasonTool() {
  const list = Object.entries(S.clothes)
    .filter(([, v]) => !v.sold && !v.seasons.length)
    .sort((a, b) => SLOT_ORDER.indexOf(a[1].category) - SLOT_ORDER.indexOf(b[1].category) || byName(a[1], b[1]));
  const row = ([id, v]) => {
    const ph = photoSrc(v.photo);
    return `<div class="bulk-row">${ph ? zoomImg(ph, v.name) : `<span class="noimg"></span>`}
      <span class="nm">${esc(v.name)}<span>${subLine(catOf(v.category).n, v.brand, v.color)}</span></span>
      ${seasonChips("data-sid", id, [])}</div>`;
  };
  const root = openModal(
    `<form class="modal" id="season-form" novalidate>
    <h2 id="modal-title">계절 채우기</h2>
    <p class="status">입는 계절을 골라 두면 옷장에서 계절별로 걸러 볼 수 있습니다. 여러 개를 함께 고를 수 있고, 사계절이면 넷 다 누르세요. 고르지 않은 옷은 그대로 둡니다.</p>
    <div class="bulk-list">${list.map(row).join("")}</div>
    <div class="row-end">
      <button type="button" class="btn" id="se-cancel">취소</button>
      <button type="submit" class="btn primary">저장</button>
    </div>
  </form>`,
    "[data-sid]",
  );
  bindSeasonChips(root, "[data-sid]");
  root.querySelector("#se-cancel").onclick = closeModal;
  root.querySelector("#season-form").onsubmit = async (e) => {
    e.preventDefault();
    const picked = {};
    root.querySelectorAll('[data-sid][aria-pressed="true"]').forEach((b) => (picked[b.dataset.sid] = [...(picked[b.dataset.sid] || []), b.dataset.s]));
    const ids = Object.keys(picked);
    if (!ids.length) return closeModal();
    let saved = 0;
    for (const id of ids) {
      const next = { ...S.clothes[id], seasons: SEASONS.map(([k]) => k).filter((k) => picked[id].includes(k)) };
      S.clothes[id] = next;
      if (!(await guard(store.saveCloth(id, next)))) break;
      saved++;
    }
    closeModal();
    if (saved) toast(`${saved}벌의 계절을 저장했습니다.`);
  };
}

/* ---------- 편집창 공통 부품 (옷·위시) ----------
   px: 입력칸 id 접두어 ("f"=옷, "w"=위시) */

// 상품 링크 칸
const urlField = (px, url) => `<div class="f">
  <label for="${px}-url">상품 링크 <span class="hint" id="${px}-url-hint">(붙여넣으면 사진·이름·가격을 자동으로 채웁니다. 주소는 외부 중계 서비스를 거칩니다)</span></label>
  <div class="row">
    <input id="${px}-url" class="fill" inputmode="url" placeholder="https://" value="${esc(url || "")}">
    <button type="button" class="btn small" id="${px}-fetch">불러오기</button>
    <a class="btn small" id="${px}-open" target="_blank" rel="noopener">열기 ↗</a>
  </div>
  <span class="status" id="${px}-url-msg" role="status"></span>
</div>`;

// 사진 칸
const photoField = (px, note = "") => `<div class="f">
  <span>사진 ${note ? `<span class="hint">${note}</span>` : ""}</span>
  <div class="photo-row">
    <div class="ph-prev" id="${px}-ph-prev"></div>
    <div class="row">
      <button type="button" class="btn small" id="${px}-ph-pick">사진 선택</button>
      <button type="button" class="btn small" id="${px}-ph-del">사진 빼기</button>
    </div>
  </div>
  <input type="file" id="${px}-photo" accept="image/*" aria-label="사진 파일" hidden>
</div>`;
// 사진 고르기·빼기·미리보기 연결. 밖에서 사진을 넣을 때 쓸 함수를 돌려줌 (v.photo에 보관)
function bindPhoto(root, px, v) {
  const $ = (s) => root.querySelector(`#${px}-${s}`);
  const draw = () => {
    const src = photoSrc(v.photo);
    $("ph-prev").innerHTML = src ? zoomImg(src, "미리보기") : "사진 없음";
    $("ph-del").hidden = !src;
  };
  const set = (p) => {
    v.photo = p;
    markDirty();
    draw();
  };
  draw();
  $("ph-pick").onclick = () => $("photo").click();
  $("ph-del").onclick = () => set("");
  $("photo").onchange = async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try {
      set(await compressImage(f));
    } catch (err) {
      toast(BAD_PHOTO_MSG);
    }
  };
  return set;
}

// 횟수 칸 (−/+ 버튼). recorded: 캘린더·세탁 탭에 이미 기록된 횟수
const stepperField = (id, label, value) => `<div class="f">
  <label for="${id}">${label} <span class="hint" id="${id}-note"></span></label>
  <div class="stepper">
    <button type="button" class="icon-btn" id="${id}-dec" aria-label="${label} 1회 빼기">−</button>
    <input id="${id}" inputmode="numeric" value="${value}">
    <button type="button" class="icon-btn" id="${id}-inc" aria-label="${label} 1회 더하기">+</button>
    <span>회</span>
  </div>
</div>`;
// 기록된 횟수는 그대로 두고 차이만 따로 저장하므로, 그 차이를 설명 문구로 보여 줌. 현재 값을 읽는 함수를 돌려줌
function bindStepper(root, id, recorded, where, emptyNote) {
  const inp = root.querySelector("#" + id);
  const note = root.querySelector(`#${id}-note`);
  const read = () => Math.max(0, Number(digits(inp.value)) || 0);
  const draw = () => {
    const n = read();
    const diff = n > recorded ? ` + 직접 ${n - recorded}회` : n < recorded ? ` − ${recorded - n}회 조정` : "";
    note.textContent = recorded ? `(${where} 기록 ${recorded}회${diff})` : emptyNote;
  };
  const set = (n) => {
    inp.value = n;
    markDirty();
    draw();
  };
  draw();
  inp.addEventListener("input", draw);
  root.querySelector(`#${id}-dec`).onclick = () => set(Math.max(0, read() - 1));
  root.querySelector(`#${id}-inc`).onclick = () => set(read() + 1);
  return read;
}

// 점수 칸 (별·하트 5개)
const rateField = (id, label, mark, cur, cls = "") => `<div class="f">
  <span id="${id}-label">${label}</span>
  <div class="rate ${cls}" id="${id}" role="group" aria-labelledby="${id}-label">${[1, 2, 3, 4, 5]
    .map(
      (n) =>
        `<button type="button" data-n="${n}" aria-label="${n}점" aria-pressed="${n === cur}" class="${n <= cur ? "on" : ""}">${mark}</button>`,
    )
    .join("")}</div>
</div>`;
// pick(n): 누른 점수를 받아 새 점수를 돌려줌
function bindRate(root, id, pick) {
  const btns = [...root.querySelectorAll(`#${id} button`)];
  btns.forEach((b) => {
    b.onclick = () => {
      const cur = pick(Number(b.dataset.n));
      markDirty();
      btns.forEach((x) => {
        const n = Number(x.dataset.n);
        x.classList.toggle("on", n <= cur);
        x.setAttribute("aria-pressed", n === cur);
      });
    };
  });
}

// 가격 칸: 상품가 − 쿠폰 − 적립금·포인트 = 최종 결제가.
// 통계와 1회당 가격은 모두 최종 결제가(price) 기준이고, 나머지는 내역으로만 보관
//   listPrice: 상품가 / coupon: 쿠폰으로 깎인 금액(원) / couponPct: 쿠폰을 %로 적었을 때 그 값 / mileage: 적립금·포인트 사용액
const PRICE_EXTRA = ["listPrice", "coupon", "couponPct", "mileage"];
const COUPON_PCT_MAX = 100; // 쿠폰 칸의 숫자가 이 값 이하면 %, 넘으면 금액(원)으로 계산
const discountSum = (v) => (Number(v.coupon) || 0) + (Number(v.mileage) || 0);
// 내역이 있는 항목만 골라 담음 (0이나 빈 값은 저장하지 않음)
const pickPriceExtra = (v) => Object.fromEntries(PRICE_EXTRA.filter((k) => Number(v[k]) > 0).map((k) => [k, Number(v[k])]));
const couponText = (v) => `쿠폰 ${v.couponPct ? v.couponPct + "% " : ""}−${won(v.coupon)}`;
// 카드에 보여 줄 한 줄: "상품가 ₩100,000 · 쿠폰 10% −₩10,000 · 적립금·포인트 −₩3,000"
function priceLine(v) {
  const parts = [];
  if (Number(v.listPrice) > 0 && Number(v.listPrice) !== Number(v.price)) parts.push(`상품가 ${won(v.listPrice)}`);
  if (Number(v.coupon) > 0) parts.push(couponText(v));
  if (Number(v.mileage) > 0) parts.push(`적립금·포인트 −${won(v.mileage)}`);
  return parts.length ? `<div class="price-line">${parts.join(" · ")}</div>` : "";
}
const priceFields = (px, v) => `<div class="span-all stack sm">
  <div class="grid3">
    <label class="f">상품가 (원)<input id="${px}-listPrice" inputmode="numeric" value="${esc(v.listPrice ?? "")}" placeholder="89000"></label>
    <label class="f">쿠폰 (%)<input id="${px}-coupon" inputmode="decimal" value="${esc(v.couponPct ?? v.coupon ?? "")}" placeholder="10"></label>
    <label class="f">적립금·포인트<input id="${px}-mileage" inputmode="numeric" value="${esc(v.mileage ?? "")}" placeholder="0"></label>
  </div>
  <label class="f final-price">최종 결제가 (원)<input id="${px}-price" inputmode="numeric" value="${esc(v.price ?? "")}" placeholder="59000"></label>
  <span class="status" id="${px}-price-note" role="status"></span>
</div>`;
// 입력값 → 금액. 쿠폰은 숫자만 적으면 상품가의 %로 계산하고, 100보다 큰 수는 금액(원)으로 봄
function readPrice(root, px) {
  const val = (k) => root.querySelector(`#${px}-${k}`).value;
  const listPrice = Number(digits(val("listPrice"))) || 0;
  const typed = Number(val("coupon").replace(/[^\d.]/g, "")) || 0;
  const couponPct = typed > 0 && typed <= COUPON_PCT_MAX ? typed : 0;
  const coupon = couponPct ? Math.round((listPrice * couponPct) / 100) : Math.round(typed);
  const mileage = Number(digits(val("mileage"))) || 0;
  return { listPrice, coupon, couponPct, mileage };
}
// 상품가·쿠폰·적립금을 고치면 최종 결제가를 자동으로 계산 (최종 결제가는 직접 고쳐 쓸 수도 있음)
function bindPrice(root, px) {
  const $ = (k) => root.querySelector(`#${px}-${k}`);
  const draw = (recalc) => {
    const p = readPrice(root, px);
    const off = p.coupon + p.mileage;
    const auto = Math.max(0, p.listPrice - off);
    if (recalc && p.listPrice) $("price").value = auto;
    const notes = [];
    if (p.couponPct && !p.listPrice) notes.push("상품가를 넣으면 쿠폰 %가 계산됩니다");
    else if (p.coupon) notes.push(couponText(p));
    if (p.mileage) notes.push(`적립금·포인트 −${won(p.mileage)}`);
    if (p.coupon && p.mileage) notes.push(`할인 합계 ${won(off)}`);
    if (p.listPrice && off && (Number(digits($("price").value)) || 0) !== auto) notes.push("최종 결제가는 직접 적은 값을 씁니다");
    $("price-note").textContent = notes.join(" · ");
  };
  ["listPrice", "coupon", "mileage"].forEach((k) => $(k).addEventListener("input", () => draw(true)));
  $("price").addEventListener("input", () => draw(false));
  draw(false);
}
const readPriceExtra = (root, px) => pickPriceExtra(readPrice(root, px));

/* ---------- 옷 등록/수정 ---------- */
const BLANK_CLOTH = {
  name: "",
  brand: "",
  category: "top",
  price: "",
  purchased: "",
  rebuy: "",
  seasons: [],
  size: "",
  color: "",
  shop: "",
  memo: "",
  sold: false,
  soldPrice: "",
  soldDate: "",
  photo: "",
  url: "",
};
function openEditor(id, preset) {
  const v = { ...BLANK_CLOTH, ...(id ? S.clothes[id] : preset) };
  const calWorn = id ? wearCounts(null, null).c[id] || 0 : 0; // 캘린더에 기록된 착용 횟수
  const calWash = id ? (washInfo()[id] || {}).n || 0 : 0; // 세탁 탭에 기록된 세탁 횟수
  const root = openModal(
    `<form class="modal" id="ed" novalidate>
    <h2 id="modal-title">${id ? "옷 정보 수정" : preset ? "복제해서 새로 등록" : "새 옷 등록"}</h2>
    ${
      id && v.trial
        ? `<div class="confirm col" id="trial-box"><span>${trialBadge(v)} ${trialLine(v)}</span>
        <div class="row">
          ${orderLink(v)}
          <button type="button" class="btn small" id="t-return">반품</button>
          <button type="button" class="btn small primary" id="t-confirm">구매확정</button>
        </div></div>`
        : ""
    }
    ${urlField("f", v.url)}
    <label class="f">제품명 *<input id="f-name" required aria-required="true" value="${esc(v.name)}" placeholder="예: 옥스포드 버튼다운 셔츠"></label>
    ${photoField("f", "(작게 줄여서 저장됩니다)")}
    <div class="grid2">
      <label class="f">브랜드<input id="f-brand" value="${esc(v.brand)}"></label>
      <label class="f">분류<select id="f-cat">${options(
        CATS.map((c) => [c.k, c.n]),
        v.category,
      )}</select></label>
      ${priceFields("f", v)}
      <div class="f">
        <label for="f-date">구매일 <span class="hint">(모르면 비워 두세요)</span></label>
        <div class="row">
          <input id="f-date" class="fill" type="date" value="${esc(v.purchased)}">
          <button type="button" class="btn small" id="f-today">오늘</button>
          <button type="button" class="btn small" id="f-clear">비우기</button>
        </div>
      </div>
      <label class="f">사이즈<input id="f-size" value="${esc(v.size)}"></label>
      <label class="f">색상<input id="f-color" value="${esc(v.color)}"></label>
      <label class="f span-all">구입처<input id="f-shop" list="shop-list" autocomplete="off" value="${esc(v.shop || "")}" placeholder="예: 무신사, 크림, 백화점 매장"></label>
      ${shopDatalist()}
    </div>
    ${stepperField("f-worn", "실착 횟수", Math.max(0, calWorn + (v.wornAdj || 0)))}
    ${stepperField("f-wash", "세탁 횟수", Math.max(0, calWash + (v.washAdj || 0)))}
    <div class="f"><span id="f-season-label">입는 계절 <span class="hint">(여러 개 선택 가능)</span></span>${seasonChips("data-fs", "f", v.seasons || [])}</div>
    <div class="f"><span id="f-rebuy-label">다시 산다면? <span class="hint">(입어 보고 마음이 정해지면 골라 두세요. 다시 누르면 지움)</span></span>
      <div class="chips" role="group" aria-labelledby="f-rebuy-label">${REBUY.map(
        ([k, n]) => `<button type="button" class="chip" data-rebuy="${k}" aria-pressed="${v.rebuy === k}">${n}</button>`,
      ).join("")}</div></div>
    <label class="f">메모<textarea id="f-memo" rows="2">${esc(v.memo)}</textarea></label>
    <label class="check"><input type="checkbox" id="f-sold" ${v.sold ? "checked" : ""}>판매완료 (팔았거나 처분한 옷)</label>
    <div class="grid2" id="sold-box" ${v.sold ? "" : "hidden"}>
      <label class="f">판매가 (원)<input id="f-sprice" inputmode="numeric" value="${esc(v.soldPrice ?? "")}" placeholder="0"></label>
      <label class="f">판매일<input id="f-sdate" type="date" value="${esc(v.soldDate)}"></label>
    </div>
    <div class="actions">
      <div>${id ? `<button type="button" class="btn danger" id="del">삭제</button><button type="button" class="btn" id="dup">복제</button>` : ""}</div>
      <div><button type="button" class="btn" id="cancel">취소</button><button type="submit" class="btn primary" id="f-submit">${id ? "저장" : "등록"}</button></div>
    </div>
    <div id="confirm-slot"></div>
  </form>`,
    id || preset ? "#f-name" : "#f-url",
  );
  if (preset) markDirty(); // 복사본은 아직 저장되지 않은 내용
  const $ = (s) => root.querySelector(s);
  $("#cancel").onclick = closeModal;
  $("#f-today").onclick = () => {
    $("#f-date").value = todayStr();
    markDirty();
  };
  $("#f-clear").onclick = () => {
    $("#f-date").value = "";
    markDirty();
  };
  const setPhoto = bindPhoto(root, "f", v);
  bindUrlFill(root, "f", setPhoto);
  bindPrice(root, "f");
  bindSeasonChips(root, "[data-fs]");
  root.querySelectorAll("[data-rebuy]").forEach((b) => {
    b.onclick = () => {
      v.rebuy = v.rebuy === b.dataset.rebuy ? "" : b.dataset.rebuy; // 같은 것을 다시 누르면 지움
      root.querySelectorAll("[data-rebuy]").forEach((x) => x.setAttribute("aria-pressed", x.dataset.rebuy === v.rebuy));
      markDirty();
    };
  });
  const readWorn = bindStepper(root, "f-worn", calWorn, "캘린더", "(캘린더에 기록하지 않고 입은 횟수도 적어 두세요)");
  const readWash = bindStepper(root, "f-wash", calWash, "세탁 탭", "(세탁 탭에 기록하기 전에 빤 횟수도 적어 두세요)");
  $("#f-sold").onchange = (e) => {
    $("#sold-box").hidden = !e.target.checked;
    if (e.target.checked && !$("#f-sdate").value) $("#f-sdate").value = todayStr();
  };
  const readForm = () => {
    const price = digits($("#f-price").value);
    const soldPrice = digits($("#f-sprice").value);
    const sold = $("#f-sold").checked;
    const doc = {
      name: $("#f-name").value.trim(),
      brand: $("#f-brand").value.trim(),
      category: $("#f-cat").value,
      price: price ? Number(price) : null,
      ...readPriceExtra(root, "f"),
      purchased: $("#f-date").value,
      rebuy: v.rebuy || "",
      seasons: readSeasons(root, "[data-fs]"),
      size: $("#f-size").value.trim(),
      color: $("#f-color").value.trim(),
      shop: $("#f-shop").value.trim(),
      memo: $("#f-memo").value.trim(),
      wornAdj: readWorn() - calWorn,
      washAdj: readWash() - calWash,
      sold,
      soldPrice: sold && soldPrice ? Number(soldPrice) : null,
      soldDate: sold ? $("#f-sdate").value : "",
      photo: safePhoto(v.photo),
      url: safeUrl($("#f-url").value.trim()),
      createdAt: v.createdAt || Date.now(),
    };
    // 주문에서 넘어온 정보(시착 중 표시·주문번호)는 그대로 유지
    if (v.trial) doc.trial = v.trial;
    if (v.orderNo) doc.orderNo = v.orderNo;
    if (v.orderUrl) doc.orderUrl = v.orderUrl;
    return doc;
  };
  if (id && v.trial) {
    $("#t-confirm").onclick = () => {
      closeModal();
      confirmCloth(id);
    };
    $("#t-return").onclick = () => {
      closeModal();
      openReturn(id);
    };
  }
  if (id) {
    $("#del").onclick = () => {
      const slot = $("#confirm-slot");
      slot.innerHTML = `<div class="confirm" role="alert">이 옷과 캘린더의 착용 기록에서 모두 지워집니다. 팔았다면 삭제 대신 '판매완료'를 체크하면 기록이 남습니다.
        <button type="button" class="btn danger small" id="del-yes">삭제할게요</button></div>`;
      slot.querySelector("#del-yes").onclick = async () => {
        const undo = clothSnapshot(id);
        closeModal();
        if (await guard(store.deleteCloth(id))) toast("옷을 삭제했습니다.", () => restoreCloth(undo));
      };
      slot.querySelector("#del-yes").focus();
    };
    $("#dup").onclick = () => {
      const c = readForm();
      openEditor(null, {
        ...c,
        name: c.name ? c.name + " (복사)" : "",
        sold: false,
        soldPrice: "",
        soldDate: "",
        wornAdj: 0,
        washAdj: 0,
        createdAt: 0,
        trial: null,
        orderNo: "",
        orderUrl: "",
      });
      toast("복사본입니다. 다른 점만 고쳐서 등록하세요.");
    };
  }
  $("#ed").onsubmit = async (e) => {
    e.preventDefault();
    const doc = readForm();
    if (!doc.name) return fieldError($("#f-name"), "제품명을 입력하세요.");
    // 저장에 성공한 뒤에 창을 닫음 (실패하면 입력한 내용이 그대로 남음)
    $("#f-submit").disabled = true;
    if (await guard(store.saveCloth(id || newId("c"), doc))) {
      closeModal();
      toast(id ? "수정했습니다." : "옷장에 추가했습니다.");
    } else $("#f-submit").disabled = false;
  };
}

// 삭제 되돌리기용: 옷과 그 옷이 들어 있던 착용·세탁 기록을 기억해 둠
function clothSnapshot(id) {
  return {
    id,
    cloth: cleanCloth(S.clothes[id]),
    wearDays: Object.keys(S.wears).filter((day) => S.wears[day].includes(id)),
    washes: Object.entries(S.washes).flatMap(([day, items]) => items.filter((w) => w.id === id).map((w) => [day, w])),
  };
}
async function restoreCloth({ id, cloth, wearDays, washes }) {
  if (!(await guard(store.saveCloth(id, cloth)))) return; // 사진도 함께 다시 저장됨
  for (const day of wearDays) {
    const cur = S.wears[day] || [];
    if (cur.includes(id)) continue;
    S.wears[day] = [...cur, id];
    if (!(await guard(store.setWear(day, S.wears[day])))) return;
  }
  for (const [day, w] of washes) {
    const cur = S.washes[day] || [];
    if (cur.some((x) => x.id === id)) continue;
    S.washes[day] = [...cur, w];
    if (!(await guard(store.setWash(day, S.washes[day])))) return;
  }
  refresh();
  toast("삭제를 되돌렸습니다.");
}

/* ---------- 상품 링크 칸 동작: 주소를 넣으면 상품 정보를 채움 ---------- */
// setPhoto: 가져온 사진을 받는 함수
function bindUrlFill(root, px, setPhoto) {
  const $ = (s) => root.querySelector(`#${px}-${s}`);
  const url = $("url");
  const btn = $("fetch");
  const msg = $("url-msg");
  const open = $("open");
  const syncOpen = () => {
    const u = safeUrl(url.value.trim());
    open.hidden = !u;
    if (u) open.href = u;
    else open.removeAttribute("href");
  };
  syncOpen();
  url.addEventListener("input", syncOpen);
  if (!S.fetchOn) {
    // 백업·설정에서 꺼 둔 경우: 주소를 외부로 보내지 않고 링크 저장·열기만
    btn.hidden = true;
    $("url-hint").textContent = "(저장해 두면 카드에서 바로 열 수 있습니다. 자동 불러오기는 [백업·설정]에서 켤 수 있습니다)";
    return;
  }
  let job = null; // 진행 중인 불러오기 (중단용)
  const run = async () => {
    if (job) return job.abort(); // 불러오는 중에 다시 누르면 중단
    const u = safeUrl(url.value.trim());
    syncOpen();
    if (!u) return (msg.textContent = "https://로 시작하는 주소를 넣어 주세요.");
    const mine = (job = new AbortController());
    const alive = () => root.contains(btn) && !mine.signal.aborted;
    btn.textContent = "중단";
    msg.textContent = "상품 정보를 불러오는 중…";
    const filled = [];
    const fill = (key, val, label, onlyEmpty) => {
      const el = $(key);
      if (!el || !val || (onlyEmpty && el.value.trim())) return;
      el.value = val;
      filled.push(label);
    };
    const p = await fetchProduct(u, (t) => alive() && (msg.textContent = t), mine.signal);
    if (p && alive()) {
      fill("name", p.name, "이름");
      fill("cat", guessCat(p.name), "분류");
      fill("brand", p.brand, "브랜드");
      // 상품 페이지의 가격은 할인 전 금액이므로 상품가 칸에 넣고, 최종 결제가를 다시 계산 (위시처럼 상품가 칸이 없으면 가격 칸에)
      const priceKey = $("listPrice") ? "listPrice" : "price";
      if (p.price) {
        fill(priceKey, p.price, priceKey === "listPrice" ? "상품가" : "가격");
        $(priceKey).dispatchEvent(new Event("input", { bubbles: true }));
      }
      fill("color", p.color, "색상", true);
      fill("shop", p.shop, "구입처", true);
      if (p.image) {
        msg.textContent = "사진을 가져오는 중…";
        try {
          const photo = await urlToPhoto(p.image, mine.signal);
          if (alive()) {
            setPhoto(photo);
            filled.push("사진");
          }
        } catch (e) {}
      }
    }
    if (!root.contains(btn)) return; // 그 사이 창이 닫힘
    job = null;
    btn.textContent = "불러오기";
    if (filled.length) markDirty();
    msg.textContent = filled.length
      ? `${filled.join(", ")}을(를) 채웠습니다. 맞는지 한 번 확인해 주세요.`
      : mine.signal.aborted
        ? "불러오기를 중단했습니다."
        : "정보를 가져오지 못했습니다. 잠시 후 [불러오기]를 한 번 더 눌러 보세요. 계속 안 되면 직접 입력해 주세요.";
  };
  btn.onclick = run;
  url.addEventListener("paste", () => setTimeout(() => job || run(), 0));
  url.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.isComposing) {
      e.preventDefault();
      if (!job) run();
    }
  });
}

/* ---------- 상품 페이지에서 정보 읽기 (og 태그 / JSON-LD) ---------- */
const CAT_GUESS = [
  ["outer", /(코트|자켓|재킷|패딩|점퍼|블루종|가디건|카디건|베스트|조끼|아우터|블레이저|트렌치|무스탕|jacket|coat|parka|blazer|cardigan)/i],
  ["shoes", /(스니커즈|운동화|구두|로퍼|부츠|샌들|슬리퍼|슬립온|더비|뮬|sneaker|shoes|boots|loafer|sandal)/i],
  ["bag", /(가방|백팩|토트백|숄더백|크로스백|클러치|파우치|에코백|backpack|tote|bag)/i],
  ["bottom", /(팬츠|바지|청바지|슬랙스|스커트|치마|쇼츠|반바지|조거|레깅스|pants|jeans|skirt|shorts|trousers)/i],
  [
    "acc",
    /(모자|볼캡|비니|버킷햇|목걸이|반지|귀걸이|팔찌|벨트|머플러|스카프|장갑|양말|시계|선글라스|안경|beanie|hat|cap|belt|scarf|necklace)/i,
  ],
  ["top", /(셔츠|티셔츠|맨투맨|후드|후디|니트|스웨터|블라우스|나시|슬리브리스|폴로|스웻|shirt|tee|hoodie|knit|sweater|blouse)/i],
];
const guessCat = (t) => (CAT_GUESS.find(([, re]) => re.test(t || "")) || [""])[0];
const SITE_BRAND = { "polyteru-store.com": "Polyteru" };
// 구입처 이름 (없으면 og:site_name → 도메인 순)
const SITE_NAME = {
  "kream.co.kr": "KREAM",
  "musinsa.com": "무신사",
  "store.musinsa.com": "무신사",
  "29cm.co.kr": "29CM",
  "wconcept.co.kr": "W컨셉",
  "polyteru-store.com": "폴리테루 공식몰",
  "coupang.com": "쿠팡",
  "smartstore.naver.com": "네이버 스마트스토어",
  "ssfshop.com": "SSF샵",
  "thehandsome.com": "더한섬닷컴",
};
const TITLE_SPLIT = /\s+[|｜]\s+/; // "상품명 | 쇼핑몰" 형태의 구분자
const absUrl = (u, base) => {
  try {
    return u ? new URL(u, base).href : "";
  } catch (e) {
    return "";
  }
};
function parseProduct(html, base) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const meta = (...keys) => {
    for (const k of keys) {
      const m = doc.querySelector(`meta[property="${k}"],meta[name="${k}"],meta[itemprop="${k}"]`);
      const c = m && m.getAttribute("content");
      if (c && c.trim()) return c.trim();
    }
    return "";
  };
  // JSON-LD에서 Product 찾기
  let ld = {};
  const walk = (o) => {
    if (!o || typeof o !== "object") return;
    if (Array.isArray(o)) return o.forEach(walk);
    if (o["@graph"]) walk(o["@graph"]);
    if ([].concat(o["@type"] || []).includes("Product") && !ld.name) ld = o;
  };
  doc.querySelectorAll('script[type="application/ld+json"]').forEach((s) => {
    try {
      walk(JSON.parse(s.textContent.replace(/[\u0000-\u001f]+/g, " ")));
    } catch (e) {}
  });
  const offer = [].concat(ld.offers || [])[0] || {};
  const img = [].concat(ld.image || [])[0];
  let host = "";
  try {
    host = new URL(base).hostname.replace(/^www\./, "");
  } catch (e) {}
  const ldBrand = typeof ld.brand === "string" ? ld.brand : (ld.brand && ld.brand.name) || "";
  const brand = String(ldBrand).trim() || meta("product:brand", "og:brand", "brand") || SITE_BRAND[host] || "";
  const price = offer.price || offer.lowPrice || meta("product:sale_price:amount", "product:price:amount", "og:price:amount", "price");
  const priceNum = Math.round(Number(String(price || "").replace(/[^\d.]/g, "")) || 0);

  let name = String(ld.name || meta("og:title", "twitter:title") || doc.title || "").trim();
  // 크림: 한글 상품명(탭 제목) 우선
  if (host.endsWith("kream.co.kr") && doc.title) {
    name =
      doc.title
        .split(TITLE_SPLIT)[0]
        .replace(/\s*정품\s*안심\s*거래\s*$/, "")
        .trim() || name;
  }
  name = name
    .split(TITLE_SPLIT)[0]
    .replace(/\s+[-–]\s+[^-–]*(후기|사이즈|리뷰|구매)[^-–]*$/, "")
    .trim();
  // "(10.31 PM6:00)", "[예약]" 같은 발매 표기 제거
  name = name
    .replace(/^\([^)]*\d[^)]*\)\s*/, "")
    .replace(/^\[[^\]]*(입고|발매|예약|오픈|\d+\/\d+)[^\]]*\]\s*/, "")
    .trim();
  // "... - black" 처럼 끝에 붙은 색상 분리
  let colorTail = "";
  const tail = name.match(/\s+-\s+([A-Za-z가-힣 ]{2,20})$/);
  if (tail) {
    colorTail = tail[1].trim();
    name = name.slice(0, tail.index).trim();
  }
  return {
    name,
    shop: SITE_NAME[host] || SITE_NAME[host.split(".").slice(-2).join(".")] || meta("og:site_name") || host,
    brand: String(brand || "").trim(),
    price: priceNum > 0 ? String(priceNum) : "",
    color: (typeof ld.color === "string" ? ld.color : meta("product:color")) || colorTail,
    image: absUrl(
      (typeof img === "string" ? img : img && img.url) || meta("og:image", "og:image:url", "og:image:secure_url", "twitter:image"),
      base,
    ),
  };
}
// ?size=, utm 등 꼬리표를 뗀 주소 (상품 정보는 같음)
function cleanProductUrl(u) {
  try {
    const x = new URL(u);
    x.hash = "";
    if (/(^|\.)kream\.co\.kr$/.test(x.hostname)) x.search = "";
    else
      ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid", "gclid", "size"].forEach((k) =>
        x.searchParams.delete(k),
      );
    return x.href;
  } catch (e) {
    return u;
  }
}
// 시간 제한과 중단 신호(cancel)가 있는 fetch
function timedFetch(url, ms, cancel, opts = {}) {
  const c = new AbortController();
  const timer = setTimeout(() => c.abort(), ms);
  const stop = () => c.abort();
  if (cancel) {
    if (cancel.aborted) c.abort();
    else cancel.addEventListener("abort", stop, { once: true });
  }
  return fetch(url, { ...opts, signal: c.signal }).finally(() => {
    clearTimeout(timer);
    if (cancel) cancel.removeEventListener("abort", stop);
  });
}
// 상품 페이지 가져오기. 느린 사이트(크림 등)는 중계 서비스가 시간 초과로 실패할 때가 있어 경로를 바꿔 가며 다시 시도.
// 최악의 경우에도 약 1분 30초 안에 끝나고, 그 전에 [중단]으로 멈출 수 있음
const FETCH_FIRST_MS = 25000;
const FETCH_RETRY_MS = 20000;
const FETCH_ALT_MS = 10000;
async function fetchProduct(url, onStep = () => {}, cancel) {
  const clean = cleanProductUrl(url);
  const jina = async (target, ms) => {
    const r = await timedFetch("https://r.jina.ai/" + target, ms, cancel, {
      headers: { "X-Return-Format": "html", "X-Timeout": String(Math.round(ms / 1000) - 5) },
    });
    if (!r.ok) throw 0;
    return parseProduct(await r.text(), url);
  };
  const tries = [
    () => jina(clean, FETCH_FIRST_MS),
    async () => {
      onStep("다시 시도하는 중… (1/2)");
      await sleep(1500);
      return jina(clean, FETCH_RETRY_MS);
    },
    async () => {
      if (clean === url) throw 0;
      onStep("다시 시도하는 중… (2/2)");
      return jina(url, FETCH_RETRY_MS);
    },
    async () => {
      onStep("다른 경로로 시도하는 중…");
      const r = await timedFetch("https://api.allorigins.win/raw?url=" + encodeURIComponent(clean), FETCH_ALT_MS, cancel);
      if (!r.ok) throw 0;
      return parseProduct(await r.text(), url);
    },
    async () => {
      const r = await timedFetch("https://api.microlink.io/?url=" + encodeURIComponent(clean), FETCH_ALT_MS, cancel);
      const j = await r.json();
      if (j.status !== "success") throw 0;
      const d = j.data || {};
      return {
        name: String(d.title || "")
          .split(TITLE_SPLIT)[0]
          .trim(),
        shop: d.publisher || "",
        brand: "",
        price: "",
        color: "",
        image: (d.image && d.image.url) || "",
      };
    },
  ];
  let best = null;
  for (const attempt of tries) {
    if (cancel && cancel.aborted) break;
    try {
      const p = await attempt();
      if (!p || (!p.name && !p.image)) continue;
      if (!best) best = p;
      else for (const k in p) if (!best[k] && p[k]) best[k] = p[k]; // 빈 칸만 보충
      if (best.name && best.image) break;
    } catch (e) {}
  }
  return best;
}
// 다른 사이트 이미지는 이미지 프록시를 거쳐 받아 와서 작게 줄여 저장
async function urlToPhoto(src, cancel) {
  const proxy = `https://wsrv.nl/?url=${encodeURIComponent(src)}&w=${THUMB_PX}&h=${THUMB_PX}&fit=inside&bg=white&output=jpg`;
  const r = await timedFetch(proxy, 12000, cancel);
  if (!r.ok) throw new Error("image");
  return compressImage(await r.blob());
}

