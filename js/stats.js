/* ---------- 화면: 통계 (착용 / 지출) ---------- */
const statsView = $id("view-stats");
const th = (label, right) => `<th scope="col"${right ? ' class="r"' : ""}>${label}</th>`;
const soldBadge = (x) => (x.sold ? ' <span class="badge">판매</span>' : "");
const barWidth = (value, max) => Math.max(4, Math.round((value / max) * BAR_MAX_PX));
const modeSwitch = () =>
  `<div class="seg" role="group" aria-label="통계 종류">${[
    ["wear", "착용"],
    ["spend", "지출"],
  ]
    .map(([k, n]) => `<button type="button" data-act="mode" data-v="${k}" aria-pressed="${S.statMode === k}">${n}</button>`)
    .join("")}</div>`;
const chip = (act, value, label, on) =>
  `<button type="button" class="chip" data-act="${act}" data-v="${esc(value)}" aria-pressed="${on}">${label}</button>`;

/* 지출 통계 */
function renderSpend() {
  const now = new Date();
  const cat = S.spCat || "all";
  const bud = S.budget;
  const inCat = (x) => cat === "all" || x.category === cat;
  const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "");
  const price = (x) => x.price;
  const all = Object.entries(S.clothes).map(([id, v]) => ({ id, ...v }));
  const priced = all.filter((x) => Number(x.price) > 0); // 가격이 있는 옷만 계산
  const dated = priced.filter((x) => isDate(x.purchased) && inCat(x));
  const undated = priced.filter((x) => !isDate(x.purchased) && inCat(x));
  const soldList = all.filter((x) => x.sold && Number(x.soldPrice) > 0 && inCat(x));
  const years = [...new Set(dated.map((x) => Number(x.purchased.slice(0, 4))))].sort();
  if (!S.spYear) S.spYear = years.length ? years[years.length - 1] : now.getFullYear();
  const Y = S.spYear;
  const months = Array.from({ length: 12 }, (_, m) => {
    const key = `${Y}-${String(m + 1).padStart(2, "0")}`;
    const list = dated.filter((x) => x.purchased.startsWith(key));
    return { m, list, total: sum(list, price) };
  });
  const yearTotal = sum(months, (x) => x.total);
  const monthMax = Math.max(1, ...months.map((x) => x.total));
  const active = months.filter((x) => x.total > 0);
  const top = [...months].sort((a, b) => b.total - a.total)[0];
  const yearSold = sum(
    soldList.filter((x) => String(x.soldDate || "").startsWith(Y + "-")),
    (x) => x.soldPrice,
  );
  const allTotal = sum(priced.filter(inCat), price);
  const yearSaved = sum(
    months.flatMap((m) => m.list),
    discountSum,
  ); // 그해 산 옷에 쓴 쿠폰·적립금·포인트
  const yearReturned = Object.values(S.orders).filter(
    (o) => o.stage === "returned" && inCat(o) && String(o.returnedAt || "").startsWith(Y + "-"),
  );
  const overCount = bud ? months.filter((x) => x.total > bud).length : 0;
  const yearTotals = years.map((y) => ({
    y,
    total: sum(
      dated.filter((x) => x.purchased.startsWith(y + "-")),
      price,
    ),
  }));
  if (S.spMonth != null && !months[S.spMonth].list.length) S.spMonth = null;
  const sel = S.spMonth != null ? months[S.spMonth] : null;
  const usedCats = CATS.filter((c) => priced.some((x) => x.category === c.k));
  const shops = {};
  priced.filter(inCat).forEach((x) => {
    const k = String(x.shop || "").trim() || "구입처 미기재";
    const s = shops[k] || (shops[k] = { k, n: 0, total: 0 });
    s.n++;
    s.total += Number(x.price);
  });
  const byShop = Object.values(shops).sort((a, b) => b.total - a.total);

  const listTable = (list, title) => `<h3 class="section-title">${title}</h3>
    <div class="tablewrap"><table>
      <thead><tr>${th("구매일")}${th("제품명")}${th("브랜드")}${th("분류")}${th("가격", true)}</tr></thead>
      <tbody>${[...list]
        .sort((a, b) => String(a.purchased).localeCompare(String(b.purchased)))
        .map(
          (x) => `<tr><td class="num">${x.purchased ? shortDate(x.purchased) : "–"}</td><td>${esc(x.name)}${soldBadge(x)}</td>
            <td>${esc(x.brand || "–")}</td><td>${catTag(x.category)}</td><td class="r num">${won(x.price)}</td></tr>`,
        )
        .join("")}</tbody>
    </table></div>`;
  const monthBar = (x) => {
    const over = bud && x.total > bud;
    return `<button type="button" class="mcol${over ? " over" : ""}" data-act="month" data-v="${x.m}" ${x.total ? "" : "disabled"}
        aria-pressed="${S.spMonth === x.m}" aria-label="${x.m + 1}월 ${won(x.total)}${over ? " · 예산 초과" : ""}">
      <span class="mval num">${x.total ? man(x.total) : ""}</span>
      <span class="mtrack"><i style="height:${x.total ? Math.max(3, Math.round((x.total / monthMax) * 100)) : 0}%"></i></span>
      <span class="mlab">${x.m + 1}월${over ? `<b aria-hidden="true">▲</b>` : ""}</span></button>`;
  };
  const shopRow = (r) => `<tr><td>${esc(r.k)}</td><td class="r num">${r.n}벌</td><td class="r num">${won(r.total)}</td>
    <td><div class="bar" style="--cc:var(--accent)"><i style="width:${barWidth(r.total, byShop[0].total)}px"></i><span class="num">${
      allTotal ? Math.round((r.total / allTotal) * 100) : 0
    }%</span></div></td></tr>`;

  statsView.innerHTML = `<div class="stack lg">
    <h2 class="sr-only">통계 — 지출</h2>
    <div class="toolbar">
      ${modeSwitch()}<span class="grow"></span>
      <button type="button" class="btn small" data-act="budBtn" id="bud-btn">월 예산 ${bud ? won(bud) : "설정"}</button>
      <button type="button" class="icon-btn" data-act="yearPrev" id="yp" aria-label="이전 해">‹</button>
      <span class="num year-label">${Y}년</span>
      <button type="button" class="icon-btn" data-act="yearNext" id="yn" aria-label="다음 해">›</button>
      <button type="button" class="btn small" data-act="yearNow" id="yt">올해</button>
    </div>
    ${
      S.budEdit
        ? `<form class="toolbar end" id="bud-form" data-sub="budSave" novalidate>
      <label class="f bud-field">한 달에 옷에 쓸 금액 (원, 0이면 해제)<input id="bud-in" inputmode="numeric" value="${bud || ""}" placeholder="300000"></label>
      <button type="submit" class="btn primary small">저장</button>
      <button type="button" class="btn small" data-act="budCancel">취소</button>
    </form>`
        : ""
    }
    <div class="chips" role="group" aria-label="분류">
      ${chip("spCat", "all", "전체", cat === "all")}
      ${usedCats.map((c) => chip("spCat", c.k, c.n, cat === c.k)).join("")}
    </div>
    <div class="summary">
      <div><span>${Y}년 지출</span><b class="num">${won(yearTotal)}</b></div>
      <div><span>${Y}년 판매 수익</span><b class="num">${won(yearSold)}</b></div>
      <div><span>${Y}년 실지출 (지출 − 판매)</span><b class="num">${won(yearTotal - yearSold)}</b></div>
      <div><span>구매한 달 평균</span><b class="num">${active.length ? won(Math.round(yearTotal / active.length)) : "–"}</b></div>
      <div><span>가장 많이 쓴 달</span><b class="num">${top && top.total ? `${top.m + 1}월 <span class="minor">${won(top.total)}</span>` : "–"}</b></div>
      <div><span>월 예산</span><b class="num">${bud ? `${won(bud)}${overCount ? ` <span class="minor warn-text">${overCount}번 초과</span>` : ""}` : "미설정"}</b></div>
      <div><span>전체 기간 누적 구매</span><b class="num">${won(allTotal)}</b></div>
      ${yearSaved ? `<div><span>${Y}년 쿠폰·적립금·포인트로 아낀 금액</span><b class="num">${won(yearSaved)}</b></div>` : ""}
      ${yearReturned.length ? `<div><span>${Y}년 반품 (지출에서 제외)</span><b class="num">${yearReturned.length}건 <span class="minor">${won(sum(yearReturned, price))}</span></b></div>` : ""}
    </div>
    ${
      !S.loaded
        ? `<div class="empty">불러오는 중…</div>`
        : `<div class="mchart" role="group" aria-label="${Y}년 월별 지출">${months.map(monthBar).join("")}</div>
    <p class="status">막대를 누르면 그달에 산 옷이 나옵니다.${bud ? " ▲ 표시가 붙은 빨간 막대는 월 예산을 넘은 달입니다." : ""}</p>
    ${sel ? listTable(sel.list, `${Y}년 ${sel.m + 1}월 구매 (${sel.list.length}벌 · ${won(sel.total)})`) : ""}
    ${
      byShop.length
        ? `<h3 class="section-title">구입처별 누적 구매 (구매일 없는 옷 포함)</h3>
      <div class="tablewrap"><table>
        <thead><tr>${th("구입처")}${th("벌 수", true)}${th("금액", true)}${th("비중")}</tr></thead>
        <tbody>${byShop.map(shopRow).join("")}</tbody>
      </table></div>`
        : ""
    }
    ${
      yearTotals.length > 1
        ? `<h3 class="section-title">연도별 합계</h3>
      <div class="chips">${yearTotals.map((t) => chip("year", t.y, `${t.y}년 <span class="num">${won(t.total)}</span>`, t.y === Y)).join("")}</div>`
        : ""
    }
    ${undated.length ? listTable(undated, `구매일 없음 (${undated.length}벌 · ${won(sum(undated, price))}) — 월별 합계에는 빠져 있습니다`) : ""}`
    }
    <p class="status">옷장에 등록된 가격 기준이며, 가격이 비어 있는 옷은 계산에서 빠집니다. 판매 수익은 판매일 기준입니다.</p>
  </div>`;
  if (S.budEdit && S.budFocus) {
    S.budFocus = false;
    setTimeout(() => $id("bud-in")?.focus(), 0);
  }
}

/* 착용 통계 */
// 누적 실착이 어디서 왔는지: 캘린더 기록 몇 회 + 직접 입력 몇 회
function wornSource(id, calCounts) {
  const cal = calCounts[id] || 0;
  const adj = (S.clothes[id] && S.clothes[id].wornAdj) || 0;
  if (!adj) return "";
  return `<span class="src">캘린더 ${cal} ${adj > 0 ? "+ 직접 " + adj : "− 조정 " + -adj}</span>`;
}
function sourceSummary(calCounts) {
  const owned = Object.keys(S.clothes).filter((id) => !S.clothes[id].sold);
  const cal = sum(owned, (id) => calCounts[id] || 0);
  const adj = sum(owned, (id) => Math.max(0, S.clothes[id].wornAdj || 0));
  const total = cal + adj;
  const pct = total ? Math.round((cal / total) * 100) : 0;
  return `<div><span>누적 착용의 출처 (보유 중인 옷)</span><b class="small">캘린더 기록 <span class="num">${cal}회</span> · 직접 입력 <span class="num">${adj}회</span>
    <span class="minor${total && pct < 50 ? " warn-text" : ""}">캘린더 비중 ${pct}%</span></b></div>`;
}
function renderStats() {
  if (S.statMode === "spend") return renderSpend();
  const range = periodRange();
  const { c: counts, days } = wearCounts(range.from, range.to);
  const allCounts = S.period === "all" ? counts : wearCounts(null, null).c;
  const sv = S.sView || "split";
  const oneCat = sv !== "split" && sv !== "all"; // 분류 하나만 보는 중
  const catName = oneCat ? catOf(sv).n : "";
  const inCat = (x) => !oneCat || x.category === sv;
  const allRows = Object.entries(counts)
    .map(([id, n]) => ({ id, n, ...S.clothes[id] }))
    .sort((a, b) => b.n - a.n || byName(a, b));
  const rows = allRows.filter(inCat);
  const totalWears = sum(rows, (x) => x.n);
  const unworn = Object.entries(S.clothes).filter(([id, v]) => !counts[id] && !v.sold && inCat(v));
  const usedCats = CATS.filter((c) => Object.values(S.clothes).some((v) => v.category === c.k));
  const byCat = CATS.map((c) => ({
    c,
    n: sum(
      allRows.filter((x) => x.category === c.k),
      (x) => x.n,
    ),
  })).filter((x) => x.n);

  const table = (list) => {
    const max = (list[0] && list[0].n) || 1;
    const row = (x, i) => {
      const worn = totalWorn(x.id, allCounts);
      return `<tr><td class="num">${i + 1}</td><td>${esc(x.name)}${soldBadge(x)}</td>${sv === "all" ? `<td>${catTag(x.category)}</td>` : ""}
        <td><div class="bar" style="--cc:var(${catOf(x.category).c})"><i style="width:${barWidth(x.n, max)}px"></i><span class="num">${x.n}회</span></div></td>
        <td class="r num">${worn}회${wornSource(x.id, allCounts)}</td><td class="r num">${x.price && worn ? won(Math.round(x.price / worn)) : "–"}</td></tr>`;
    };
    return `<div class="tablewrap"><table>
      <thead><tr>${th("#")}${th("제품명")}${sv === "all" ? th("분류") : ""}${th("착용 횟수")}${th("누적 실착 (캘린더+직접)", true)}${th("1회당 가격", true)}</tr></thead>
      <tbody>${list.map(row).join("")}</tbody></table></div>`;
  };
  const emptyMsg = `<div class="empty">이 기간에는 ${catName ? catName + " " : ""}착용 기록이 없습니다. 캘린더에서 날짜를 눌러 입은 옷을 기록하세요.</div>`;
  let body;
  if (sv === "split") {
    const secs = CATS.map((c) => ({ c, list: rows.filter((x) => x.category === c.k) })).filter((s) => s.list.length);
    body = secs.length
      ? secs
          .map(
            (s) => `<div class="cat-sec">
            <div class="cat-sec-head">${catTag(s.c.k)}<span class="status">${s.list.length}벌 · ${sum(s.list, (x) => x.n)}회 · 1위 ${esc(s.list[0].name)}</span></div>
            ${table(s.list)}</div>`,
          )
          .join("")
      : emptyMsg;
  } else body = rows.length ? table(rows) : emptyMsg;

  const names = (list) => `<div class="unworn">${list.map(([, v]) => `<span>${esc(v.name)}</span>`).join("")}</div>`;
  let unwornHtml = "";
  if (unworn.length && sv === "split") {
    unwornHtml = `<h3 class="section-title">이 기간에 안 입은 옷 (${unworn.length})</h3>${CATS.map((c) => {
      const u = unworn.filter(([, v]) => v.category === c.k);
      return u.length ? `<div class="unworn-row">${catTag(c.k)}${names(u)}</div>` : "";
    }).join("")}`;
  } else if (unworn.length) {
    unwornHtml = `<h3 class="section-title">이 기간에 안 입은 ${catName || "옷"} (${unworn.length})</h3>${names(unworn)}`;
  }
  const moving = S.period !== "all";

  statsView.innerHTML = `<div class="stack lg">
    <h2 class="sr-only">통계 — 착용</h2>
    <div class="toolbar">
      ${modeSwitch()}
      <div class="chips" role="group" aria-label="기간">
        ${[
          ["week", "주"],
          ["month", "월"],
          ["all", "전체"],
        ]
          .map(([k, n]) => chip("period", k, n, S.period === k))
          .join("")}
      </div>
      <span class="grow"></span>
      ${moving ? `<button type="button" class="icon-btn" data-act="prev" id="pp" aria-label="이전 기간">‹</button>` : ""}
      <span class="num period-label">${range.label}</span>
      ${
        moving
          ? `<button type="button" class="icon-btn" data-act="next" id="np" aria-label="다음 기간">›</button>
             <button type="button" class="btn small" data-act="now" id="tp">이번</button>`
          : ""
      }
    </div>
    <div class="chips" role="group" aria-label="보기">
      ${chip("sview", "split", "분류별로 나눠 보기", sv === "split")}
      ${chip("sview", "all", "전체 순위", sv === "all")}
      ${usedCats.map((c) => chip("sview", c.k, c.n, sv === c.k)).join("")}
    </div>
    <div class="summary">
      <div><span>기록한 날</span><b class="num">${days}일</b></div>
      <div><span>${catName || "전체"} 착용 횟수</span><b class="num">${totalWears}회</b></div>
      <div><span>입은 ${catName || "옷"} 종류</span><b class="num">${rows.length}벌</b></div>
      ${sourceSummary(allCounts)}
      ${
        sv === "split"
          ? `<div><span>분류별 착용</span><b class="cats">${
              byCat.length
                ? byCat
                    .map(
                      (x) => `<span class="cat" style="--cc:var(${x.c.c})"><i></i>${x.c.n} <span class="num strong">${x.n}</span></span>`,
                    )
                    .join("")
                : "–"
            }</b></div>`
          : `<div><span>가장 많이 입은 ${catName || "옷"}</span><b class="small">${
              rows[0] ? `${esc(rows[0].name)} <span class="num minor">${rows[0].n}회</span>` : "–"
            }</b></div>`
      }
    </div>
    <p class="status">기간별 착용 횟수는 캘린더 기록만 셉니다. "누적 실착"은 캘린더 기록에 옷 편집 창에서 직접 넣은 횟수를 더한 값이고, 1회당 가격과 본전 계산에 쓰입니다.</p>
    ${body}
    ${unwornHtml}
  </div>`;
}

function setYear(y) {
  S.spYear = y;
  S.spMonth = null;
  renderStats();
}
function stepPeriod(n) {
  const a = S.anchor;
  S.anchor = S.period === "week" ? addDays(a, 7 * n) : new Date(a.getFullYear(), a.getMonth() + n, 1);
  renderStats();
}
delegate(statsView, {
  mode(btn) {
    S.statMode = btn.dataset.v;
    setLS("wardrobe-smode", S.statMode);
    renderStats();
  },
  // 착용
  period(btn) {
    S.period = btn.dataset.v;
    renderStats();
  },
  sview(btn) {
    S.sView = btn.dataset.v;
    setLS("wardrobe-sview", S.sView);
    renderStats();
  },
  prev: () => stepPeriod(-1),
  next: () => stepPeriod(1),
  now() {
    S.anchor = new Date();
    renderStats();
  },
  // 지출
  budBtn() {
    S.budEdit = !S.budEdit;
    S.budFocus = S.budEdit;
    renderStats();
  },
  budCancel() {
    S.budEdit = false;
    renderStats();
    $id("bud-btn").focus();
  },
  async budSave() {
    const n = Number(digits($id("bud-in").value)) || 0;
    S.budget = n;
    S.budEdit = false;
    renderStats();
    $id("bud-btn").focus();
    if (await guard(store.saveBudget(n))) toast(n ? "월 예산을 저장했습니다." : "월 예산을 해제했습니다.");
  },
  yearPrev: () => setYear(S.spYear - 1),
  yearNext: () => setYear(S.spYear + 1),
  yearNow: () => setYear(new Date().getFullYear()),
  year: (btn) => setYear(Number(btn.dataset.v)),
  spCat(btn) {
    S.spCat = btn.dataset.v;
    renderStats();
  },
  month(btn) {
    const m = Number(btn.dataset.v);
    S.spMonth = S.spMonth === m ? null : m;
    renderStats();
  },
});

