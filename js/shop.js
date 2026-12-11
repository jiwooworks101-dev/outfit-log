/* ---------- 화면: 위시리스트 ---------- */
const RIPEN_CHOICES = [3, 7, 14, 30];
const WISH_SORT = {
  recent: (a, b) => (b.createdAt || 0) - (a.createdAt || 0),
  old: (a, b) => (a.createdAt || 0) - (b.createdAt || 0),
  want: (a, b) => (b.want || 0) - (a.want || 0) || (b.createdAt || 0) - (a.createdAt || 0),
  price: (a, b) => (b.price || 0) - (a.price || 0),
  priceAsc: (a, b) => (a.price || Infinity) - (b.price || Infinity),
  name: byName,
};
const WISH_SORT_LABELS = [
  ["recent", "최근 추가순"],
  ["old", "오래 담은순"],
  ["want", "갖고 싶은순"],
  ["price", "가격 높은순"],
  ["priceAsc", "가격 낮은순"],
  ["name", "이름순"],
];
// 담은 지 며칠 됐는지. 숙성 기간이 지나야 "숙성 완료"
const ageDays = (x) => (x && x.createdAt ? Math.max(0, Math.floor((Date.now() - x.createdAt) / DAY_MS)) : 0);
const ripeTag = (age) => (age >= S.ripen ? `<span class="ripe ok">숙성 완료</span>` : `<span class="ripe">D-${S.ripen - age}</span>`);

function wishCard(x) {
  const url = safeUrl(x.url);
  const ph = photoSrc(x.photo);
  const sub = subLine(x.brand, x.size, x.color);
  const memo = String(x.memo || "");
  return `<article class="item" data-act="wOpen" data-id="${esc(x.id)}">
    <div class="top">${catTag(x.category)}${ripeTag(x.age)}${want(x.want)}</div>
    <div class="namebox">
      ${ph ? zoomImg(ph, x.name, 'class="thumb" width="56" height="56" loading="lazy" decoding="async"') : ""}
      <div class="min0">
        <h3 class="name"><button type="button" class="name-btn" data-act="wOpen" data-id="${esc(x.id)}">${esc(x.name)}</button></h3>
        ${sub ? `<div class="brandname">${sub}</div>` : ""}
      </div>
    </div>
    ${x.shop ? `<div class="shop-row"><span class="shop">구입처 · ${esc(x.shop)}</span></div>` : ""}
    ${memo ? `<div class="memo-row">${esc(memo.slice(0, MEMO_PREVIEW))}${memo.length > MEMO_PREVIEW ? "…" : ""}</div>` : ""}
    <div class="meta">
      <div><span>가격</span><b class="num">${won(x.price)}</b></div>
      <div><span>담은 지</span><b class="num">${x.createdAt ? x.age + "일" : "–"}</b></div>
      <div><span>링크</span><b>${url ? `<a href="${esc(url)}" target="_blank" rel="noopener" data-act="link">상품 페이지 ↗</a>` : "–"}</b></div>
    </div>
  </article>`;
}
// listOnly: 검색어만 바뀐 경우 — 개수와 목록만 갈아 끼움
function renderWish(listOnly) {
  let list = Object.entries(S.wishes).map(([id, v]) => ({ id, ...v, age: ageDays(v) }));
  const total = list.length;
  const cost = sum(list, (x) => x.price);
  if (S.wFilter !== "all") list = list.filter((x) => x.category === S.wFilter);
  const q = S.wishQ.trim();
  if (q) list = list.filter((x) => matchQuery(x, q));
  list.sort(WISH_SORT[S.wSort] || WISH_SORT.recent);
  const left = S.budget ? Math.max(0, S.budget - monthSpent()) : null;
  const filtered = q || S.wFilter !== "all";
  const countText = `${filtered ? `${list.length}개 표시 / ` : ""}${total}개 · 모두 사면 ${won(cost)}${left != null ? ` · 이번 달 남은 예산 ${won(left)}` : ""}`;
  const listHtml = !S.loaded
    ? `<div class="empty">불러오는 중…</div>`
    : !total
      ? `<div class="empty"><b class="strong">위시리스트가 비어 있습니다</b>사고 싶은 옷을 가격, 링크와 함께 적어 두세요. 사고 나면 버튼 하나로 옷장에 옮길 수 있습니다.<button type="button" class="btn primary" data-act="wAdd">+ 첫 위시 추가하기</button></div>`
      : !list.length
        ? `<div class="empty">${q ? `"${esc(q)}"에 맞는 위시가 없습니다.` : "이 분류에 담긴 위시가 없습니다."}</div>`
        : `<div class="closet">${list.map(wishCard).join("")}</div>`;

  if (listOnly && $id("wish-list")) {
    $id("wish-count").textContent = countText;
    $id("wish-list").innerHTML = listHtml;
    return;
  }
  $id("wish-body").innerHTML = `<div class="stack">
    <div class="toolbar">
      <button type="button" class="btn primary" data-act="wAdd" id="w-add">+ 위시 추가</button><span class="grow"></span>
      <span class="status" id="wish-count">${countText}</span>
      <select class="inline" id="w-ripen" data-chg="wRipen" aria-label="숙성 기준">${options(
        RIPEN_CHOICES.map((n) => [n, `숙성 ${n}일`]),
        S.ripen,
      )}</select>
      <select class="inline" id="w-sort" data-chg="wSort" aria-label="정렬">${options(WISH_SORT_LABELS, S.wSort)}</select>
    </div>
    <p class="status">담은 지 ${S.ripen}일이 지나도 여전히 갖고 싶다면, 그때 사도 늦지 않습니다.</p>
    <div class="chips" role="group" aria-label="분류 필터">
      <button type="button" class="chip" data-act="wFilter" data-v="all" aria-pressed="${S.wFilter === "all"}">전체</button>
      ${CATS.map((c) => `<button type="button" class="chip" data-act="wFilter" data-v="${c.k}" aria-pressed="${S.wFilter === c.k}">${c.n}</button>`).join("")}
    </div>
    <div id="wish-list">${listHtml}</div>
  </div>`;
}

$id("wish-search").innerHTML = searchBox("wishQ", "위시 검색", "제품명, 브랜드, 구입처, 색상, 메모로 검색");
const wishSearchLater = debounce(() => renderWish(true), SEARCH_DELAY_MS);
delegate($id("view-wish"), {
  smode: (btn) => setShopMode(btn), // app.js 에 있는 함수라 누를 때 찾음
  clearQ,
  wishQ: onSearch((v) => (S.wishQ = v), wishSearchLater),
  wAdd: () => openWishEditor(null),
  wOpen: (t) => openWishEditor(t.dataset.id),
  link() {},
  wFilter(t) {
    S.wFilter = t.dataset.v;
    renderWish();
  },
  wSort(t) {
    S.wSort = t.value;
    renderWish();
  },
  wRipen(t) {
    S.ripen = Number(t.value) || 14;
    setLS("wardrobe-ripen", String(S.ripen));
    renderWish();
  },
});

/* ---------- 위시 추가/수정 ---------- */
const BLANK_WISH = {
  name: "",
  brand: "",
  category: "top",
  price: "",
  want: 3,
  size: "",
  color: "",
  shop: "",
  url: "",
  memo: "",
  photo: "",
};
function openWishEditor(id) {
  const v = id ? { shop: "", photo: "", url: "", ...S.wishes[id] } : { ...BLANK_WISH };
  const root = openModal(
    `<form class="modal" id="wed" novalidate>
    <h2 id="modal-title">${id ? "위시 수정" : "위시 추가"}</h2>
    ${urlField("w", v.url)}
    <label class="f">제품명 *<input id="w-name" required aria-required="true" value="${esc(v.name)}"></label>
    ${photoField("w")}
    <div class="grid2">
      <label class="f">브랜드<input id="w-brand" value="${esc(v.brand)}"></label>
      <label class="f">분류<select id="w-cat">${options(
        CATS.map((c) => [c.k, c.n]),
        v.category,
      )}</select></label>
      <label class="f">가격 (원)<input id="w-price" inputmode="numeric" value="${esc(v.price ?? "")}"></label>
      <label class="f">사이즈<input id="w-size" value="${esc(v.size)}"></label>
      <label class="f">색상<input id="w-color" value="${esc(v.color)}"></label>
      <label class="f">구입처<input id="w-shop" list="shop-list" autocomplete="off" value="${esc(v.shop || "")}" placeholder="예: 무신사, 크림"></label>
      ${shopDatalist()}
    </div>
    ${rateField("w-rate", "갖고 싶은 정도", "♥", v.want || 0, "hearts")}
    <label class="f">메모<textarea id="w-memo" rows="2" placeholder="왜 갖고 싶은지, 언제 살지 등">${esc(v.memo)}</textarea></label>
    <div class="actions">
      <div>${id ? `<button type="button" class="btn danger" id="w-del">삭제</button><button type="button" class="btn" id="w-buy">구매했어요</button>` : ""}</div>
      <div><button type="button" class="btn" id="w-cancel">취소</button><button type="submit" class="btn primary" id="w-submit">${id ? "저장" : "추가"}</button></div>
    </div>
    <div id="w-slot"></div>
  </form>`,
    id ? "#w-name" : "#w-url",
  );
  const $ = (s) => root.querySelector(s);
  $("#w-cancel").onclick = closeModal;
  bindUrlFill(root, "w", bindPhoto(root, "w", v));
  bindRate(root, "w-rate", (n) => (v.want = n));
  const read = () => {
    const price = digits($("#w-price").value);
    return {
      name: $("#w-name").value.trim(),
      brand: $("#w-brand").value.trim(),
      category: $("#w-cat").value,
      price: price ? Number(price) : null,
      size: $("#w-size").value.trim(),
      color: $("#w-color").value.trim(),
      shop: $("#w-shop").value.trim(),
      url: safeUrl($("#w-url").value.trim()),
      photo: safePhoto(v.photo),
      memo: $("#w-memo").value.trim(),
      want: v.want || 0,
      createdAt: v.createdAt || Date.now(),
    };
  };
  if (id) {
    $("#w-del").onclick = () => {
      const slot = $("#w-slot");
      slot.innerHTML = `<div class="confirm" role="alert">위시리스트에서 지울까요? <button type="button" class="btn danger small" id="w-del-yes">삭제할게요</button></div>`;
      slot.querySelector("#w-del-yes").onclick = async () => {
        const saved = S.wishes[id];
        delete S.wishes[id];
        closeModal();
        if (!(await guard(store.deleteWish(id)))) return;
        toast("위시를 삭제했습니다.", async () => {
          S.wishes[id] = saved;
          if (await guard(store.saveWish(id, saved))) refresh();
        });
      };
      slot.querySelector("#w-del-yes").focus();
    };
    // 구매했어요: 주문 내역으로 옮기고(도착하면 옷장으로) 위시에서 뺌. 이미 받았다면 바로 옷장으로
    $("#w-buy").onclick = () => {
      const slot = $("#w-slot");
      const cur = read();
      const left = S.ripen - ageDays(v);
      const over = S.budget && cur.price ? monthSpent() + cur.price - S.budget : 0;
      slot.innerHTML = `<div class="confirm col">
        ${left > 0 ? `<span class="warn-text">아직 숙성 기간이 ${left}일 남았습니다. 그래도 지금 옮길까요?</span>` : ""}
        ${over > 0 ? `<span class="warn-text">이 옷을 사면 이번 달 예산을 ${won(over)} 넘습니다.</span>` : ""}
        <span>주문 내역에 추가하고 위시리스트에서 뺄게요. 도착하면 주문 화면에서 [도착했어요]를 눌러 옷장으로 옮깁니다.</span>
        <div class="row">
          <label for="w-bdate">주문일</label><input type="date" id="w-bdate" class="inline-date" value="${todayStr()}">
          <label for="w-bprice">실제 결제가</label><input id="w-bprice" class="price" inputmode="numeric" value="${esc(cur.price ?? "")}">
        </div>
        <div class="row">
          <button type="button" class="btn primary small" id="w-buy-yes">주문 내역으로</button>
          <button type="button" class="btn small" id="w-buy-own">이미 받았어요 → 바로 옷장으로</button>
        </div></div>`;
      // toOrder: true = 주문 내역으로, false = 바로 옷장으로
      const move = async (btn, toOrder) => {
        const w = read();
        if (!w.name) return fieldError($("#w-name"), "제품명을 입력하세요.");
        const paid = digits(slot.querySelector("#w-bprice").value);
        const order = {
          name: w.name,
          brand: w.brand,
          category: w.category,
          price: paid ? Number(paid) : null,
          ordered: slot.querySelector("#w-bdate").value,
          size: w.size,
          color: w.color,
          shop: w.shop,
          url: w.url,
          memo: w.memo,
          photo: w.photo,
          orderNo: "",
          carrier: "",
          trackNo: "",
          stage: "ordered",
          createdAt: Date.now(),
        };
        btn.disabled = true;
        const oid = newId("o");
        const saved = toOrder
          ? await guard(store.saveOrder(oid, order))
          : await guard(store.saveCloth(newId("c"), orderToCloth(order, false)));
        if (!saved) return (btn.disabled = false);
        if (toOrder) {
          S.orders[oid] = order;
          S.shopMode = "order"; // 방금 옮긴 주문이 보이도록 주문 화면으로
          setLS("wardrobe-shopmode", "order");
          applyViews();
        }
        delete S.wishes[id];
        await guard(store.deleteWish(id));
        closeModal();
        toast(toOrder ? "주문 내역에 추가했습니다." : "옷장에 추가했습니다.");
      };
      slot.querySelector("#w-buy-yes").onclick = (e) => move(e.target, true);
      slot.querySelector("#w-buy-own").onclick = (e) => move(e.target, false);
      slot.querySelector("#w-bdate").focus();
    };
  }
  $("#wed").onsubmit = async (e) => {
    e.preventDefault();
    const w = read();
    if (!w.name) return fieldError($("#w-name"), "제품명을 입력하세요.");
    // 저장에 성공한 뒤에 창을 닫음 (실패하면 입력한 내용이 그대로 남음)
    $("#w-submit").disabled = true;
    const wid = id || newId("w");
    if (await guard(store.saveWish(wid, w))) {
      S.wishes[wid] = w;
      closeModal();
      toast(id ? "수정했습니다." : "위시리스트에 담았습니다.");
    } else $("#w-submit").disabled = false;
  };
}

/* ---------- 화면: 주문 (주문 → 배송 → 도착·시착 → 구매확정 / 반품) ----------
   - 배송 대기·배송 중인 주문과 반품 내역은 orders 에 보관 (stage: "ordered" | "returned")
   - 도착하면 옷장(clothes)으로 옮기고 trial: {arrived: 도착일} 로 "시착 중" 표시
   - orderUrl: 쇼핑몰의 주문 상세 화면 주소(예: 크림 구매 내역). 로그인이 필요한 화면이라 내용을 읽어 올 수는 없고, 새 탭으로 열기만 함
   - 구매확정하면 trial 을 떼고, 반품하면 옷장에서 빼서 orders 에 반품 내역으로 남김 */
const CARRIERS = ["CJ대한통운", "한진택배", "롯데택배", "우체국택배", "로젠택배", "쿠팡", "기타"];
const RETURN_REASONS = ["사이즈", "핏", "색상", "품질", "변심", "기타"];
const RETURN_DAY_CHOICES = [3, 7, 14, 30];
const URGENT_DAYS = 2; // 반품 기한이 이만큼 남으면 빨갛게 강조

// 반품 기한까지 남은 날 (0 = 오늘까지, 음수 = 지남)
const trialLeft = (v) => S.returnDays - daysSince(v.trial.arrived);
const trialBadge = (v) => {
  const left = trialLeft(v);
  return `<span class="badge${left <= URGENT_DAYS ? " warn" : ""}">시착 중 · ${left > 0 ? "D-" + left : left === 0 ? "오늘까지" : "기한 지남"}</span>`;
};
const trialLine = (v) => {
  const left = trialLeft(v);
  const due = addDays(parse(v.trial.arrived), S.returnDays);
  return `반품 기한 ${kdate(due)}까지 · ${left > 0 ? left + "일 남음" : left === 0 ? "오늘까지" : -left + "일 지남"}`;
};
// 배송조회: 택배사 조회 화면을 운송장 번호가 채워진 채로 새 탭에 엶 (목록에 없는 택배사는 검색 화면으로)
const TRACK_URLS = {
  CJ대한통운: (no) => "https://trace.cjlogistics.com/next/tracking.html?wblNo=" + no,
  한진택배: (no) => "https://www.hanjin.com/kor/CMS/DeliveryMgr/WaybillResult.do?mCode=MN038&schLang=KR&wblnumText2=" + no,
  롯데택배: (no) => "https://www.lotteglogis.com/home/reservation/tracking/linkView?InvNo=" + no,
  우체국택배: (no) => "https://service.epost.go.kr/trace.RetrieveDomRigiTraceList.comm?sid1=" + no + "&displayHeader=N",
  로젠택배: (no) => "https://www.ilogen.com/web/personal/trace/" + no,
};
const trackNoOf = (o) => String(o.trackNo || "").replace(/[^0-9A-Za-z]/g, ""); // 하이픈·띄어쓰기 제거
const trackUrl = (o) => {
  const no = trackNoOf(o);
  if (!no) return "";
  const direct = TRACK_URLS[o.carrier];
  return direct
    ? direct(no)
    : "https://search.naver.com/search.naver?query=" +
        encodeURIComponent(`${o.carrier && o.carrier !== "기타" ? o.carrier + " " : ""}택배조회 ${no}`);
};
// 쇼핑몰의 주문 상세 화면으로 가는 버튼
const orderLink = (x) => {
  const u = safeUrl(x.orderUrl);
  return u ? `<a class="go-link" href="${esc(u)}" target="_blank" rel="noopener" data-act="link">주문 상세 ↗</a>` : "";
};
// 주문 정보 → 옷장에 넣을 옷. trial: 시착 중으로 넣을지
const orderToCloth = (o, trial) => ({
  name: o.name,
  brand: o.brand || "",
  category: o.category,
  price: o.price ?? null,
  purchased: o.ordered || todayStr(),
  rebuy: "",
  seasons: [],
  size: o.size || "",
  color: o.color || "",
  shop: o.shop || "",
  memo: o.memo || "",
  sold: false,
  soldPrice: null,
  soldDate: "",
  photo: o.photo || "",
  url: o.url || "",
  wornAdj: 0,
  washAdj: 0,
  createdAt: Date.now(),
  ...pickPriceExtra(o),
  ...(o.orderNo ? { orderNo: o.orderNo } : {}),
  ...(o.orderUrl ? { orderUrl: o.orderUrl } : {}),
  ...(trial ? { trial: { arrived: todayStr() } } : {}),
});
const cardHead = (x, act, badge) => {
  const ph = photoSrc(x.photo);
  const sub = subLine(x.brand, x.size, x.color);
  return `<div class="top">${catTag(x.category)}${badge}</div>
    <div class="namebox">
      ${ph ? zoomImg(ph, x.name, 'class="thumb" width="56" height="56" loading="lazy" decoding="async"') : ""}
      <div class="min0">
        <h3 class="name"><button type="button" class="name-btn" data-act="${act}" data-id="${esc(x.id)}">${esc(x.name)}</button></h3>
        ${sub ? `<div class="brandname">${sub}</div>` : ""}
      </div>
    </div>`;
};
// 배송 대기·배송 중인 주문 카드
function orderCard(o) {
  const track = trackUrl(o);
  const waited = o.ordered ? Math.max(0, daysSince(o.ordered)) : null;
  return `<article class="item" data-act="oOpen" data-id="${esc(o.id)}">
    ${cardHead(o, "oOpen", `<span class="badge">${o.trackNo ? "배송 중" : "배송 대기"}</span>`)}
    <div class="meta">
      <div><span>결제가</span><b class="num">${won(o.price)}</b></div>
      <div><span>주문일</span><b class="num">${o.ordered ? shortDate(o.ordered) : "–"}</b></div>
      <div><span>주문 후</span><b class="num">${waited == null ? "–" : waited + "일"}</b></div>
    </div>
    ${priceLine(o)}
    ${
      o.shop || o.orderNo || orderLink(o)
        ? `<div class="shop-row"><span class="shop">${subLine(o.shop && "구입처 · " + o.shop, o.orderNo && "주문번호 " + o.orderNo)}</span>${orderLink(o)}</div>`
        : ""
    }
    <div class="shop-row">
      ${
        track
          ? `<span class="shop">${subLine(o.carrier, o.trackNo)}</span><a class="go-link" href="${esc(track)}" target="_blank" rel="noopener" data-act="track" data-no="${esc(trackNoOf(o))}">배송조회 ↗</a>`
          : `<span class="shop">운송장 번호를 넣으면 배송조회 버튼이 생깁니다</span>`
      }
    </div>
    <div class="row-end"><button type="button" class="btn small primary" data-act="oArrive" data-id="${esc(o.id)}">도착했어요</button></div>
  </article>`;
}
// 시착 중인 옷 카드 (옷장에 있는 옷)
function trialCard(x) {
  const urgent = trialLeft(x) <= URGENT_DAYS;
  return `<article class="item" data-act="tOpen" data-id="${esc(x.id)}">
    ${cardHead(x, "tOpen", trialBadge(x))}
    <div class="meta">
      <div><span>결제가</span><b class="num">${won(x.price)}</b></div>
      <div><span>도착일</span><b class="num">${shortDate(x.trial.arrived)}</b></div>
      <div><span>착용</span><b class="num">${x.worn}회</b></div>
    </div>
    ${priceLine(x)}
    <div class="lastworn${urgent ? " idle" : ""}">${trialLine(x)}</div>
    ${orderLink(x) ? `<div class="shop-row"><span class="shop">구매확정·반품 신청은 쇼핑몰에서</span>${orderLink(x)}</div>` : ""}
    <div class="row-end">
      <button type="button" class="btn small" data-act="tReturn" data-id="${esc(x.id)}" aria-label="${esc(x.name)} 반품">반품</button>
      <button type="button" class="btn small primary" data-act="tConfirm" data-id="${esc(x.id)}" aria-label="${esc(x.name)} 구매확정">구매확정</button>
    </div>
  </article>`;
}
function renderOrder() {
  const body = $id("order-body");
  const withId = ([id, o]) => ({ id, ...o });
  const pending = Object.entries(S.orders)
    .filter(([, o]) => o.stage !== "returned")
    .map(withId)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const returned = Object.entries(S.orders)
    .filter(([, o]) => o.stage === "returned")
    .map(withId)
    .sort((a, b) => String(b.returnedAt).localeCompare(String(a.returnedAt)));
  const counts = wearCounts(null, null).c;
  const trials = Object.entries(S.clothes)
    .filter(([, v]) => v.trial && !v.sold)
    .map(([id, v]) => ({ id, ...v, worn: totalWorn(id, counts) }))
    .sort((a, b) => trialLeft(a) - trialLeft(b)); // 기한이 급한 순
  const reasons = {};
  returned.forEach((o) => (reasons[o.returnReason || "기타"] = (reasons[o.returnReason || "기타"] || 0) + 1));
  const returnedRow = (o) => `<tr>
    <td class="num">${o.returnedAt ? shortDate(o.returnedAt) : "–"}</td><td>${esc(o.name)}</td><td>${esc(o.shop || "–")}</td>
    <td class="r num">${won(o.price)}</td>
    <td><b>${esc(o.returnReason || "기타")}</b>${o.returnNote ? ` · ${esc(o.returnNote)}` : ""}</td>
    <td class="r">${safeUrl(o.orderUrl) ? `<a class="link-btn" href="${esc(safeUrl(o.orderUrl))}" target="_blank" rel="noopener">주문 상세 ↗</a> ` : ""}<button type="button" class="link-btn" data-act="rDel" data-id="${esc(o.id)}" aria-label="${esc(o.name)} 반품 기록 삭제">삭제</button></td></tr>`;

  body.innerHTML = !S.loaded
    ? `<div class="empty">불러오는 중…</div>`
    : `<div class="stack">
    <div class="toolbar">
      <button type="button" class="btn primary" data-act="oAdd" id="o-add">+ 주문 추가</button><span class="grow"></span>
      <span class="status">배송 ${pending.length} · 시착 ${trials.length} · 반품 ${returned.length}</span>
      <select class="inline compact" id="o-days" data-chg="oDays" aria-label="반품 기한">${options(
        RETURN_DAY_CHOICES.map((n) => [n, `반품 기한: 도착 후 ${n}일`]),
        S.returnDays,
      )}</select>
    </div>
    <h3 class="section-title">배송 대기 · 배송 중 (${pending.length})</h3>
    ${
      pending.length
        ? `<div class="closet">${pending.map(orderCard).join("")}</div>`
        : `<div class="empty">배송을 기다리는 주문이 없습니다. 옷을 주문했다면 [+ 주문 추가]로 적어 두거나, 위시에서 [구매했어요]를 누르세요.</div>`
    }
    <h3 class="section-title">시착 중 — 구매확정 전 (${trials.length})</h3>
    ${
      trials.length
        ? `<div class="closet">${trials.map(trialCard).join("")}</div>`
        : `<div class="empty">도착한 옷이 여기에 모입니다. 입어 보고 반품 기한 안에 구매확정이나 반품을 정하세요.</div>`
    }
    <h3 class="section-title">반품 내역 (${returned.length}건 · ${won(sum(returned, (o) => o.price))})</h3>
    ${
      returned.length
        ? `<div class="chips" aria-label="반품 사유별 건수">${Object.entries(reasons)
            .sort((a, b) => b[1] - a[1])
            .map(([r, n]) => `<span class="ripe">${esc(r)} ${n}건</span>`)
            .join("")}</div>
      <div class="tablewrap"><table>
        <thead><tr><th scope="col">반품일</th><th scope="col">제품명</th><th scope="col">구입처</th><th scope="col" class="r">결제가</th><th scope="col">사유</th><th scope="col"><span class="sr-only">관리</span></th></tr></thead>
        <tbody>${returned.map(returnedRow).join("")}</tbody></table></div>`
        : `<div class="empty">반품한 옷이 없습니다.</div>`
    }
    <p class="status">도착한 옷은 옷장에 '시착 중'으로 들어가 바로 착용을 기록할 수 있습니다. 반품하면 옷장·착용 기록·지출 통계에서 빠지고 사유만 여기에 남습니다.</p>
  </div>`;
}

// 도착했어요: 주문 → 옷장(시착 중)
async function arriveOrder(id) {
  if (!canWrite()) return;
  const order = S.orders[id];
  const cid = newId("c");
  if (!(await guard(store.saveCloth(cid, orderToCloth(order, true))))) return;
  delete S.orders[id];
  await guard(store.deleteOrder(id));
  refresh();
  toast(`${order.name} — 옷장에 '시착 중'으로 넣었습니다.`, async () => {
    if (!(await guard(store.saveOrder(id, order)))) return;
    S.orders[id] = order;
    await guard(store.deleteCloth(cid));
    refresh();
  });
}
// 구매확정: 시착 중 표시를 뗌
async function confirmCloth(id) {
  if (!canWrite()) return;
  const before = cleanCloth(S.clothes[id]);
  const put = async (v) => {
    S.clothes[id] = v;
    refresh();
    return guard(store.saveCloth(id, v));
  };
  const kept = { ...before };
  delete kept.trial;
  if (await put(kept)) toast(`${before.name} — 구매확정했습니다.`, () => put(before));
}
// 반품: 사유를 적고 옷장에서 빼서 반품 내역으로
function openReturn(id) {
  const v = S.clothes[id];
  let reason = "";
  const root = openModal(
    `<form class="modal" id="ret" novalidate>
    <h2 id="modal-title">반품 기록</h2>
    <p class="status">${esc(v.name)}${v.price ? " · " + won(v.price) : ""} — 반품하면 옷장과 착용 기록에서 빠지고, 지출 통계에서도 제외됩니다.</p>
    <div class="f">
      <span id="ret-label">반품 사유 *</span>
      <div class="chips" role="group" aria-labelledby="ret-label">${RETURN_REASONS.map(
        (r) => `<button type="button" class="chip" data-reason="${r}" aria-pressed="false">${r}</button>`,
      ).join("")}</div>
    </div>
    <label class="f">자세한 이유<textarea id="ret-note" rows="2" placeholder="예: 어깨가 커서 한 치수 작게 다시 주문"></textarea></label>
    <label class="f">반품일<input type="date" id="ret-date" value="${todayStr()}"></label>
    <div class="row-end">
      <button type="button" class="btn" id="ret-cancel">취소</button>
      <button type="submit" class="btn primary" id="ret-submit">반품 처리</button>
    </div>
  </form>`,
    "[data-reason]",
  );
  const $ = (s) => root.querySelector(s);
  const chips = [...root.querySelectorAll("[data-reason]")];
  chips.forEach((b) => {
    b.onclick = () => {
      reason = b.dataset.reason;
      chips.forEach((x) => x.setAttribute("aria-pressed", x === b));
      markDirty();
    };
  });
  $("#ret-cancel").onclick = closeModal;
  $("#ret").onsubmit = async (e) => {
    e.preventDefault();
    if (!reason) {
      chips[0].focus();
      return toast("반품 사유를 골라 주세요.");
    }
    const record = {
      name: v.name,
      brand: v.brand || "",
      category: v.category,
      price: v.price ?? null,
      ...pickPriceExtra(v),
      ordered: v.purchased || "",
      size: v.size || "",
      color: v.color || "",
      shop: v.shop || "",
      url: v.url || "",
      memo: v.memo || "",
      photo: v.photo || "",
      orderNo: v.orderNo || "",
      orderUrl: v.orderUrl || "",
      stage: "returned",
      arrived: v.trial ? v.trial.arrived : "",
      returnedAt: $("#ret-date").value || todayStr(),
      returnReason: reason,
      returnNote: $("#ret-note").value.trim(),
      createdAt: Date.now(),
    };
    const rid = newId("o");
    const undo = clothSnapshot(id);
    $("#ret-submit").disabled = true;
    if (!(await guard(store.saveOrder(rid, record)))) return ($("#ret-submit").disabled = false);
    S.orders[rid] = record;
    await guard(store.deleteCloth(id));
    closeModal();
    toast(`${v.name} — 반품으로 기록했습니다.`, async () => {
      delete S.orders[rid];
      await guard(store.deleteOrder(rid));
      await restoreCloth(undo);
    });
  };
}

/* ---------- 주문 추가/수정 ---------- */
const BLANK_ORDER = {
  name: "",
  brand: "",
  category: "top",
  price: "",
  ordered: "",
  size: "",
  color: "",
  shop: "",
  url: "",
  memo: "",
  photo: "",
  orderNo: "",
  orderUrl: "",
  carrier: "",
  trackNo: "",
};
function openOrderEditor(id) {
  const v = id ? { ...BLANK_ORDER, ...S.orders[id] } : { ...BLANK_ORDER, ordered: todayStr() };
  const root = openModal(
    `<form class="modal" id="oed" novalidate>
    <h2 id="modal-title">${id ? "주문 수정" : "주문 추가"}</h2>
    ${urlField("o", v.url)}
    <label class="f">제품명 *<input id="o-name" required aria-required="true" value="${esc(v.name)}"></label>
    ${photoField("o")}
    <div class="grid2">
      <label class="f">브랜드<input id="o-brand" value="${esc(v.brand)}"></label>
      <label class="f">분류<select id="o-cat">${options(
        CATS.map((c) => [c.k, c.n]),
        v.category,
      )}</select></label>
      ${priceFields("o", v)}
      <label class="f">주문일<input id="o-date" type="date" value="${esc(v.ordered)}"></label>
      <label class="f">사이즈<input id="o-size" value="${esc(v.size)}"></label>
      <label class="f">색상<input id="o-color" value="${esc(v.color)}"></label>
      <label class="f">구입처<input id="o-shop" list="shop-list" autocomplete="off" value="${esc(v.shop || "")}" placeholder="예: 무신사, 크림"></label>
      <label class="f">주문번호 <input id="o-no" autocomplete="off" value="${esc(v.orderNo)}" placeholder="선택"></label>
      ${shopDatalist()}
      <label class="f span-all">주문 상세 페이지 링크 <span class="hint">(쇼핑몰의 주문·배송 화면 주소. 카드에서 바로 열 수 있습니다)</span>
        <input id="o-ourl" inputmode="url" autocapitalize="off" autocomplete="off" value="${esc(v.orderUrl)}" placeholder="예: https://kream.co.kr/my/buying/…"></label>
      <label class="f">택배사<select id="o-carrier">${options([["", "아직 모름"], ...CARRIERS.map((c) => [c, c])], v.carrier)}</select></label>
      <label class="f">운송장 번호<input id="o-track" inputmode="numeric" autocomplete="off" value="${esc(v.trackNo)}" placeholder="넣으면 배송조회 버튼이 생깁니다"></label>
    </div>
    <label class="f">메모<textarea id="o-memo" rows="2">${esc(v.memo)}</textarea></label>
    <div class="actions">
      <div>${id ? `<button type="button" class="btn danger" id="o-del">삭제</button>` : ""}</div>
      <div><button type="button" class="btn" id="o-cancel">취소</button><button type="submit" class="btn primary" id="o-submit">${id ? "저장" : "추가"}</button></div>
    </div>
    <div id="o-slot"></div>
  </form>`,
    id ? "#o-track" : "#o-url",
  );
  const $ = (s) => root.querySelector(s);
  $("#o-cancel").onclick = closeModal;
  bindUrlFill(root, "o", bindPhoto(root, "o", v));
  bindPrice(root, "o");
  const read = () => {
    const price = digits($("#o-price").value);
    return {
      name: $("#o-name").value.trim(),
      brand: $("#o-brand").value.trim(),
      category: $("#o-cat").value,
      price: price ? Number(price) : null,
      ...readPriceExtra(root, "o"),
      ordered: $("#o-date").value,
      size: $("#o-size").value.trim(),
      color: $("#o-color").value.trim(),
      shop: $("#o-shop").value.trim(),
      url: safeUrl($("#o-url").value.trim()),
      photo: safePhoto(v.photo),
      memo: $("#o-memo").value.trim(),
      orderNo: $("#o-no").value.trim(),
      orderUrl: safeUrl($("#o-ourl").value.trim()),
      carrier: $("#o-carrier").value,
      trackNo: $("#o-track").value.trim(),
      stage: "ordered",
      createdAt: v.createdAt || Date.now(),
    };
  };
  if (id) {
    $("#o-del").onclick = () => {
      const slot = $("#o-slot");
      slot.innerHTML = `<div class="confirm" role="alert">주문을 취소했거나 잘못 넣은 경우에 지웁니다. 지울까요? <button type="button" class="btn danger small" id="o-del-yes">삭제할게요</button></div>`;
      slot.querySelector("#o-del-yes").onclick = async () => {
        const saved = S.orders[id];
        delete S.orders[id];
        closeModal();
        if (!(await guard(store.deleteOrder(id)))) return;
        toast("주문을 삭제했습니다.", async () => {
          if (await guard(store.saveOrder(id, saved))) {
            S.orders[id] = saved;
            refresh();
          }
        });
      };
      slot.querySelector("#o-del-yes").focus();
    };
  }
  $("#oed").onsubmit = async (e) => {
    e.preventDefault();
    const order = read();
    if (!order.name) return fieldError($("#o-name"), "제품명을 입력하세요.");
    $("#o-submit").disabled = true;
    const oid = id || newId("o");
    if (await guard(store.saveOrder(oid, order))) {
      S.orders[oid] = order;
      closeModal();
      toast(id ? "수정했습니다." : "주문 내역에 추가했습니다.");
    } else $("#o-submit").disabled = false;
  };
}

delegate($id("view-order"), {
  smode: (btn) => setShopMode(btn), // app.js 에 있는 함수라 누를 때 찾음
  link() {},
  // 배송조회: 링크는 그대로 열리고, 조회 화면에 번호가 비어 있을 때 붙여 넣을 수 있게 운송장 번호를 복사해 둠
  track(a) {
    try {
      navigator.clipboard.writeText(a.dataset.no).then(
        () => toast("운송장 번호를 복사했습니다. 조회 화면에 번호가 비어 있으면 붙여 넣으세요."),
        () => {},
      );
    } catch (e) {}
  },
  oAdd: () => openOrderEditor(null),
  oOpen: (t) => openOrderEditor(t.dataset.id),
  oArrive: (t) => arriveOrder(t.dataset.id),
  oDays(sel) {
    S.returnDays = Number(sel.value) || 7;
    setLS("wardrobe-returndays", String(S.returnDays));
    renderOrder();
  },
  tOpen: (t) => openEditor(t.dataset.id),
  tConfirm: (t) => confirmCloth(t.dataset.id),
  tReturn: (t) => openReturn(t.dataset.id),
  async rDel(t) {
    if (!canWrite()) return;
    const id = t.dataset.id;
    const saved = S.orders[id];
    delete S.orders[id];
    renderOrder();
    if (!(await guard(store.deleteOrder(id)))) return;
    toast("반품 기록을 삭제했습니다.", async () => {
      if (await guard(store.saveOrder(id, saved))) {
        S.orders[id] = saved;
        refresh();
      }
    });
  },
});

