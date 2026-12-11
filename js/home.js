/* ---------- 화면: 홈 ---------- */
// 도넛 차트. data: [{label, color(CSS 변수 이름), value}]
function donutSvg(data, center, caption) {
  const total = sum(data, (x) => x.value);
  const R = 42;
  const C = 2 * Math.PI * R; // 원 둘레
  let offset = 0;
  const arcs = total
    ? data
        .map((x) => {
          const len = (x.value / total) * C;
          const arc = `<circle cx="60" cy="60" r="${R}" fill="none" style="stroke:var(${x.color})" stroke-width="16" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-offset}" transform="rotate(-90 60 60)"><title>${esc(x.label)} ${x.value}</title></circle>`;
          offset += len;
          return arc;
        })
        .join("")
    : "";
  // 스크린리더에는 "무엇의 몇 %"인지와 항목별 값을 한 문장으로 알려 줌
  const label = `${caption} ${center}. ${data.map((x) => `${x.label} ${x.value}`).join(", ")}`;
  return `<svg viewBox="0 0 120 120" role="img" aria-label="${esc(label)}">
    <circle cx="60" cy="60" r="${R}" fill="none" style="stroke:var(--line)" stroke-width="16"/>${arcs}
    <text x="60" y="58" text-anchor="middle" font-size="15" font-weight="700" style="fill:var(--fg);font-family:var(--f-mono)">${esc(center)}</text>
    <text x="60" y="74" text-anchor="middle" font-size="10" style="fill:var(--muted)">${esc(caption)}</text></svg>`;
}
const legendRow = (x, text) => `<div style="--cc:var(${x.color})"><i></i>${esc(x.label)}<span class="n">${text}</span></div>`;
function legendHtml(data, fmt) {
  const total = sum(data, (x) => x.value);
  return `<div class="legend">${data.map((x) => legendRow(x, `${fmt(x.value)} · ${total ? Math.round((x.value / total) * 100) : 0}%`)).join("")}</div>`;
}
// 저장해 둔 상품 링크에서 쇼핑몰을 찾아 많이 쓴 순으로 돌려줌 [{name, url}] (직접 추가한 곳·숨긴 곳은 제외). host: 도메인
const AUTO_LINKS_MAX = 6;
const hostOf = (u) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch (e) {
    return "";
  }
};
const siteName = (host) => SITE_NAME[host] || SITE_NAME[host.split(".").slice(-2).join(".")] || "";
function autoShopLinks() {
  const found = {}; // 도메인 → {url, n(상품 링크 수), names(그 링크들에 적힌 구입처 이름별 횟수)}
  [...Object.values(S.clothes), ...Object.values(S.wishes)].forEach((v) => {
    const host = hostOf(safeUrl(v.url));
    if (!host) return;
    const f = found[host] || (found[host] = { url: new URL(v.url).origin, n: 0, names: {} });
    f.n++;
    const shop = String(v.shop || "").trim();
    if (shop) f.names[shop] = (f.names[shop] || 0) + 1;
  });
  const mine = new Set(S.links.map((l) => hostOf(l.url)));
  return Object.entries(found)
    .filter(([host]) => !mine.has(host) && !S.hiddenShops.includes(host))
    .sort((a, b) => b[1].n - a[1].n)
    .slice(0, AUTO_LINKS_MAX)
    .map(([host, f]) => {
      const usedName = Object.entries(f.names).sort((a, b) => b[1] - a[1])[0];
      return { host, url: f.url, name: siteName(host) || (usedName && usedName[0]) || host };
    });
}
// 진행 중인 주문·시착이 있으면 홈에서 바로 가는 버튼 (반품 기한이 임박하면 빨갛게)
function orderButton() {
  const pending = Object.values(S.orders).filter((o) => o.stage !== "returned").length;
  const trials = Object.values(S.clothes).filter((v) => v.trial && !v.sold);
  if (!pending && !trials.length) return "";
  const urgent = trials.some((v) => trialLeft(v) <= URGENT_DAYS);
  return `<button class="btn small${urgent ? " danger" : ""}" type="button" data-act="gotoOrder">주문·시착 ${pending + trials.length}${urgent ? " · 반품 기한 임박" : ""}</button>`;
}
// 홈 맨 위의 쇼핑몰 바로가기: 직접 추가한 곳(실선) + 상품 링크에서 자동으로 찾은 곳(점선)
function shopLinksHtml() {
  const auto = autoShopLinks();
  const draft = { name: $id("link-name")?.value || "", url: $id("link-url")?.value || "" }; // 다시 그려도 입력 중인 글자 유지
  const mineHtml = S.links
    .map(
      (l, i) =>
        `<span class="shop-link"><a class="btn" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.name)} ↗</a>${
          S.linkEdit
            ? `<button type="button" class="icon-btn" data-act="linkDel" data-i="${i}" aria-label="${esc(l.name)} 바로가기 삭제">×</button>`
            : ""
        }</span>`,
    )
    .join("");
  const autoHtml = auto
    .map(
      (l) =>
        `<span class="shop-link"><a class="btn auto" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.name)} ↗</a>${
          S.linkEdit
            ? `<button type="button" class="icon-btn" data-act="autoHide" data-host="${esc(l.host)}" data-name="${esc(l.name)}" aria-label="${esc(l.name)} 바로가기 숨기기">×</button>`
            : ""
        }</span>`,
    )
    .join("");
  const hidden = S.hiddenShops.length;
  return `
    <div class="panel-head"><h3>쇼핑 바로가기</h3>
      <div class="row">
        ${orderButton()}
        <button class="btn small" type="button" data-act="gotoWish">위시리스트</button>
        <button class="btn small" type="button" data-act="linkEdit" id="link-edit" aria-expanded="${S.linkEdit}">${S.linkEdit ? "완료" : "＋ 추가·편집"}</button>
      </div>
    </div>
    ${
      mineHtml || autoHtml
        ? `<div class="shop-links">${mineHtml}${autoHtml}</div>`
        : `<p class="status">자주 가는 쇼핑몰을 추가해 두면 여기서 바로 열 수 있습니다. 옷이나 위시에 상품 링크를 저장하면 그 쇼핑몰도 자동으로 나타납니다.</p>`
    }
    ${
      S.linkEdit
        ? `<form class="toolbar end" id="link-form" data-sub="linkAdd" novalidate>
        <label class="f link-field">이름<input id="link-name" value="${esc(draft.name)}" placeholder="예: 무신사"></label>
        <label class="f link-field">주소<input id="link-url" inputmode="url" autocapitalize="off" value="${esc(draft.url)}" placeholder="musinsa.com"></label>
        <button type="submit" class="btn primary small">추가</button>
      </form>
      ${autoHtml ? `<p class="status">점선 버튼은 저장해 둔 상품 링크에서 자동으로 찾은 쇼핑몰입니다. 필요 없으면 ×로 지울 수 있습니다.</p>` : ""}
      ${hidden ? `<div><button type="button" class="link-btn" data-act="autoShowAll">지운 자동 쇼핑몰 ${hidden}곳 다시 보이기</button></div>` : ""}`
        : ""
    }`;
}
// 바로가기 목록 바꾸기: 화면에 먼저 반영하고 저장, 실패하면 되돌림
// hidden: 자동으로 찾은 쇼핑몰 중 숨길 도메인 목록
async function saveLinks(next, hidden = S.hiddenShops) {
  if (!canWrite()) return;
  const prev = [S.links, S.hiddenShops];
  S.links = next;
  S.hiddenShops = hidden;
  renderHome();
  try {
    await store.saveLinks(next, hidden);
  } catch (e) {
    [S.links, S.hiddenShops] = prev;
    renderHome();
    toast("바로가기를 저장하지 못했습니다. 잠시 후 다시 시도하세요.");
  }
}
// 최근 며칠(오늘 제외) 중 착용 기록이 빈 날. 기록을 처음 시작한 날 이후만 셈
const NUDGE_DAYS = 7;
function missingDays() {
  const first = Object.keys(S.wears).sort()[0];
  if (!first) return [];
  const out = [];
  for (let i = 1; i <= NUDGE_DAYS; i++) {
    const d = ymd(addDays(new Date(), -i));
    if (d < first) break;
    if (!(S.wears[d] || []).some((id) => S.clothes[id])) out.push(d);
  }
  return out;
}
function nudgeHtml() {
  const miss = missingDays();
  if (!miss.length) return "";
  const lastDay = Object.keys(S.wears).sort().pop();
  const gap = lastDay ? daysSince(lastDay) : 0;
  return `<div class="nudge" role="note">
    <span>최근 ${NUDGE_DAYS}일 중 <b>${miss.length}일</b>의 착용 기록이 비어 있어요${gap > NUDGE_DAYS ? ` (마지막 기록 ${shortDate(lastDay)} · ${gap}일 전)` : ""}. 날짜를 누르면 바로 기록할 수 있어요.</span>
    <div class="chips">${miss
      .slice()
      .reverse()
      .map((d) => `<button type="button" class="chip" data-act="recDay" data-d="${d}">${shortDate(d)} (${DOW[parse(d).getDay()]})</button>`)
      .join("")}</div>
  </div>`;
}
function renderHome() {
  $id("home-shop").innerHTML = shopLinksHtml();
  const now = new Date();
  const today = ymd(now);
  // 오늘의 코디
  const items = (S.wears[today] || [])
    .filter((id) => S.clothes[id])
    .map((id) => ({ id, ...S.clothes[id] }))
    .sort((a, b) => SLOT_ORDER.indexOf(a.category) - SLOT_ORDER.indexOf(b.category));
  const slot = (x) => {
    const c = catOf(x.category);
    const ph = photoSrc(x.photo);
    return `<div class="slot" style="--cc:var(${c.c})"><span class="k">${c.n}</span>
      <span class="v"><b>${esc(x.name)}</b>${x.brand ? `<span>${esc(x.brand)}</span>` : ""}</span>
      ${ph ? zoomImg(ph, x.name) : "<span></span>"}</div>`;
  };
  $id("home-outfit").innerHTML = `
    <div class="panel-head"><h3>오늘의 코디</h3><span class="status">${kdate(now)}</span></div>
    ${
      !S.loaded
        ? `<div class="empty">불러오는 중…</div>`
        : `${nudgeHtml()}${lookHtml(today, S.looks[today])}${
            items.length
              ? `<div class="outfit">${items.map(slot).join("")}</div>
                 <div class="row-end"><button class="btn small" type="button" data-act="editOutfit" id="home-edit-outfit">코디 수정</button></div>`
              : `<div class="empty">오늘 입은 옷을 아직 기록하지 않았습니다.<button class="btn primary" type="button" data-act="editOutfit" id="home-edit-outfit">오늘 코디 기록하기</button></div>${quickRecordHtml(today, false)}`
          }`
    }`;

  // 이번 달 요약
  const monthStart = ymd(startOfMonth(now));
  const monthEnd = ymd(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  const { c: worn, days } = wearCounts(monthStart, monthEnd);
  const ownedIds = Object.keys(S.clothes).filter((id) => !S.clothes[id].sold);
  const wornIds = ownedIds.filter((id) => worn[id]);
  const usePct = ownedIds.length ? Math.round((wornIds.length / ownedIds.length) * 100) : 0;
  const useData = [
    { label: "이번 달 입은 옷", color: "--accent", value: wornIds.length },
    { label: "아직 안 입은 옷", color: "--line", value: ownedIds.length - wornIds.length },
  ];
  const byCat = SLOT_ORDER.map((k) => {
    const ids = ownedIds.filter((id) => S.clothes[id].category === k);
    return { label: catOf(k).n, color: catOf(k).c, value: ids.length, worn: ids.filter((id) => worn[id]).length };
  }).filter((x) => x.value);
  const year = String(now.getFullYear());
  const yearSpent = sum(
    Object.values(S.clothes).filter((v) => (v.purchased || "").startsWith(year)),
    (v) => v.price,
  );
  const spent = monthSpent(now);
  const bud = S.budget;
  const none = `<div class="t">등록된 옷이 없습니다</div>`;
  const budgetHtml = bud
    ? `<div class="budget">
        <div class="bbar ${spent > bud ? "over" : ""}"><i style="width:${Math.min(100, Math.round((spent / bud) * 100))}%"></i></div>
        <span class="status">월 예산 ${won(bud)} · ${spent > bud ? `<span class="warn-text">${won(spent - bud)} 초과</span>` : `${won(bud - spent)} 남음`}</span>
      </div>`
    : `<div class="row-end"><button class="btn small" type="button" data-act="homeBud" id="home-bud">월 예산 설정하기</button></div>`;
  $id("home-charts").innerHTML = `
    <div class="panel-head"><h3>${now.getMonth() + 1}월 요약</h3><button class="btn small" type="button" data-act="goto" data-v="stats">통계 보기</button></div>
    <div class="donuts">
      <div class="donut">
        ${donutSvg(useData, ownedIds.length ? `${usePct}%` : "–", "이번 달 활용률")}
        <div class="t">옷장 활용률 (${days}일 기록)</div>
        ${
          ownedIds.length
            ? `${legendHtml(useData, (n) => n + "벌")}<div class="legend sub-legend">${byCat.map((x) => legendRow(x, `${x.worn}/${x.value}벌`)).join("")}</div>`
            : none
        }
      </div>
      <div class="donut">
        ${donutSvg(byCat, `${ownedIds.length}벌`, "보유 중")}
        <div class="t">옷장 구성</div>
        ${byCat.length ? legendHtml(byCat, (n) => n + "벌") : none}
      </div>
    </div>
    <div class="summary two">
      <div><span>이번 달 지출</span><b class="num mid">${won(spent)}</b></div>
      <div><span>${year}년 지출</span><b class="num mid">${won(yearSpent)}</b></div>
    </div>
    ${budgetHtml}`;
}
delegate($id("view-home"), {
  goto: (btn) => gotoView(btn.dataset.v),
  gotoWish: () => gotoView("wish"),
  gotoOrder: () => gotoView("order"),
  linkEdit() {
    S.linkEdit = !S.linkEdit;
    renderHome();
    if (S.linkEdit && !coarse) $id("link-name").focus();
  },
  linkDel(btn) {
    if (!canWrite()) return;
    const gone = S.links[Number(btn.dataset.i)];
    saveLinks(S.links.filter((l) => l !== gone));
    $id("link-edit").focus();
    toast(`${gone.name} 바로가기를 삭제했습니다.`, () => saveLinks([...S.links, gone]));
  },
  autoHide(btn) {
    if (!canWrite()) return;
    const { host, name } = btn.dataset;
    saveLinks(S.links, [...S.hiddenShops, host]);
    $id("link-edit").focus();
    toast(`${name} 바로가기를 지웠습니다.`, () =>
      saveLinks(
        S.links,
        S.hiddenShops.filter((h) => h !== host),
      ),
    );
  },
  autoShowAll() {
    saveLinks(S.links, []);
    $id("link-edit").focus();
  },
  linkAdd() {
    if (!canWrite()) return;
    const nameInput = $id("link-name");
    const urlInput = $id("link-url");
    const typed = urlInput.value.trim();
    const url = safeUrl(/^https?:\/\//i.test(typed) ? typed : typed && "https://" + typed); // "musinsa.com"처럼 적어도 받음
    const host = hostOf(url);
    if (!host || !host.includes(".")) return fieldError(urlInput, "쇼핑몰 주소를 입력하세요. 예: musinsa.com");
    const name = nameInput.value.trim() || siteName(host) || host;
    nameInput.value = urlInput.value = "";
    saveLinks([...S.links, { name, url }]);
    if (!coarse) $id("link-name").focus();
    toast(`${name} 바로가기를 추가했습니다.`);
  },
  editOutfit() {
    S.sel = todayStr();
    S.calMonth = startOfMonth(new Date());
    gotoView("cal");
  },
  // 비어 있는 날 기록하러 가기
  recDay(btn) {
    S.sel = btn.dataset.d;
    S.calMonth = startOfMonth(parse(S.sel));
    gotoView("cal");
  },
  lastOutfit: (btn) => applyOutfit(todayStr(), lastOutfitBefore(todayStr()).items, `${shortDate(btn.dataset.d)} 코디를 오늘로 기록했습니다.`, () => renderHome()),
  useSet: (btn) => useSet(btn.dataset.id, todayStr(), () => renderHome()),
  homeBud() {
    S.statMode = "spend";
    setLS("wardrobe-smode", "spend");
    S.budEdit = S.budFocus = true;
    gotoView("stats");
  },
  ...lookActions(todayStr, () => renderHome()),
});
// 생각 기록 (홈·잡생각 화면 공통). 성공하면 true
async function addNote(textarea, date, doneMsg) {
  const text = textarea.value.trim();
  if (!text) {
    textarea.focus();
    toast("내용을 입력하세요.");
    return false;
  }
  const id = newId("n");
  const note = { date, text, createdAt: Date.now() };
  S.notes[id] = note;
  textarea.value = "";
  refresh();
  if (await guard(store.saveNote(id, note))) toast(doneMsg);
  return true;
}
$id("home-note-form").onsubmit = (e) => {
  e.preventDefault();
  addNote($id("home-note-text"), todayStr(), "잡생각에 기록했습니다.");
};

/* ---------- 화면: 잡생각 ---------- */
const notesList = $id("notes-list");
const CLAMP_SLACK = 2; // 줄임 여부를 판단할 때 허용하는 오차(px)
const isClamped = (el) => el.scrollHeight > el.clientHeight + CLAMP_SLACK;

function renderPrinciple() {
  const view = $id("pr-view");
  const more = $id("pr-more");
  more.hidden = true;
  if (!$id("pr-edit").hidden) return; // 수정 중에는 그대로 둠
  view.hidden = false;
  if (!S.loaded) {
    view.className = "empty-pr";
    view.textContent = "불러오는 중…";
  } else if (!S.principle) {
    view.className = "empty-pr";
    view.textContent = "아직 철학이 없습니다. 수정을 눌러 나만의 철학을 적어 보세요.";
  } else {
    view.className = S.prOpen ? "" : "clamp";
    view.textContent = S.principle;
    more.setAttribute("aria-expanded", S.prOpen);
    if (S.prOpen) {
      more.hidden = false;
      more.textContent = "접기";
    } else {
      // 세 줄을 넘을 때만 "펼치기" 표시 (그려진 뒤에야 알 수 있음)
      requestAnimationFrame(() => {
        more.hidden = !isClamped(view);
        more.textContent = "펼치기";
      });
    }
  }
}
function noteHtml(n) {
  if (S.noteEdit === n.id) {
    return `<div class="note" data-id="${esc(n.id)}">
      <input type="date" class="inline-date" id="ne-date" value="${esc(n.date)}" aria-label="날짜">
      <textarea id="ne-text" data-inp="noteDraft" rows="3" aria-label="생각 내용">${esc(S.noteDraft ?? n.text)}</textarea>
      <div class="ops">
        <button type="button" class="btn primary small" data-act="noteSave">저장</button>
        <button type="button" class="btn small" data-act="noteCancel">취소</button>
      </div></div>`;
  }
  const open = S.noteOpen.has(n.id);
  const ops =
    S.noteDel === n.id
      ? `<span class="confirm" role="alert">이 생각을 지울까요?</span>
         <button type="button" class="btn danger small" data-act="noteDelYes">삭제</button>
         <button type="button" class="btn small" data-act="noteDelNo">취소</button>`
      : `<button type="button" class="link-btn more" data-act="noteToggle" aria-expanded="${open}" hidden>${open ? "접기" : "펼치기"}</button>
         <button type="button" class="link-btn" data-act="noteEdit">수정</button>
         <button type="button" class="link-btn" data-act="noteDel">삭제</button>`;
  return `<div class="note" data-id="${esc(n.id)}"><div class="txt ${open ? "" : "clamp"}">${esc(n.text)}</div><div class="ops">${ops}</div></div>`;
}
function renderNotes() {
  renderPrinciple();
  const notes = Object.entries(S.notes)
    .map(([id, v]) => ({ id, ...v }))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || (b.createdAt || 0) - (a.createdAt || 0));
  if (!S.loaded) return (notesList.innerHTML = `<div class="empty">불러오는 중…</div>`);
  if (!notes.length)
    return (notesList.innerHTML = `<div class="empty">아직 남긴 생각이 없습니다. 위 칸에 오늘의 생각을 적어 보세요.</div>`);
  // 날짜별로 묶기 (이미 날짜순으로 정렬돼 있음)
  const groups = [];
  notes.forEach((n) => {
    const g = groups[groups.length - 1];
    if (g && g.date === n.date) g.items.push(n);
    else groups.push({ date: n.date, items: [n] });
  });
  notesList.innerHTML = groups
    .map((g) => {
      const d = g.date ? parse(g.date) : null;
      return `<div class="day-group"><h3>${d ? `${d.getFullYear()}년 ${kdate(d)}` : "날짜 없음"}</h3>${g.items.map(noteHtml).join("")}</div>`;
    })
    .join("");
  // 세 줄을 넘는 글에만 "펼치기" 표시
  requestAnimationFrame(() => {
    notesList.querySelectorAll(".note").forEach((n) => {
      const txt = n.querySelector(".txt");
      const btn = n.querySelector('[data-act="noteToggle"]');
      if (txt && btn) btn.hidden = !(S.noteOpen.has(n.dataset.id) || isClamped(txt));
    });
  });
}
const noteId = (el) => el.closest(".note").dataset.id;
// 글의 버튼을 누른 뒤, 같은 글의 다음 버튼(또는 입력칸)으로 포커스를 옮김
const focusNote = (id, sel) => notesList.querySelector(`.note[data-id="${id}"] ${sel}`)?.focus();
delegate(notesList, {
  noteDraft: (ta) => (S.noteDraft = ta.value),
  noteToggle(btn) {
    const id = noteId(btn);
    if (S.noteOpen.has(id)) S.noteOpen.delete(id);
    else S.noteOpen.add(id);
    renderNotes();
  },
  noteEdit(btn) {
    S.noteEdit = noteId(btn);
    S.noteDraft = S.noteDel = null;
    renderNotes();
    $id("ne-text")?.focus();
  },
  noteCancel(btn) {
    const id = noteId(btn);
    S.noteEdit = S.noteDraft = null;
    renderNotes();
    focusNote(id, '[data-act="noteEdit"]');
  },
  noteDel(btn) {
    S.noteDel = noteId(btn);
    renderNotes();
    focusNote(S.noteDel, '[data-act="noteDelNo"]');
  },
  noteDelNo(btn) {
    const id = noteId(btn);
    S.noteDel = null;
    renderNotes();
    focusNote(id, '[data-act="noteDel"]');
  },
  async noteDelYes(btn) {
    const id = noteId(btn);
    const saved = S.notes[id];
    S.noteDel = null;
    delete S.notes[id];
    renderNotes();
    if (!(await guard(store.deleteNote(id)))) return;
    toast("생각을 삭제했습니다.", async () => {
      S.notes[id] = saved;
      refresh();
      await guard(store.saveNote(id, saved));
    });
  },
  async noteSave(btn) {
    const id = noteId(btn);
    const text = $id("ne-text").value.trim();
    if (!text) return toast("내용을 입력하세요.");
    const note = { ...S.notes[id], text, date: $id("ne-date").value || S.notes[id].date };
    S.notes[id] = note;
    S.noteEdit = S.noteDraft = null;
    renderNotes();
    focusNote(id, '[data-act="noteEdit"]');
    await guard(store.saveNote(id, note));
  },
});

// 철학(가장 큰 원칙) 수정, 새 생각 남기기
(function () {
  const edit = $id("pr-edit");
  const view = $id("pr-view");
  const text = $id("pr-text");
  const editBtn = $id("pr-edit-btn");
  const close = () => {
    edit.hidden = true;
    editBtn.hidden = false;
    renderNotes();
    editBtn.focus();
  };
  editBtn.onclick = () => {
    text.value = S.principle;
    edit.hidden = false;
    view.hidden = true;
    editBtn.hidden = true;
    text.focus();
  };
  $id("pr-more").onclick = () => {
    S.prOpen = !S.prOpen;
    renderNotes();
  };
  $id("pr-cancel").onclick = close;
  $id("pr-save").onclick = async () => {
    const t = text.value.trim();
    S.principle = t;
    close();
    if (await guard(store.savePrinciple(t))) toast("철학을 저장했습니다.");
  };
  const date = $id("note-date");
  date.value = todayStr();
  $id("note-form").onsubmit = (e) => {
    e.preventDefault();
    addNote($id("note-text"), date.value || todayStr(), "기록했습니다.");
  };
})();

