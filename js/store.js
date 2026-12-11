/* ---------- 데이터 형식 버전 ----------
   저장된 기록과 백업 파일에는 dataVersion 이 들어 있다. 형식을 바꿀 때는
   (1) DATA_VERSION 을 1 올리고 (2) migrateData 에 "from < 새 버전" 단계를 하나 더한다.
   예전 형식을 고치는 코드는 전부 migrateData 한 곳에만 둔다. (normCloth 등은 모양만 맞춤) */
const DATA_VERSION = 3;
const REBUY = [
  ["yes", "또 살래요"],
  ["maybe", "글쎄요"],
  ["no", "안 살래요"],
];
const REBUY_N = Object.fromEntries(REBUY);
const SEASONS = [
  ["spring", "봄"],
  ["summer", "여름"],
  ["fall", "가을"],
  ["winter", "겨울"],
];
const SEASON_N = Object.fromEntries(SEASONS);
const SEASON_KO = Object.fromEntries(SEASONS.map(([k, n]) => [n, k]));

const asObj = (o) => (o && typeof o === "object" && !Array.isArray(o) ? o : {});

// 구입처에 섞인 메모 분리: "크림 (잔여재고 입고)" → ["크림", "잔여재고 입고"]
function splitShop(t) {
  t = String(t || "").trim();
  let m = t.match(/^(.+?)\s*[(（]([^)）]+)[)）]\s*$/);
  if (m) return [m[1].trim(), m[2].trim()];
  m = t.match(/^(.+?)\s+[-–]\s+(.+)$/);
  if (m) return [m[1].trim(), m[2].trim()];
  return [t, ""];
}
// 예전에 따로 적던 포인트 사용액을 "적립금·포인트" 한 칸(mileage)으로 합침
function mergePoint(v) {
  if (Number(v.point) > 0) v.mileage = (Number(v.mileage) || 0) + Number(v.point);
  delete v.point;
}
// 예전 형식 → 지금 형식 (한 번만 실행되고, 실행 뒤 dataVersion 이 올라감)
function migrateData(x) {
  x = asObj(x);
  const from = Number(x.dataVersion) || 1;
  if (from >= DATA_VERSION) return x;
  const clothes = {};
  for (const [id, v0] of Object.entries(asObj(x.clothes))) {
    const v = { ...asObj(v0) };
    if (from < 2) {
      // '판매완료' 분류 → 상태로
      if (v.category === "sold") {
        v.category = "none";
        v.sold = true;
      }
      mergePoint(v);
      // 구입처 칸이 생기기 전: 메모 내용을 구입처로
      if (v.shop === undefined) {
        const memo = String(v.memo || "").trim();
        v.shop = memo;
        if (memo) v.memo = "";
      }
      // 구입처에 섞인 메모 분리
      if ((v.shopV || 0) < 2) {
        const [shop, note] = splitShop(v.shop);
        if (note) {
          v.shop = shop;
          v.memo = [String(v.memo || "").trim(), note].filter(Boolean).join(" / ");
        }
      }
    }
    if (from < 3) {
      // 별점 → 재구매 의사 (4~5점=또 산다, 3점=글쎄, 1~2점=안 산다)
      const r = Number(v.rating) || 0;
      if (r && !v.rebuy) v.rebuy = r >= 4 ? "yes" : r === 3 ? "maybe" : "no";
      delete v.rating;
      delete v.shopV;
      delete v._migrated;
    }
    clothes[id] = v;
  }
  const orders = {};
  for (const [id, v0] of Object.entries(asObj(x.orders))) {
    const v = { ...asObj(v0) };
    if (from < 2) mergePoint(v);
    orders[id] = v;
  }
  return { ...x, clothes, orders, dataVersion: DATA_VERSION };
}

/* ---------- 모양 맞추기 (형식 변환은 위 migrateData 가 담당) ---------- */
const normSeasons = (a) =>
  Array.isArray(a) ? [...new Set(a.map((s) => SEASON_KO[s] || s).filter((s) => SEASON_N[s]))] : [];
function normCloth(v) {
  v = { ...asObj(v) };
  if (!CAT[v.category]) v.category = "none";
  v.sold = !!v.sold;
  v.wornAdj = Math.round(Number(v.wornAdj) || 0); // 캘린더 밖에서 입은 횟수 (직접 입력분)
  v.washAdj = Math.round(Number(v.washAdj) || 0); // 세탁 탭에 기록하기 전에 빤 횟수 (직접 입력분)
  v.photo = safePhoto(v.photo);
  v.rebuy = REBUY_N[v.rebuy] ? v.rebuy : "";
  v.seasons = normSeasons(v.seasons);
  // 시착 중(도착 후 구매확정 전) 표시: {arrived: 도착일}
  if (v.trial && /^\d{4}-\d{2}-\d{2}$/.test(v.trial.arrived || "")) v.trial = { arrived: v.trial.arrived };
  else delete v.trial;
  return v;
}
// 예전 화면 코드와의 호환용 (지금은 복사만 함)
const cleanCloth = (v) => ({ ...v });
const normWish = (v) => {
  v = { ...asObj(v) };
  v.photo = safePhoto(v.photo);
  return v;
};
const normOrder = (v) => {
  v = { ...asObj(v) };
  v.photo = safePhoto(v.photo);
  v.stage = v.stage === "returned" ? "returned" : "ordered";
  v.orderUrl = safeUrl(String(v.orderUrl || ""));
  if (!CAT[v.category]) v.category = "none";
  return v;
};
// 날짜별 세탁 기록: [{id, m}] (예전 형식인 id 문자열도 허용)
const normWash = (a) =>
  Array.isArray(a)
    ? a
        .map((w) => (typeof w === "string" ? { id: w, m: "water" } : w && w.id ? { id: String(w.id), m: WASH_N[w.m] ? w.m : "etc" } : null))
        .filter(Boolean)
    : [];
// 쇼핑몰 바로가기: [{name, url}] (http·https 주소만 남김)
const normLinks = (a) =>
  Array.isArray(a)
    ? a
        .map((l) => ({ name: String((l && l.name) || "").trim(), url: safeUrl(String((l && l.url) || "").trim()) }))
        .filter((l) => l.url && l.name)
    : [];
// 코디 세트: {name, items:[옷 id], createdAt}
const normSet = (v) => {
  v = asObj(v);
  const items = Array.isArray(v.items) ? [...new Set(v.items.map(String))] : [];
  return { name: String(v.name || "").trim() || "이름 없는 세트", items, createdAt: Number(v.createdAt) || 0, ...(v.updatedAt ? { updatedAt: Number(v.updatedAt) } : {}) };
};
// 저장된 내용·백업 파일 전체를 화면에서 쓰는 모양으로 정리
function normData(x) {
  x = migrateData(x);
  const out = {
    dataVersion: DATA_VERSION,
    clothes: {},
    wears: {},
    washes: {},
    looks: {},
    notes: {},
    wishes: {},
    orders: {},
    sets: {},
    deleted: {}, // 지운 항목 표시 {"c:<id>": 지운 시각} — 다른 기기 백업을 합칠 때 되살아나지 않게
    principle: String(x.principle || ""),
    budget: Number(x.budget) || 0,
    links: normLinks(x.links),
    hiddenShops: Array.isArray(x.hiddenShops) ? x.hiddenShops.map(String) : [],
  };
  for (const [id, v] of Object.entries(asObj(x.clothes))) out.clothes[id] = normCloth(v);
  for (const [id, v] of Object.entries(asObj(x.wishes))) out.wishes[id] = normWish(v);
  for (const [id, v] of Object.entries(asObj(x.orders))) out.orders[id] = normOrder(v);
  for (const [id, v] of Object.entries(asObj(x.notes))) out.notes[id] = { ...asObj(v) };
  for (const [id, v] of Object.entries(asObj(x.sets))) out.sets[id] = normSet(v);
  for (const [k, t] of Object.entries(asObj(x.deleted))) if (Number(t) > 0) out.deleted[k] = Number(t);
  for (const [day, items] of Object.entries(asObj(x.wears))) if (Array.isArray(items) && items.length) out.wears[day] = [...items];
  for (const [day, items] of Object.entries(asObj(x.washes))) {
    const n = normWash(items);
    if (n.length) out.washes[day] = n;
  }
  for (const [day, p] of Object.entries(asObj(x.looks))) if (safePhoto(p)) out.looks[day] = p;
  return out;
}
const fmtSize = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + "MB" : Math.max(1, Math.round(n / 1024)) + "KB");

/* ---------- 다른 기기 백업 합치기 ----------
   옷·위시·주문·생각·세트: 양쪽에 다 있으면 나중에 고친 쪽(updatedAt)을, 한쪽에만 있으면 그대로 더함.
   지운 표시(deleted)가 더 최근이면 지운 상태를 따름.
   착용·세탁 기록: 날짜별로 양쪽 옷을 모두 남김. 코디 사진·철학·예산: 지금 기기에 없을 때만 가져옴 */
const MERGE_KINDS = [
  ["clothes", "c"],
  ["wishes", "w"],
  ["orders", "o"],
  ["notes", "n"],
  ["sets", "s"],
];
const stampOf = (v) => Number(v && (v.updatedAt || v.createdAt)) || 0;
function mergeData(cur, inc) {
  const out = JSON.parse(JSON.stringify(cur));
  const stat = { added: 0, updated: 0, removed: 0, days: 0 };
  const tomb = { ...cur.deleted };
  for (const [k, t] of Object.entries(inc.deleted)) tomb[k] = Math.max(tomb[k] || 0, t);
  for (const [name, p] of MERGE_KINDS) {
    for (const [id, v] of Object.entries(inc[name])) {
      const t = tomb[p + ":" + id];
      if (t && t >= stampOf(v)) continue;
      const mine = out[name][id];
      if (!mine) {
        out[name][id] = v;
        stat.added++;
      } else if (stampOf(v) > stampOf(mine)) {
        out[name][id] = v;
        stat.updated++;
      }
    }
    for (const [id, v] of Object.entries(out[name])) {
      const t = tomb[p + ":" + id];
      if (t && t >= stampOf(v)) {
        delete out[name][id];
        stat.removed++;
      }
    }
  }
  out.deleted = tomb;
  for (const [day, items] of Object.entries(inc.wears)) {
    const next = [...new Set([...(out.wears[day] || []), ...items])];
    if (next.length !== (out.wears[day] || []).length) stat.days++;
    out.wears[day] = next;
  }
  for (const [day, items] of Object.entries(inc.washes)) {
    const cur2 = out.washes[day] || [];
    const add = items.filter((w) => !cur2.some((x) => x.id === w.id));
    if (add.length) out.washes[day] = [...cur2, ...add];
  }
  // 지워진 옷의 착용·세탁 기록은 빼고, 빈 날은 없앰
  for (const [day, items] of Object.entries(out.wears)) {
    out.wears[day] = items.filter((id) => out.clothes[id]);
    if (!out.wears[day].length) delete out.wears[day];
  }
  for (const [day, items] of Object.entries(out.washes)) {
    out.washes[day] = items.filter((w) => out.clothes[w.id]);
    if (!out.washes[day].length) delete out.washes[day];
  }
  for (const [day, p] of Object.entries(inc.looks)) if (!out.looks[day]) out.looks[day] = p;
  if (!out.principle) out.principle = inc.principle;
  if (!out.budget) out.budget = inc.budget;
  const urls = new Set(out.links.map((l) => l.url));
  inc.links.forEach((l) => urls.has(l.url) || out.links.push(l));
  out.hiddenShops = [...new Set([...out.hiddenShops, ...inc.hiddenShops])];
  return { data: out, stat };
}

/* ---------- 사진 저장소 (IndexedDB) ----------
   photos: "c:<옷 id>", "w:<위시 id>", "o:<주문 id>", "l:<날짜>" → 사진(data URL)
   meta: 자동 백업 폴더 등 이 기기 설정 */
let photoDBPromise = null;
function openPhotoDB() {
  if (photoDBPromise) return photoDBPromise;
  const open = new Promise((res) => {
    try {
      const rq = indexedDB.open("outfit-log", 2);
      rq.onupgradeneeded = () => {
        const db = rq.result;
        if (!db.objectStoreNames.contains("photos")) db.createObjectStore("photos");
        if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta");
      };
      rq.onsuccess = () => {
        rq.result.onversionchange = () => rq.result.close();
        res(rq.result);
      };
      rq.onerror = rq.onblocked = () => res(null);
    } catch (e) {
      res(null);
    }
  });
  return (photoDBPromise = Promise.race([open, sleep(3000).then(() => null)])); // 응답이 없으면 없는 것으로 봄
}
// work(store)를 실행하고 트랜잭션이 끝날 때까지 기다림 (중간에 실패하면 전부 취소됨)
function photoTx(db, mode, work, storeName = "photos") {
  return new Promise((res, rej) => {
    const tx = db.transaction(storeName, mode);
    tx.oncomplete = () => res();
    tx.onerror = tx.onabort = () => rej(tx.error || new Error("photo-db"));
    work(tx.objectStore(storeName));
  });
}
async function metaGet(key) {
  const db = await openPhotoDB();
  if (!db) return null;
  let v = null;
  try {
    await photoTx(db, "readonly", (st) => (st.get(key).onsuccess = (e) => (v = e.target.result ?? null)), "meta");
  } catch (e) {}
  return v;
}
async function metaSet(key, value) {
  const db = await openPhotoDB();
  if (!db) throw new Error("no-db");
  await photoTx(db, "readwrite", (st) => (value == null ? st.delete(key) : st.put(value, key)), "meta");
}

/* ---------- 저장소: 이 브라우저 ----------
   기록과 사진을 모두 IndexedDB 에 저장한다 (meta 의 "records"·"rev", photos).
   - 기록과 바뀐 사진을 한 트랜잭션으로 저장하므로 중간에 실패해도 반쪽만 저장되지 않음
   - IndexedDB 는 여러 탭이 늘 같은 값을 보므로, 탭 사이 잠금(navigator.locks)과 저장 번호(rev)로
     다른 탭이 그사이 저장했으면 최신 기록을 다시 읽고 이번 변경만 그 위에 적용함 (동시에 열어도 덮이지 않음)
   - 저장하면 BroadcastChannel 로 다른 탭에 알려 바로 다시 읽게 함
   - 예전 저장 위치(localStorage "wardrobe-v1")의 기록은 처음 한 번 옮기고, "wardrobe-v1-legacy"로 보관만 함
   - IndexedDB 를 못 쓰는 환경에서만 예전처럼 localStorage 에 저장 */
function localStore() {
  const K = "wardrobe-v1";
  const LEGACY_K = "wardrobe-v1-legacy";
  const REV_K = "wardrobe-rev"; // localStorage 방식일 때만 사용
  let d = normData(null);
  let rev = 0;
  let db = null;
  let onChange = () => {};
  let warned = false;
  const chan = "BroadcastChannel" in window ? new BroadcastChannel("outfit-log") : null;
  const withLock = (fn) => (navigator.locks ? navigator.locks.request("outfit-log-save", fn) : fn());

  const photoKeys = (x) => [
    ...Object.entries(x.clothes).map(([id, v]) => ["c:" + id, v.photo]),
    ...Object.entries(x.wishes).map(([id, v]) => ["w:" + id, v.photo]),
    ...Object.entries(x.orders).map(([id, v]) => ["o:" + id, v.photo]),
    ...Object.entries(x.looks).map(([day, p]) => ["l:" + day, p]),
  ];
  const withoutPhotos = (m) => {
    const o = {};
    for (const [id, v] of Object.entries(m)) o[id] = v.photo ? { ...v, photo: "" } : v;
    return o;
  };
  const slim = (x) => ({
    ...x,
    clothes: withoutPhotos(x.clothes),
    wishes: withoutPhotos(x.wishes),
    orders: withoutPhotos(x.orders),
    looks: {},
  });
  const legacyRaw = () => {
    try {
      return JSON.parse(localStorage.getItem(K)) || JSON.parse(localStorage.getItem(LEGACY_K));
    } catch (e) {
      return null;
    }
  };
  // meta·photos 두 저장소를 한 트랜잭션으로
  function tx2(mode, work) {
    return new Promise((res, rej) => {
      const t = db.transaction(["meta", "photos"], mode);
      t.oncomplete = () => res();
      t.onerror = t.onabort = () => rej(t.error || new Error("db"));
      work(t.objectStore("meta"), t.objectStore("photos"));
    });
  }
  async function readRev() {
    if (!db) return Number(getLS(REV_K, "0")) || 0;
    let r = 0;
    await tx2("readonly", (meta) => (meta.get("rev").onsuccess = (e) => (r = Number(e.target.result) || 0)));
    return r;
  }
  // 기록 저장. photos: [[열쇠, 사진 또는 ""], …] 바뀐 사진만. clearPhotos: 사진 저장소를 비우고 다시 넣기
  async function writeAll(x, photos = [], clearPhotos = false) {
    if (db) {
      let next = 0;
      await tx2("readwrite", (meta, ph) => {
        meta.get("rev").onsuccess = (e) => {
          next = (Number(e.target.result) || 0) + 1;
          meta.put(next, "rev");
          meta.put(slim(x), "records");
          if (clearPhotos) ph.clear();
          photos.forEach(([k, p]) => (p ? ph.put(p, k) : ph.delete(k)));
        };
      });
      rev = next;
      return;
    }
    try {
      const next = (Number(getLS(REV_K, "0")) || 0) + 1;
      localStorage.setItem(REV_K, String(next));
      localStorage.setItem(K, JSON.stringify(x));
      rev = next;
    } catch (e) {
      if (e && (e.name === "QuotaExceededError" || e.code === 22)) throw { code: "quota_exceeded" };
      if (!warned) {
        warned = true;
        toast("이 브라우저에서는 저장할 수 없습니다. 크롬이나 엣지에서 일반 창으로 열어 주세요.");
      }
    }
  }
  // 저장된 기록 전체 읽기 (사진 붙여서). 반드시 잠금 안에서 부름
  async function loadAll() {
    if (!db) {
      rev = Number(getLS(REV_K, "0")) || 0;
      const raw = legacyRaw();
      const x = normData(raw);
      if (raw && (Number(raw.dataVersion) || 1) < DATA_VERSION) await writeAll(x);
      return x;
    }
    let raw = null;
    let photos = {};
    await tx2("readonly", (meta, ph) => {
      meta.get("rev").onsuccess = (e) => (rev = Number(e.target.result) || 0);
      meta.get("records").onsuccess = (e) => (raw = e.target.result || null);
      ph.openCursor().onsuccess = (e) => {
        const c = e.target.result;
        if (!c) return;
        photos[c.key] = c.value;
        c.continue();
      };
    });
    const moving = !raw; // 처음: 예전 저장 위치에서 옮겨 옴
    if (moving) raw = legacyRaw();
    const old = raw && (Number(raw.dataVersion) || 1) < DATA_VERSION;
    const x = normData(raw);
    // 기록 안에 사진이 들어 있으면(예전 방식) 사진 저장소로 옮길 목록
    const inline = photoKeys(x).filter(([k, p]) => p && photos[k] !== p);
    for (const [k, p] of Object.entries(photos)) {
      if (!safePhoto(p)) continue;
      const kind = k[0];
      const id = k.slice(2);
      if (kind === "c" && x.clothes[id] && !x.clothes[id].photo) x.clothes[id].photo = p;
      else if (kind === "w" && x.wishes[id] && !x.wishes[id].photo) x.wishes[id].photo = p;
      else if (kind === "o" && x.orders[id] && !x.orders[id].photo) x.orders[id].photo = p;
      else if (kind === "l" && !x.looks[id]) x.looks[id] = p;
    }
    if ((moving && raw) || old || inline.length) {
      await writeAll(x, inline);
      // 옮기기가 끝난 뒤에만 예전 위치를 보관용 이름으로 바꿈
      if (moving && localStorage.getItem(K) != null) {
        setLS(LEGACY_K, localStorage.getItem(K));
        try {
          localStorage.removeItem(K);
          localStorage.removeItem(REV_K);
        } catch (e) {}
      }
    }
    return x;
  }
  const reload = async () => {
    await withLock(async () => {
      d = await loadAll();
    });
    onChange(d);
  };
  const announce = () => chan && chan.postMessage("saved");
  // mutate(기록): 이번 변경. photos: 바뀐 사진만
  async function commit(mutate, photos = []) {
    try {
      await withLock(async () => {
        if ((await readRev()) !== rev) d = await loadAll(); // 다른 탭이 그사이 저장함 → 최신 기록 위에 이번 변경만 적용
        mutate(d);
        await writeAll(d, photos);
      });
    } catch (e) {
      await reload();
      throw { code: "quota_exceeded" };
    }
    announce();
    onChange(d);
    scheduleAutoBackup();
  }
  const photoChanged = (prev, next) => ((prev && prev.photo) || "") !== ((next && next.photo) || "");
  const stamped = (v) => ({ ...v, updatedAt: Date.now() });
  const tombstone = (x, key) => (x.deleted[key] = Date.now());

  return {
    kind: "local",
    start(cb) {
      onChange = cb;
      openPhotoDB().then((x) => {
        db = x;
        reload();
      });
      // 다른 탭에서 저장하면 이 탭도 최신 내용으로 다시 읽기
      if (chan) chan.onmessage = () => reload();
      window.addEventListener("storage", (e) => {
        if (!db && e.key === K) reload();
      });
    },
    saveCloth(id, v) {
      v = stamped(v);
      const ph = photoChanged(d.clothes[id], v) ? [["c:" + id, v.photo]] : [];
      return commit((x) => (x.clothes[id] = v), ph);
    },
    deleteCloth(id) {
      return commit(
        (x) => {
          delete x.clothes[id];
          tombstone(x, "c:" + id);
          for (const day in x.wears) {
            x.wears[day] = x.wears[day].filter((i) => i !== id);
            if (!x.wears[day].length) delete x.wears[day];
          }
          for (const day in x.washes) {
            x.washes[day] = x.washes[day].filter((w) => w.id !== id);
            if (!x.washes[day].length) delete x.washes[day];
          }
          for (const s of Object.values(x.sets)) s.items = s.items.filter((i) => i !== id);
        },
        [["c:" + id, ""]],
      );
    },
    setWear(day, items) {
      return commit((x) => (items.length ? (x.wears[day] = [...items]) : delete x.wears[day]));
    },
    setWash(day, items) {
      return commit((x) => (items.length ? (x.washes[day] = [...items]) : delete x.washes[day]));
    },
    setLook(day, photo) {
      return commit((x) => (photo ? (x.looks[day] = photo) : delete x.looks[day]), [["l:" + day, photo]]);
    },
    savePrinciple(t) {
      return commit((x) => (x.principle = t));
    },
    saveNote(id, v) {
      v = stamped(v);
      return commit((x) => (x.notes[id] = v));
    },
    deleteNote(id) {
      return commit((x) => {
        delete x.notes[id];
        tombstone(x, "n:" + id);
      });
    },
    saveWish(id, v) {
      v = stamped(v);
      const ph = photoChanged(d.wishes[id], v) ? [["w:" + id, v.photo]] : [];
      return commit((x) => (x.wishes[id] = v), ph);
    },
    deleteWish(id) {
      return commit(
        (x) => {
          delete x.wishes[id];
          tombstone(x, "w:" + id);
        },
        [["w:" + id, ""]],
      );
    },
    saveOrder(id, v) {
      v = stamped(v);
      const ph = photoChanged(d.orders[id], v) ? [["o:" + id, v.photo]] : [];
      return commit((x) => (x.orders[id] = v), ph);
    },
    deleteOrder(id) {
      return commit(
        (x) => {
          delete x.orders[id];
          tombstone(x, "o:" + id);
        },
        [["o:" + id, ""]],
      );
    },
    saveSet(id, v) {
      v = stamped(normSet(v));
      return commit((x) => (x.sets[id] = v));
    },
    deleteSet(id) {
      return commit((x) => {
        delete x.sets[id];
        tombstone(x, "s:" + id);
      });
    },
    saveBudget(n) {
      return commit((x) => (x.budget = n));
    },
    saveLinks(list, hidden) {
      return commit((x) => {
        x.links = list;
        x.hiddenShops = hidden;
      });
    },
    exportAll() {
      return JSON.parse(JSON.stringify(d));
    },
    // 백업 내용으로 통째로 바꾸기 (끝나면 화면을 새로 고침)
    async replaceAll(raw) {
      const next = normData(raw);
      try {
        await withLock(() => writeAll(next, photoKeys(next).filter(([, p]) => p), true));
      } catch (e) {
        throw { code: "quota_exceeded" };
      }
      d = next;
      announce();
    },
    // 다른 기기 백업을 지금 기록에 합치기. 바뀐 개수를 돌려줌
    async mergeAll(raw) {
      const inc = normData(raw);
      let stat;
      try {
        await withLock(async () => {
          if ((await readRev()) !== rev) d = await loadAll();
          const m = mergeData(d, inc);
          stat = m.stat;
          const before = new Map(photoKeys(d));
          const after = new Map(photoKeys(m.data));
          const changed = [...after].filter(([k, p]) => (before.get(k) || "") !== (p || ""));
          const gone = [...before.keys()].filter((k) => !after.has(k)).map((k) => [k, ""]);
          await writeAll(m.data, [...changed, ...gone]);
          d = m.data;
        });
      } catch (e) {
        await reload();
        throw { code: "quota_exceeded" };
      }
      announce();
      onChange(d);
      scheduleAutoBackup();
      return stat;
    },
    // 지금 쓰는 저장 공간 (글자 수 기준 어림값)
    async usage() {
      const photos = photoKeys(d).reduce((a, [, p]) => a + (p ? p.length : 0), 0);
      const total = JSON.stringify(slim(d)).length + photos;
      let nearFull = total > 4e6; // IndexedDB 를 못 쓰면 localStorage 한도(약 5MB)가 기준
      if (db) {
        try {
          const e = await navigator.storage.estimate();
          nearFull = e.quota > 0 && e.usage / e.quota > 0.8;
        } catch (e) {
          nearFull = false;
        }
      }
      return { text: fmtSize(total), nearFull };
    },
  };
}
/* ---------- 브라우저에 "지우지 말고 보관" 요청 ----------
   요청하지 않으면 디스크가 부족할 때 브라우저가 사진 저장소를 지울 수 있다. */
const PERSIST = { asked: false, ok: null };
async function askPersist() {
  if (PERSIST.asked || !navigator.storage || !navigator.storage.persist) return PERSIST.ok;
  PERSIST.asked = true;
  try {
    PERSIST.ok = (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch (e) {
    PERSIST.ok = false;
  }
  return PERSIST.ok;
}

/* ---------- 자동 백업 (고른 폴더에 저장할 때마다 파일로) ----------
   outfit-log-auto.json: 항상 최신 상태
   outfit-log-auto-YYYY-MM-DD.json: 날짜별 사본 (최근 AUTO_KEEP 개만 남김)
   폴더를 원드라이브·구글 드라이브 폴더로 고르면 클라우드에도 자동으로 올라감 */
const AUTO_FILE = "outfit-log-auto.json";
const AUTO_KEEP = 14;
const AUTO_DELAY_MS = 4000; // 저장이 멈추고 이만큼 지나면 백업
const AUTO_DATED = /^outfit-log-auto-\d{4}-\d{2}-\d{2}\.json$/;
const AUTO = {
  supported: typeof window.showDirectoryPicker === "function",
  dir: null,
  state: "off", // off | on | prompt(다시 허용 필요) | error
  last: getLS("wardrobe-autobk-at", ""),
  timer: null,
};
const backupData = () => ({ app: "Outfit Log", version: DATA_VERSION, exportedAt: new Date().toISOString(), ...store.exportAll() });
async function autoInit() {
  if (!AUTO.supported) return;
  AUTO.dir = await metaGet("backupDir");
  if (!AUTO.dir) return;
  try {
    AUTO.state = (await AUTO.dir.queryPermission({ mode: "readwrite" })) === "granted" ? "on" : "prompt";
  } catch (e) {
    AUTO.state = "error";
  }
  updateStatus();
}
async function writeFile(dir, name, text) {
  const fh = await dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(text);
  await w.close();
}
async function autoWrite() {
  clearTimeout(AUTO.timer);
  AUTO.timer = null;
  if (AUTO.state !== "on" || !store || !S.loaded) return false;
  try {
    const text = JSON.stringify(backupData());
    await writeFile(AUTO.dir, AUTO_FILE, text);
    await writeFile(AUTO.dir, `outfit-log-auto-${todayStr()}.json`, text);
    const dated = [];
    for await (const name of AUTO.dir.keys()) if (AUTO_DATED.test(name)) dated.push(name);
    for (const name of dated.sort().reverse().slice(AUTO_KEEP)) await AUTO.dir.removeEntry(name).catch(() => {});
    AUTO.last = new Date().toISOString();
    setLS("wardrobe-autobk-at", AUTO.last);
    setLS("wardrobe-lastbk", todayStr());
    updateStatus();
    return true;
  } catch (e) {
    AUTO.state = e && e.name === "NotAllowedError" ? "prompt" : "error";
    updateStatus();
    return false;
  }
}
function scheduleAutoBackup() {
  if (AUTO.state !== "on") return;
  clearTimeout(AUTO.timer);
  AUTO.timer = setTimeout(autoWrite, AUTO_DELAY_MS);
}
// 창을 닫거나 다른 앱으로 넘어갈 때 밀린 백업을 바로 씀
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && AUTO.timer) autoWrite();
});
// 폴더 고르기 (버튼을 누른 순간에만 열 수 있음)
async function autoPick() {
  const dir = await window.showDirectoryPicker({ id: "outfit-log-backup", mode: "readwrite" });
  await metaSet("backupDir", dir);
  AUTO.dir = dir;
  AUTO.state = "on";
  return autoWrite();
}
async function autoResume() {
  if (!AUTO.dir) return false;
  const p = await AUTO.dir.requestPermission({ mode: "readwrite" });
  AUTO.state = p === "granted" ? "on" : "prompt";
  return AUTO.state === "on" ? autoWrite() : false;
}
async function autoOff() {
  clearTimeout(AUTO.timer);
  await metaSet("backupDir", null).catch(() => {});
  AUTO.dir = null;
  AUTO.state = "off";
  updateStatus();
}

/* ---------- 저장 상태 표시 ---------- */
function setStatus(text, warn = false) {
  const el = $id("status");
  el.classList.toggle("warn", warn);
  if (el.textContent !== text) el.textContent = text; // 같은 말을 스크린리더가 반복해 읽지 않게
}
const hhmm = (iso) => {
  const t = new Date(iso);
  return isNaN(t) ? "" : `${ymd(t) === todayStr() ? "오늘" : shortDate(ymd(t))} ${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
};
async function updateStatus() {
  if (!store || !S.loaded) return;
  const use = await store.usage();
  if (use.nearFull) return setStatus(`저장 공간이 거의 찼습니다 (${use.text} 사용) · 백업 후 사진을 정리해 주세요`, true);
  if (AUTO.state === "on") return setStatus(`자동 백업 켜짐 · ${AUTO.last ? "마지막 " + hhmm(AUTO.last) : "대기 중"} · ${use.text}`);
  if (AUTO.state === "prompt") return setStatus("자동 백업이 멈춰 있습니다 · [백업·설정]에서 다시 켜 주세요", true);
  if (AUTO.state === "error") return setStatus("자동 백업 폴더에 쓰지 못했습니다 · [백업·설정]에서 폴더를 다시 골라 주세요", true);
  const lastBackup = getLS("wardrobe-lastbk", null);
  const old = !lastBackup || (Date.now() - parse(lastBackup)) / DAY_MS > BACKUP_REMIND_DAYS;
  if (old) return setStatus(lastBackup ? `마지막 백업 ${lastBackup} · 자동 백업을 켜 두세요` : "백업 기록 없음 · [백업·설정]에서 자동 백업을 켜 두세요", true);
  setStatus(`이 브라우저에 저장 중 · ${use.text} 사용 · 백업 ${lastBackup}`);
}
// 저장 요청을 기다리고, 실패하면 이유를 알림. 성공 여부를 돌려줌
async function guard(p) {
  try {
    await p;
    return true;
  } catch (e) {
    if (e && e.code === "quota_exceeded") toast("저장 공간이 가득 찼습니다. 사진을 빼거나 오래된 기록을 지워 주세요.");
    else toast("저장하지 못했습니다. 잠시 후 다시 시도하세요.");
    return false;
  }
}