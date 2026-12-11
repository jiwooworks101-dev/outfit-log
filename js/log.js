/* ---------- 화면: 캘린더 ---------- */
const CAL_NAMES_MAX = 3; // 날짜 칸에 보여 줄 옷 이름 수 (넓은 화면)
const CAL_DOTS_MAX = 4; // 날짜 칸에 보여 줄 색 점 수 (좁은 화면)
const calView = $id("view-cal");

// 기록 탭 위쪽의 화면 바꾸기 (착용 캘린더 / 세탁)
const logSeg = () =>
  `<div class="seg" role="group" aria-label="기록 종류">${[
    ["cal", "착용 캘린더"],
    ["wash", "세탁"],
  ]
    .map(([k, n]) => `<button type="button" data-act="lmode" data-v="${k}" aria-pressed="${S.logMode === k}">${n}</button>`)
    .join("")}</div>`;

/* ---------- 빠른 기록: 최근 코디 그대로 · 코디 세트 (기록 탭·홈 공통) ---------- */
// 기준일보다 앞선 날 중 가장 최근에 기록한 코디 {day, items}
function lastOutfitBefore(day) {
  const live = (d) => (S.wears[d] || []).filter((id) => S.clothes[id] && !S.clothes[id].sold);
  const days = Object.keys(S.wears)
    .filter((d) => d < day && live(d).length)
    .sort();
  const d = days[days.length - 1];
  return d ? { day: d, items: live(d) } : null;
}
// 저장한 코디 세트 (판매·삭제된 옷은 빼고, 남은 옷이 있는 세트만). 최근에 만든 순
const setList = () =>
  Object.entries(S.sets)
    .map(([id, v]) => ({ id, ...v, items: v.items.filter((x) => S.clothes[x] && !S.clothes[x].sold) }))
    .filter((s) => s.items.length)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
// 그날 기록에 옷들을 더함 (이미 있는 옷은 그대로). 되돌리기 가능
async function applyOutfit(day, ids, msg, rerender) {
  if (!canWrite() || !ids || !ids.length) return;
  const prev = (S.wears[day] || []).filter((x) => S.clothes[x]);
  const next = [...new Set([...prev, ...ids])];
  if (next.length === prev.length) return toast("이미 모두 기록되어 있습니다.");
  S.wears[day] = next;
  rerender();
  if (await guard(store.setWear(day, next)))
    toast(msg, async () => {
      if (prev.length) S.wears[day] = prev;
      else delete S.wears[day];
      rerender();
      await guard(store.setWear(day, prev));
    });
}
function useSet(id, day, rerender) {
  const s = setList().find((x) => x.id === id);
  if (s) applyOutfit(day, s.items, `"${s.name}" 세트를 ${kdate(parse(day))}에 기록했습니다.`, rerender);
}
// withManage: 세트 저장·삭제 버튼까지 보여 줌 (기록 탭)
function quickRecordHtml(day, withManage) {
  const last = lastOutfitBefore(day);
  const sets = setList();
  const selected = (S.wears[day] || []).filter((id) => S.clothes[id]);
  const lastBtn = last
    ? `<button type="button" class="btn small" data-act="lastOutfit" data-d="${last.day}">↺ ${shortDate(last.day)} 코디 그대로 (${last.items.length}벌)</button>`
    : "";
  const setBtns = sets
    .map(
      (s) => `<span class="set-chip"><button type="button" class="chip" data-act="useSet" data-id="${esc(s.id)}" title="${esc(
        s.items.map((i) => S.clothes[i].name).join(", "),
      )}">${esc(s.name)} <span class="num">${s.items.length}벌</span></button>${
        withManage ? `<button type="button" class="link-btn" data-act="delSet" data-id="${esc(s.id)}" aria-label="${esc(s.name)} 세트 삭제">×</button>` : ""
      }</span>`,
    )
    .join("");
  const sameSet = sets.some((s) => s.items.length === selected.length && s.items.every((i) => selected.includes(i)));
  const saveBtn =
    withManage && selected.length >= 2 && !sameSet
      ? `<button type="button" class="btn small" data-act="saveSet">＋ 고른 ${selected.length}벌을 코디 세트로 저장</button>`
      : "";
  if (!lastBtn && !setBtns && !saveBtn)
    return withManage ? `<p class="status">자주 입는 조합은 옷을 고른 뒤 코디 세트로 저장해 두면 다음부터 한 번에 기록할 수 있습니다.</p>` : "";
  return `<div class="quick-rec"><span class="cat">빠른 기록</span><div class="chips">${lastBtn}${setBtns}${saveBtn}</div></div>`;
}
function openSetSave(day) {
  if (!canWrite()) return;
  const items = (S.wears[day] || []).filter((id) => S.clothes[id]);
  const root = openModal(
    `<form class="modal" id="set-form" novalidate>
      <h2 id="modal-title">코디 세트로 저장</h2>
      <p class="status">${esc(items.map((id) => S.clothes[id].name).join(" · "))}</p>
      <label class="f">세트 이름<input id="set-name" placeholder="예: 출근 기본, 주말 산책" autocomplete="off"></label>
      <div class="row-end"><button type="button" class="btn" id="set-cancel">취소</button><button type="submit" class="btn primary">저장</button></div>
    </form>`,
    "#set-name",
  );
  root.querySelector("#set-cancel").onclick = closeModal;
  root.querySelector("#set-form").onsubmit = async (e) => {
    e.preventDefault();
    const input = root.querySelector("#set-name");
    const name = input.value.trim();
    if (!name) return fieldError(input, "세트 이름을 입력하세요.");
    const id = newId("s");
    const v = { name, items, createdAt: Date.now() };
    S.sets[id] = v;
    closeModal();
    refresh();
    if (await guard(store.saveSet(id, v))) toast(`"${name}" 세트를 저장했습니다.`);
  };
}
async function deleteSet(id) {
  const v = S.sets[id];
  if (!v || !canWrite()) return;
  delete S.sets[id];
  refresh();
  if (await guard(store.deleteSet(id)))
    toast(`"${v.name}" 세트를 지웠습니다.`, async () => {
      S.sets[id] = v;
      refresh();
      await guard(store.saveSet(id, v));
    });
}

function dayCell(d, key, ctx) {
  const items = (S.wears[key] || []).filter((id) => S.clothes[id]);
  const look = !!S.looks[key];
  const color = (id) => `--cc:var(${catOf(S.clothes[id].category).c})`;
  const cls = ["day", d.getMonth() !== ctx.month ? "out" : "", key === ctx.today ? "today" : "", key === S.sel ? "sel" : ""]
    .filter(Boolean)
    .join(" ");
  return `<button type="button" class="${cls}" data-act="day" data-d="${key}" tabindex="${key === ctx.tabStop ? 0 : -1}"
      aria-pressed="${key === S.sel}" ${key === ctx.today ? 'aria-current="date"' : ""}
      aria-label="${kdate(d)} ${items.length}벌${look ? " · 코디 사진 있음" : ""}">
    <span class="d">${d.getDate()}${look ? `<span class="cam" aria-hidden="true">📷</span>` : ""}</span>
    ${items
      .slice(0, CAL_NAMES_MAX)
      .map((id) => `<span class="w" style="${color(id)}">${esc(S.clothes[id].name)}</span>`)
      .join("")}
    ${items.length > CAL_NAMES_MAX ? `<span class="more">+${items.length - CAL_NAMES_MAX}</span>` : ""}
    ${
      items.length
        ? `<span class="dots" aria-hidden="true">${items
            .slice(0, CAL_DOTS_MAX)
            .map((id) => `<i style="${color(id)}"></i>`)
            .join("")}${items.length > CAL_DOTS_MAX ? "+" + (items.length - CAL_DOTS_MAX) : ""}</span>`
        : ""
    }
  </button>`;
}
function renderCal() {
  const m = S.calMonth;
  const first = startOfWeek(m);
  const today = todayStr();
  const days = [];
  for (let i = 0; i < 42; i++) {
    const d = addDays(first, i);
    if (i === 35 && d.getMonth() !== m.getMonth()) break; // 여섯째 주가 통째로 다음 달이면 생략
    days.push(d);
  }
  const keys = days.map(ymd);
  // 날짜 칸은 방향키로 옮겨 다니므로 Tab 으로는 한 칸만 거침: 선택한 날 → 오늘 → 1일
  const tabStop = keys.includes(S.sel) ? S.sel : keys.includes(today) ? today : ymd(m);
  const ctx = { month: m.getMonth(), today, tabStop };
  const picked = (S.wears[S.sel] || []).filter((id) => S.clothes[id]).length;
  const hasClothes = Object.keys(S.clothes).length > 0;
  const title = `${m.getFullYear()}년 ${m.getMonth() + 1}월`;
  calView.innerHTML = `<div class="stack">
    ${logSeg()}
    <div class="toolbar">
      <div class="calhead">
        <button type="button" class="icon-btn" data-act="prevMonth" id="pm" aria-label="이전 달">‹</button>
        <h2>${title}</h2>
        <button type="button" class="icon-btn" data-act="nextMonth" id="nm" aria-label="다음 달">›</button>
      </div>
      <span class="grow"></span>
      <button type="button" class="btn small" data-act="thisMonth" id="tm">오늘</button>
    </div>
    <div class="calwrap">
      <div class="cal" role="group" aria-label="${title} 달력. 방향키로 날짜를 옮기고 Enter로 선택합니다">
        ${DOW.map((d) => `<div class="dow ${d === "일" ? "sun" : ""}" aria-hidden="true">${d}</div>`).join("")}
        ${days.map((d, i) => dayCell(d, keys[i], ctx)).join("")}
      </div>
    </div>
    <div class="picker">
      <div class="toolbar"><h3>${kdate(parse(S.sel))}에 입은 옷</h3><span class="grow"></span><span class="status">${picked}벌 선택</span></div>
      ${hasClothes ? quickRecordHtml(S.sel, true) : ""}
      ${lookHtml(S.sel, S.looks[S.sel])}
      ${
        hasClothes
          ? `${searchBox("pickQ", "입은 옷 검색", "입은 옷 검색 (이름, 브랜드, 색상)", S.pickQ)}<div id="pick-list"></div>`
          : `<div class="empty">먼저 옷장 탭에서 옷을 등록하면 여기서 골라 기록할 수 있습니다.</div>`
      }
    </div>
  </div>`;
  renderPickList();
}
// 고를 수 있는 옷 버튼을 분류별로 묶은 HTML (캘린더·세탁 공통). show(id, v): 보여 줄 옷인지, button(id, v): 버튼 HTML
function pickGroups(q, show, button) {
  const groups = CATS.map((c) => ({
    c,
    items: Object.entries(S.clothes)
      .filter(([id, v]) => v.category === c.k && show(id, v) && matchQuery(v, q))
      .sort((a, b) => byName(a[1], b[1])),
  })).filter((g) => g.items.length);
  return groups
    .map((g) => `<div class="group">${catTag(g.c.k)}<div class="picks">${g.items.map(([id, v]) => button(id, v)).join("")}</div></div>`)
    .join("");
}
const QUICK_MAX = 10; // 맨 위 "최근·자주 입은 옷"에 보여 줄 수
const QUICK_RECENT_DAYS = 14; // 이 기간 안에 입은 옷을 "최근"으로 봄
// 빨리 고르기용 목록: 최근에 입은 옷(최근 순) → 많이 입은 옷 순.
// 지금 고르고 있는 날짜의 기록은 빼고 계산해서, 옷을 누를 때마다 순서가 바뀌지 않게 함
function quickPicks(show) {
  const last = {}; // 옷 → 마지막으로 입은 날
  const count = {}; // 옷 → 입은 횟수 (캘린더 기록 + 직접 입력분)
  for (const [id, v] of Object.entries(S.clothes)) if (v.wornAdj > 0) count[id] = v.wornAdj;
  for (const [day, items] of Object.entries(S.wears)) {
    if (day === S.sel) continue;
    for (const id of new Set(items)) {
      if (!S.clothes[id]) continue;
      count[id] = (count[id] || 0) + 1;
      if (!last[id] || day > last[id]) last[id] = day;
    }
  }
  const since = ymd(addDays(new Date(), -QUICK_RECENT_DAYS));
  const recent = (id) => (last[id] || "") >= since;
  return Object.keys(count)
    .filter((id) => !S.clothes[id].sold && show(id, S.clothes[id]))
    .sort(
      (a, b) =>
        recent(b) - recent(a) ||
        (recent(a) ? (last[b] || "").localeCompare(last[a] || "") : 0) ||
        count[b] - count[a] ||
        byName(S.clothes[a], S.clothes[b]),
    )
    .slice(0, QUICK_MAX);
}
function renderPickList() {
  const box = $id("pick-list");
  if (!box) return;
  const selected = (S.wears[S.sel] || []).filter((id) => S.clothes[id]);
  const q = S.pickQ.trim();
  // 분류 칩: 고를 옷이 있는 분류만
  const cats = CATS.filter((c) => Object.values(S.clothes).some((v) => v.category === c.k && !v.sold));
  if (!cats.some((c) => c.k === S.pickCat)) S.pickCat = "all";
  const inCat = (v) => S.pickCat === "all" || v.category === S.pickCat;
  const show = (id, v) => (selected.includes(id) || !v.sold) && inCat(v);
  // where: 같은 옷이 여러 묶음에 나올 수 있어 어느 묶음의 버튼인지 표시 ("sel"=선택한 옷, "quick"=최근·자주)
  const button = (id, v, where) => {
    const sub = subLine(v.color, v.size);
    const ph = photoSrc(v.photo);
    return `<button type="button" class="pick" data-act="pick" data-id="${esc(id)}" aria-pressed="${selected.includes(id)}" ${where ? `data-${where}` : ""}>
      ${ph ? `<img class="pick-img" src="${ph}" alt="" width="36" height="36" loading="lazy" decoding="async">` : `<span class="pick-img none"></span>`}
      <span class="pn"><span>${esc(v.name)}${v.brand && q ? ` <span class="pb">${esc(v.brand)}</span>` : ""}</span>${sub ? `<small>${sub}</small>` : ""}</span>
      ${v.sold ? `<span class="badge">판매</span>` : ""}</button>`;
  };
  const block = (title, ids, where) =>
    `<div class="group"><span class="cat">${title}</span><div class="picks">${ids.map((id) => button(id, S.clothes[id], where)).join("")}</div></div>`;
  const narrowed = q || S.pickCat !== "all";
  // 검색하거나 분류를 좁힌 동안에는, 이미 고른 옷을 맨 위에 따로 보여 줌 (다른 분류의 옷이 가려지므로)
  const selBlock = narrowed && selected.length ? block("선택한 옷", selected, "sel") : "";
  // 검색하지 않을 때: 최근·자주 입은 옷을 맨 위에 (전체 목록과 똑같으면 생략)
  const quick = q ? [] : quickPicks(show);
  const shown = Object.entries(S.clothes).filter(([id, v]) => show(id, v)).length;
  const quickBlock = quick.length && quick.length < shown ? block("최근·자주 입은 옷", quick, "quick") : "";
  const groups = pickGroups(q, show, button);
  const chips =
    cats.length > 1
      ? `<div class="chips" role="group" aria-label="분류로 좁히기">
          <button type="button" class="chip" data-act="pickCat" data-v="all" aria-pressed="${S.pickCat === "all"}">전체</button>
          ${cats.map((c) => `<button type="button" class="chip" data-act="pickCat" data-v="${c.k}" aria-pressed="${S.pickCat === c.k}">${c.n}</button>`).join("")}
        </div>`
      : "";
  box.innerHTML = `<div class="stack sm">${chips}${selBlock}${quickBlock}${
    groups || `<div class="empty">${q ? `"${esc(q)}"에 맞는 옷이 없습니다.` : "고를 수 있는 옷이 없습니다."}</div>`
  }</div>`;
}
async function togglePick(id) {
  if (!canWrite()) return;
  const cur = (S.wears[S.sel] || []).filter((x) => S.clothes[x]);
  if (!cur.includes(id) && S.clothes[id]?.sold) return toast("판매완료한 옷은 기록할 수 없습니다.");
  const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
  if (next.length) S.wears[S.sel] = next;
  else delete S.wears[S.sel];
  renderCal();
  await guard(store.setWear(S.sel, next));
}
function moveMonth(n) {
  S.calMonth = new Date(S.calMonth.getFullYear(), S.calMonth.getMonth() + n, 1);
  renderCal();
}

/* ---------- 코디 사진 (날짜별 1장) — 홈·캘린더 공통 ---------- */
function lookHtml(day, photo) {
  const src = photoSrc(photo);
  const label = esc(kdate(parse(day)));
  return `<div class="look">
    ${src ? `<button type="button" class="zoom-btn look-btn" data-act="zoom" data-cap="${label} 코디" aria-label="${label} 코디 사진 크게 보기"><img class="look-img" src="${src}" alt="${label} 코디 사진"></button>` : ""}
    <div class="look-actions">
      <button type="button" class="btn small" data-act="lookPick">${src ? "사진 바꾸기" : "📷 코디 사진 추가"}</button>
      ${src ? `<button type="button" class="btn small" data-act="lookDel">사진 빼기</button>` : ""}
    </div>
    <input type="file" accept="image/*" data-chg="lookFile" aria-label="코디 사진 파일" hidden>
  </div>`;
}
// dayOf(): 어느 날짜의 사진인지, rerender(): 바뀐 뒤 다시 그릴 화면
const lookActions = (dayOf, rerender) => ({
  lookPick(btn) {
    if (canWrite()) btn.closest(".look").querySelector('input[type="file"]').click();
  },
  async lookFile(input) {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    const day = dayOf();
    let photo;
    try {
      photo = await compressImage(file, LOOK_PX, 0.75);
    } catch (e) {
      return toast(BAD_PHOTO_MSG);
    }
    const prev = S.looks[day];
    S.looks[day] = photo;
    rerender();
    if (await guard(store.setLook(day, photo))) return toast("코디 사진을 저장했습니다.");
    if (prev) S.looks[day] = prev;
    else delete S.looks[day];
    rerender();
  },
  async lookDel() {
    if (!canWrite()) return;
    const day = dayOf();
    const prev = S.looks[day];
    const put = async (photo) => {
      if (photo) S.looks[day] = photo;
      else delete S.looks[day];
      rerender();
      return guard(store.setLook(day, photo || ""));
    };
    if (await put("")) toast("코디 사진을 뺐습니다.", () => put(prev));
    else {
      S.looks[day] = prev;
      rerender();
    }
  },
});

delegate(calView, {
  clearQ,
  pickQ: onSearch(
    (v) => (S.pickQ = v),
    () => renderPickList(),
  ),
  prevMonth: () => moveMonth(-1),
  nextMonth: () => moveMonth(1),
  thisMonth() {
    S.calMonth = startOfMonth(new Date());
    S.sel = todayStr();
    renderCal();
  },
  day(btn) {
    S.sel = btn.dataset.d;
    const d = parse(S.sel);
    if (d.getMonth() !== S.calMonth.getMonth()) S.calMonth = startOfMonth(d);
    renderCal();
  },
  pick: (btn) => togglePick(btn.dataset.id),
  lmode: (btn) => setLogMode(btn),
  lastOutfit: (btn) =>
    applyOutfit(S.sel, lastOutfitBefore(S.sel).items, `${shortDate(btn.dataset.d)} 코디를 ${kdate(parse(S.sel))}에 기록했습니다.`, () => renderCal()),
  useSet: (btn) => useSet(btn.dataset.id, S.sel, () => renderCal()),
  saveSet: () => openSetSave(S.sel),
  delSet: (btn) => deleteSet(btn.dataset.id),
  pickCat(btn) {
    S.pickCat = btn.dataset.v;
    renderCal();
  },
  ...lookActions(
    () => S.sel,
    () => renderCal(),
  ),
});
calView.addEventListener("keydown", (e) => {
  if (e.target.id === "pickQ") {
    // 검색칸에서 Enter: 결과의 첫 번째 옷을 바로 선택
    if (e.key !== "Enter" || e.isComposing) return;
    e.preventDefault();
    const first = calView.querySelector('#pick-list .pick:not([data-sel]):not([data-quick])[aria-pressed="false"]');
    if (first && S.pickQ) first.click();
    return;
  }
  // 날짜 칸: 방향키로 하루·일주일, PageUp/PageDown 으로 한 달 이동
  const day = e.target.closest(".day");
  if (!day) return;
  const cur = parse(day.dataset.d);
  const moves = {
    ArrowLeft: () => addDays(cur, -1),
    ArrowRight: () => addDays(cur, 1),
    ArrowUp: () => addDays(cur, -7),
    ArrowDown: () => addDays(cur, 7),
    PageUp: () => new Date(cur.getFullYear(), cur.getMonth() - 1, cur.getDate()),
    PageDown: () => new Date(cur.getFullYear(), cur.getMonth() + 1, cur.getDate()),
  };
  if (!moves[e.key]) return;
  e.preventDefault();
  const to = moves[e.key]();
  const sel = `.day[data-d="${ymd(to)}"]`;
  if (!calView.querySelector(sel) || e.key.startsWith("Page")) {
    S.calMonth = startOfMonth(to);
    renderCal();
  }
  calView.querySelector(sel)?.focus();
});

/* ---------- 화면: 세탁 ---------- */
const RECENT_WASH_DAYS = 20; // 최근 세탁 기록에 보여 줄 날짜 수
const WASH_TH_CHOICES = [1, 2, 3, 4, 5, 7, 10];
const washView = $id("view-wash");

const isWashRare = (v) => S.washRare.has(v.category);
function renderWash() {
  const wash = washInfo();
  const since = wearsSinceWash(wash);
  const owned = Object.entries(S.clothes).filter(([, v]) => !v.sold);
  const rows = owned
    .map(([id, v]) => ({
      id,
      v,
      n: totalWash(id, wash),
      since: since[id] || 0,
      last: (wash[id] || {}).last || "",
      method: mainMethod(wash[id]),
    }))
    .sort((a, b) => b.since - a.since || byName(a.v, b.v));
  const regular = rows.filter((r) => !isWashRare(r.v)); // 자주 세탁하는 옷: 알림 대상
  const rare = rows.filter((r) => isWashRare(r.v)); // 신발·가방 등: 알림 없이 따로 관리
  const need = regular.filter((r) => r.since >= S.washTh);
  const days = Object.keys(S.washes).sort().reverse().slice(0, RECENT_WASH_DAYS);
  const recCount = Object.values(S.washes).reduce((a, x) => a + x.length, 0);

  const needRow = (r) => {
    const ph = photoSrc(r.v.photo);
    return `<div class="need-row">${ph ? zoomImg(ph, r.v.name) : `<span class="noimg"></span>`}
      <div class="nm">${esc(r.v.name)}<span>세탁 후 ${r.since}회 착용${r.last ? ` · 마지막 세탁 ${shortDate(r.last)}` : " · 세탁 기록 없음"}</span></div>
      <button type="button" class="btn small" data-act="washNow" data-id="${esc(r.id)}" aria-label="${esc(r.v.name)} 오늘 세탁으로 기록">오늘 세탁</button></div>`;
  };
  // alerts: "세탁 필요" 표시를 붙일지 (가끔 세탁하는 품목에는 붙이지 않음)
  const table = (list, alerts) => `<div class="tablewrap"><table>
      <thead><tr><th scope="col">제품명</th><th scope="col">분류</th><th scope="col" class="r">세탁 횟수</th><th scope="col">마지막 세탁</th><th scope="col" class="r">세탁 후 착용</th><th scope="col">주 방법</th></tr></thead>
      <tbody>${list
        .map(
          (r) => `<tr>
    <td>${esc(r.v.name)}</td><td>${catTag(r.v.category)}</td>
    <td class="r num">${r.n}회</td><td class="num">${r.last ? shortDate(r.last) : "–"}</td>
    <td class="r num">${r.since}회${alerts && r.since >= S.washTh ? ` <span class="badge warn">세탁 필요</span>` : ""}</td>
    <td>${esc(r.method || "–")}</td></tr>`,
        )
        .join("")}</tbody></table></div>`;
  const logDay = (day) => `<div class="wlog-day">
    <button type="button" class="d" data-act="washDay" data-d="${day}" aria-label="${shortDate(day)} 기록 고치기">${shortDate(day)} (${DOW[parse(day).getDay()]})</button>
    <div class="its">${S.washes[day]
      .filter((w) => S.clothes[w.id])
      .map((w) => `<span>${esc(S.clothes[w.id].name)}<span class="wash-m">${WASH_N[w.m] || ""}</span></span>`)
      .join("")}</div></div>`;

  washView.innerHTML = `<div class="stack lg">
    <h2 class="sr-only">세탁</h2>
    ${logSeg()}
    <div class="picker">
      <div class="toolbar">
        <h3>세탁 기록</h3><span class="grow"></span>
        <input type="date" id="wash-date" data-chg="washDate" class="inline-date" value="${esc(S.washSel)}" aria-label="세탁한 날">
        <button type="button" class="btn small" data-act="washToday" id="wash-today">오늘</button>
        <select class="inline" id="wash-m" data-chg="washM" aria-label="세탁 방법">${options(
          WASH_M.map((x) => [x.k, x.n]),
          S.washM,
        )}</select>
      </div>
      <p class="status">빤 옷을 누르면 ${esc(kdate(parse(S.washSel)))}에 기록됩니다. 다시 누르면 취소됩니다. (${(S.washes[S.washSel] || []).length}벌 선택)</p>
      ${
        owned.length
          ? `${searchBox("washQ", "빤 옷 검색", "빤 옷 검색 (이름, 브랜드, 색상)", S.washQ)}<div id="wash-picks"></div>`
          : `<div class="empty">먼저 옷장 탭에서 옷을 등록하세요.</div>`
      }
    </div>
    <div class="toolbar">
      <h3 class="section-title">세탁이 필요한 옷 (${need.length})</h3><span class="grow"></span>
      <select class="inline compact" id="wash-th" data-chg="washTh" aria-label="세탁 알림 기준">${options(
        WASH_TH_CHOICES.map((n) => [n, `세탁 후 ${n}회 입으면 알림`]),
        S.washTh,
      )}</select>
    </div>
    ${need.length ? `<div class="need-list">${need.map(needRow).join("")}</div>` : `<div class="empty">지금은 세탁이 급한 옷이 없습니다.</div>`}
    <h3 class="section-title">옷별 세탁 현황</h3>
    ${regular.length ? table(regular, true) : rows.length ? `<div class="empty">자주 세탁하는 분류에 등록된 옷이 없습니다.</div>` : ""}
    <div class="toolbar">
      <h3 class="section-title">가끔 세탁하는 품목 (${rare.length})</h3><span class="grow"></span>
      ${
        rare.length
          ? `<button type="button" class="btn small" data-act="rareOpen" id="rare-btn" aria-expanded="${S.washRareOpen}">${S.washRareOpen ? "현황 접기 ▴" : "현황 보기 ▾"}</button>`
          : ""
      }
    </div>
    <p class="status">신발·가방처럼 자주 빨지 않는 분류입니다. 세탁 알림과 위 목록에서 빠지고, 빨았을 때는 그대로 기록할 수 있습니다. 아래에서 넣거나 뺄 분류를 고르세요.</p>
    <div class="chips" role="group" aria-label="가끔 세탁하는 분류">
      ${CATS.map((c) => `<button type="button" class="chip" data-act="rareCat" data-v="${c.k}" aria-pressed="${S.washRare.has(c.k)}">${c.n}</button>`).join("")}
    </div>
    ${S.washRareOpen && rare.length ? table(rare, false) : ""}
    <h3 class="section-title">최근 세탁 기록 (총 ${recCount}건)</h3>
    ${days.length ? `<div class="wlog">${days.map(logDay).join("")}</div>` : `<div class="empty">아직 세탁 기록이 없습니다. 위에서 빤 옷을 눌러 기록해 보세요.</div>`}
    <p class="status">세탁 후 착용 횟수는 캘린더 기록을 기준으로, 마지막 세탁일보다 뒤에 입은 날만 셉니다. 옷 편집 창에서 예전 세탁 횟수를 직접 더할 수 있습니다.</p>
  </div>`;
  renderWashPicks();
}
function renderWashPicks() {
  const box = $id("wash-picks");
  if (!box) return;
  const sel = S.washes[S.washSel] || [];
  const picked = (id) => sel.some((w) => w.id === id);
  const q = S.washQ.trim();
  const button = (id, v) => {
    const w = sel.find((x) => x.id === id);
    const sub = subLine(v.color, v.size);
    return `<button type="button" class="pick" data-act="washPick" data-id="${esc(id)}" aria-pressed="${!!w}">
      <span class="pn"><span>${esc(v.name)}</span>${sub ? `<small>${sub}</small>` : ""}</span>${w ? `<span class="wash-m">${WASH_N[w.m]}</span>` : ""}</button>`;
  };
  // 가끔 세탁하는 품목은 접어 둠. 단, 검색 중이거나 이미 고른 옷은 항상 보여 줌
  const hiddenRare = (id, v) => isWashRare(v) && !S.washRarePicks && !q && !picked(id);
  const groups = pickGroups(q, (id, v) => (!v.sold || picked(id)) && !hiddenRare(id, v), button);
  const rareCount = Object.values(S.clothes).filter((v) => !v.sold && isWashRare(v)).length;
  const rareToggle =
    rareCount && !q
      ? `<div><button type="button" class="btn small" data-act="rarePicks" id="rare-picks-btn" aria-expanded="${S.washRarePicks}">${
          S.washRarePicks ? "가끔 세탁하는 품목 접기 ▴" : `＋ 가끔 세탁하는 품목 ${rareCount}벌도 보기 ▾`
        }</button></div>`
      : "";
  const empty = q
    ? `"${esc(q)}"에 맞는 옷이 없습니다.`
    : rareCount
      ? "자주 세탁하는 분류에 등록된 옷이 없습니다."
      : "등록된 옷이 없습니다.";
  box.innerHTML = `<div class="stack sm">${groups || `<div class="empty">${empty}</div>`}${rareToggle}</div>`;
}
// onlyAdd: "오늘 세탁" 버튼 — 이미 기록돼 있으면 취소하지 않고 알려 주기만 함
async function toggleWash(day, id, onlyAdd) {
  if (!canWrite()) return;
  const cur = (S.washes[day] || []).filter((w) => S.clothes[w.id]);
  const has = cur.some((w) => w.id === id);
  if (has && onlyAdd) return toast("오늘 이미 세탁으로 기록되어 있습니다.");
  const next = has ? cur.filter((w) => w.id !== id) : [...cur, { id, m: S.washM }];
  if (next.length) S.washes[day] = next;
  else delete S.washes[day];
  renderWash();
  if ((await guard(store.setWash(day, next))) && onlyAdd) toast(`${S.clothes[id].name} — 오늘 세탁으로 기록했습니다 (${WASH_N[S.washM]}).`);
}

delegate(washView, {
  clearQ,
  lmode: (btn) => setLogMode(btn),
  washQ: onSearch(
    (v) => (S.washQ = v),
    () => renderWashPicks(),
  ),
  washDate(input) {
    if (!input.value) return;
    S.washSel = input.value;
    renderWash();
  },
  washToday() {
    S.washSel = todayStr();
    renderWash();
  },
  washM(sel) {
    S.washM = sel.value;
    setLS("wardrobe-washm", S.washM);
  },
  washTh(sel) {
    S.washTh = Number(sel.value) || 3;
    setLS("wardrobe-washth", String(S.washTh));
    renderWash();
  },
  rareOpen() {
    S.washRareOpen = !S.washRareOpen;
    renderWash();
  },
  rarePicks() {
    S.washRarePicks = !S.washRarePicks;
    renderWash();
  },
  rareCat(btn) {
    const k = btn.dataset.v;
    if (S.washRare.has(k)) S.washRare.delete(k);
    else S.washRare.add(k);
    setLS("wardrobe-washrare", JSON.stringify([...S.washRare]));
    renderWash();
  },
  washDay(btn) {
    S.washSel = btn.dataset.d;
    renderWash();
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    $id("wash-date").focus({ preventScroll: true });
  },
  washNow: (btn) => toggleWash(todayStr(), btn.dataset.id, true),
  washPick: (btn) => toggleWash(S.washSel, btn.dataset.id, false),
});

