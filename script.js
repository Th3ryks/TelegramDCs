const THEME_KEY = "theme";
const DC_ENDPOINTS = [
  { id: "DC1", url: "wss://pluto.web.telegram.org/apiws" },
  { id: "DC2", url: "wss://venus.web.telegram.org/apiws" },
  { id: "DC3", url: "wss://aurora.web.telegram.org/apiws" },
  { id: "DC4", url: "wss://vesta.web.telegram.org/apiws" },
  { id: "DC5", url: "wss://flora.web.telegram.org/apiws" }
];
const REFRESH_MS = 5000;
const TIMEOUT_MS = 2500;
const SUBPROTOCOLS = ["binary", "mtproto", "json"];
let countdownLeft = REFRESH_MS / 1000;
let countdownTimer = 0;
let searchData = [];
let debounceId = 0;
let isRefreshing = false;
let expandedCardId = null;
let measureMode = "https";
const OBF_OVERRIDE_HEX = "08ec95acf9444edfc8517f80faea85d82d6d00b242d74171ed9ebd1cf4a021254b86f877aa9c73eda7cd17c336eb27a3268c889c56fae722164a3fa54b51fed3";
const DC_IPS = {
  DC1: "149.154.175.53",
  DC2: "149.154.167.51",
  DC3: "149.154.175.100",
  DC4: "149.154.167.91",
  DC5: "91.108.56.130"
};
const DC_LABELS = {
  DC1: "MIA, Miami FL, USA",
  DC2: "AMS, Amsterdam, NL",
  DC3: "MIA, Miami FL, USA",
  DC4: "AMS, Amsterdam, NL",
  DC5: "SIN, Singapore, SG"
};
const DC_CITY = {
  DC1: "Miami",
  DC2: "Amsterdam",
  DC3: "Miami",
  DC4: "Amsterdam",
  DC5: "Singapore"
};
const DC_REGION = {
  DC1: "MIA",
  DC2: "AMS",
  DC3: "MIA",
  DC4: "AMS",
  DC5: "SIN"
};
function isoToFlag(iso) {
  if (!iso || iso.length !== 2) return "";
  const base = 0x1f1e6;
  const s = iso.toUpperCase();
  return String.fromCodePoint(base + (s.codePointAt(0) - 65), base + (s.codePointAt(1) - 65));
}
function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  const isLight = saved === "light";
  document.documentElement.classList.toggle("light", isLight);
  const btn = document.getElementById("theme-toggle");
  if (btn) btn.setAttribute("aria-pressed", String(isLight));
}
function toggleTheme() {
  const isLight = !document.documentElement.classList.contains("light");
  document.documentElement.classList.toggle("light", isLight);
  localStorage.setItem(THEME_KEY, isLight ? "light" : "dark");
  const btn = document.getElementById("theme-toggle");
  if (btn) btn.setAttribute("aria-pressed", String(isLight));
}
function createCard(dc) {
  const wrap = document.createElement("div");
  wrap.className = "card connecting";
  wrap.id = `card-${dc.id}`;
  const header = document.createElement("div");
  header.className = "card-header";
  const title = document.createElement("div");
  title.className = "card-title";
  const full = DC_LABELS[dc.id] ? ` — ${DC_LABELS[dc.id]}` : "";
  const compact = DC_CITY[dc.id] ? ` — ${DC_CITY[dc.id]}` : "";
  title.innerHTML = `<span class="title-full">${dc.id}${full}</span><span class="title-compact">${dc.id}${compact}</span>`;
  const status = document.createElement("div");
  status.className = "status";
  const dot = document.createElement("div");
  dot.className = "dot";
  const text = document.createElement("div");
  text.textContent = "connecting";
  const region = document.createElement("div");
  region.className = "region-badge";
  region.textContent = DC_REGION[dc.id] || "";
  status.appendChild(dot);
  status.appendChild(text);
  status.appendChild(region);
  header.appendChild(title);
  header.appendChild(status);
  const value = document.createElement("div");
  value.className = "latency";
  value.innerHTML = `<span class="number">—</span><span class="unit"> ms</span>`;
  const spinner = document.createElement("div");
  spinner.className = "spinner";
  const details = document.createElement("div");
  details.className = "dc-details";
  const ip = DC_IPS[dc.id] || "";
  details.innerHTML = `
    <div class="details-row">
      <div class="details-label">IP</div>
      <div class="details-value" data-ip="${ip}" role="button" tabindex="0">${ip}</div>
    </div>
  `;
  wrap.appendChild(header);
  wrap.appendChild(value);
  wrap.appendChild(spinner);
  wrap.appendChild(details);
  return wrap;
}
function renderCards() {
  const container = document.getElementById("dc-cards");
  container.innerHTML = "";
  DC_ENDPOINTS.forEach(dc => container.appendChild(createCard(dc)));
}
function setStatus(dcId, state, latency) {
  const el = document.getElementById(`card-${dcId}`);
  if (!el) return;
  el.classList.remove("connecting", "online", "offline");
  el.classList.add(state);
  const statusText = el.querySelector(".status div:nth-child(2)");
  if (statusText) statusText.textContent = state;
  const num = el.querySelector(".latency .number");
  if (num) num.textContent = typeof latency === "number" ? Math.round(latency).toString() : "—";
  const spinner = el.querySelector(".spinner");
  if (spinner) spinner.style.display = state === "connecting" ? "inline-block" : "none";
}
function measureLatency(url) {
  return new Promise((resolve, reject) => {
    const start = performance.now();
    let settled = false;
    let ws;
    try {
      ws = new WebSocket(url, SUBPROTOCOLS);
    } catch (e) {
      console.log("WebSocket construct error:", url, e);
      reject(e);
      return;
    }
    const to = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { ws.close(); } catch {}
      console.log("WebSocket timeout:", url);
      reject(new Error("timeout"));
    }, TIMEOUT_MS);
    ws.addEventListener("open", () => {
      if (settled) return;
      settled = true;
      const lat = performance.now() - start;
      console.log("WebSocket open:", url, Math.round(lat), "ms");
      clearTimeout(to);
      try {
        const frame = new Uint8Array([1, 2, 3, 4]);
        ws.send(frame);
      } catch {}
      setTimeout(() => {
        try { ws.close(); } catch {}
        resolve(lat);
      }, 300);
    });
    ws.addEventListener("error", e => {
      if (settled) return;
      settled = true;
      console.log("WebSocket error:", url, e);
      clearTimeout(to);
      try { ws.close(); } catch {}
      reject(e);
    });
    ws.addEventListener("close", () => {});
  });
}
function toHttpUrl(wsUrl) {
  try {
    const u = new URL(wsUrl);
    return `https://${u.host}/`;
  } catch {
    return wsUrl.replace(/^wss:/, "https:").replace(/\/apiws.*/, "/");
  }
}
async function measureLatencyHTTP(wsUrl) {
  const url = toHttpUrl(wsUrl);
  const start = performance.now();
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    await fetch(url, {
      method: "GET",
      cache: "no-store",
      mode: "no-cors",
      keepalive: false,
      signal: ctrl.signal
    });
    const lat = performance.now() - start;
    clearTimeout(id);
    return lat;
  } catch (e) {
    clearTimeout(id);
    throw e;
  }
}
async function prewarmHost(wsUrl) {
  const url = toHttpUrl(wsUrl);
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), Math.min(800, TIMEOUT_MS));
  try {
    await fetch(url, {
      method: "GET",
      cache: "no-store",
      mode: "no-cors",
      keepalive: false,
      signal: ctrl.signal
    });
  } catch {}
  clearTimeout(to);
}
async function importAesKey(raw) {
  return crypto.subtle.importKey("raw", raw, { name: "AES-CTR" }, false, ["encrypt", "decrypt"]);
}
function hexToBytes(hex) {
  const clean = hex.replace(/[^0-9a-fA-F]/g, "");
  if (clean.length % 2 !== 0) return new Uint8Array(0);
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.substr(i * 2, 2), 16);
  }
  return out;
}
function wrapIntermediate(payload) {
  const padLen = (16 - (payload.length % 16)) % 16;
  const packet = new Uint8Array(4 + payload.length + padLen);
  const view = new DataView(packet.buffer);
  view.setUint32(0, payload.length, true);
  packet.set(payload, 4);
  if (padLen) {
    const padding = new Uint8Array(padLen);
    crypto.getRandomValues(padding);
    packet.set(padding, 4 + payload.length);
  }
  return packet;
}
async function encryptCtr(key, iv, data) {
  const res = await crypto.subtle.encrypt({ name: "AES-CTR", counter: iv, length: 128 }, key, data);
  return new Uint8Array(res);
}
function makeObfInit() {
  const override = OBF_OVERRIDE_HEX ? hexToBytes(OBF_OVERRIDE_HEX) : new Uint8Array(0);
  let init = override.length === 64 ? override : new Uint8Array(64);
  if (init.length !== 64) {
    crypto.getRandomValues(init);
    const view = new DataView(init.buffer);
    view.setUint32(0, 0xdddddddd, true);
  }
  const key = init.slice(8, 40);
  const iv = init.slice(40, 56);
  return { init, key, iv };
}
async function measureLatencyMTProto(url) {
  return new Promise(async (resolve, reject) => {
    const ws = new WebSocket(url, ["binary"]);
    ws.binaryType = "arraybuffer";
    const start = performance.now();
    const to = setTimeout(() => {
      try { ws.close(); } catch {}
      reject(new Error("timeout"));
    }, TIMEOUT_MS);
    ws.addEventListener("error", e => {
      clearTimeout(to);
      try { ws.close(); } catch {}
      reject(e);
    });
    ws.addEventListener("open", async () => {
      try {
        const obf = makeObfInit();
        const encKey = await importAesKey(obf.key);
        const encInitTail = await encryptCtr(encKey, obf.iv, obf.init.slice(56));
        obf.init.set(encInitTail, 56);
        ws.send(obf.init);
        const payload = new Uint8Array([
          0x8c, 0x7b, 0x42, 0xf3,
          0x00, 0x00, 0x00, 0x00,
          0x00, 0x00, 0x00, 0x00,
          0x4b, 0x00, 0x00, 0x00
        ]);
        const packet = wrapIntermediate(payload);
        const encPacket = await encryptCtr(encKey, obf.iv, packet);
        ws.send(encPacket);
        const lat = performance.now() - start;
        clearTimeout(to);
        setTimeout(() => {
          try { ws.close(); } catch {}
        }, 200);
        resolve(lat);
      } catch (e) {
        clearTimeout(to);
        try { ws.close(); } catch {}
        reject(e);
      }
    });
    ws.addEventListener("message", () => {});
  });
}
function measureLatencyOpenWSS(url) {
  return new Promise((resolve, reject) => {
    const start = performance.now();
    let ws;
    try {
      ws = new WebSocket(url, SUBPROTOCOLS);
    } catch (e) {
      reject(e);
      return;
    }
    const to = setTimeout(() => {
      try { ws.close(); } catch {}
      reject(new Error("timeout"));
    }, TIMEOUT_MS);
    ws.addEventListener("open", () => {
      const lat = performance.now() - start;
      clearTimeout(to);
      try { ws.close(); } catch {}
      resolve(lat);
    });
    ws.addEventListener("error", e => {
      clearTimeout(to);
      try { ws.close(); } catch {}
      reject(e);
    });
  });
}
async function measureLatencyDC(dc) {
  try { await prewarmHost(dc.url); } catch {}
  const tasks = Array.from({ length: 4 }, () => measureLatencyHTTP(dc.url).catch(() => null));
  const results = await Promise.all(tasks);
  const samples = results.filter(v => typeof v === "number");
  if (samples.length) {
    samples.sort((a, b) => a - b);
    if (samples.length >= 4) {
      const trimmed = samples.slice(1, samples.length - 1);
      const avg = trimmed.reduce((s, v) => s + v, 0) / trimmed.length;
      return avg;
    }
    if (samples.length === 3) return samples[1];
    if (samples.length === 2) return (samples[0] + samples[1]) / 2;
    return samples[0];
  }
  const wsLat = await measureLatencyOpenWSS(dc.url);
  return wsLat;
}
async function refreshAll() {
  if (isRefreshing) return;
  isRefreshing = true;
  DC_ENDPOINTS.forEach(dc => setStatus(dc.id, "connecting"));
  const results = await Promise.all(
    DC_ENDPOINTS.map(async dc => {
      try {
        const latency = await measureLatencyDC(dc);
        setStatus(dc.id, "online", latency);
        return { id: dc.id, latency };
      } catch {
        setStatus(dc.id, "offline");
        return { id: dc.id, latency: null };
      }
    })
  );
  DC_ENDPOINTS.forEach(dc => {
    const el = document.getElementById(`card-${dc.id}`);
    if (el) el.classList.remove("best", "worst");
  });
  const online = results.filter(r => typeof r.latency === "number");
  if (online.length) {
    online.sort((a, b) => a.latency - b.latency);
    const bestId = online[0].id;
    const worstId = online[online.length - 1].id;
    const bestEl = document.getElementById(`card-${bestId}`);
    const worstEl = document.getElementById(`card-${worstId}`);
    if (bestEl) bestEl.classList.add("best");
    if (online.length > 1 && worstEl) worstEl.classList.add("worst");
  }
  isRefreshing = false;
}
async function loadSearchData() {
  try {
    const res = await fetch("./dc.json", { cache: "no-cache" });
    if (!res.ok) throw new Error("dc.json fetch failed");
    const json = await res.json();
    const items = [];
    Object.keys(json).forEach(dc => {
      const entries = json[dc];
      Object.keys(entries).forEach(code => {
        const { number, flag, name } = entries[code];
        items.push({
          code,
          number: String(number),
          flag,
          name,
          dc: dc.toUpperCase()
        });
      });
    });
    searchData = items;
  } catch (e) {
    const results = document.getElementById("search-results");
    results.innerHTML = `<div class="result"><div class="flag">⚠️</div><div class="country">Failed to load dc.json</div><div class="code"></div><div class="dc-badge">Retry</div></div>`;
    console.log("dc.json load error:", e);
  }
}
function loadCfgData() {
  try {
    if (typeof DC_ASSOC === "undefined" || typeof DC_DESC === "undefined") return false;
    const assoc = DC_ASSOC;
    const desc = DC_DESC;
    const dcByCode = {};
    assoc.forEach((codes, idx) => {
      const dc = `DC${idx + 1}`;
      codes.forEach(code => {
        dcByCode[String(code)] = dc;
      });
    });
    const items = desc.map(entry => {
      const codeNum = String(entry[0]);
      const name = entry[1] || "";
      const iso = entry[2] || "";
      const dc = dcByCode[codeNum] || "";
      return {
        code: iso ? iso.toLowerCase() : "",
        number: codeNum,
        flag: isoToFlag(iso),
        name,
        dc: dc || ""
      };
    });
    if (items.length) {
      searchData = items;
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
function normalizeQuery(q) {
  const v = q.trim();
  if (!v) return { kind: "empty", value: "" };
  if (/^\+?\d+$/.test(v)) {
    const num = v.replace(/^\+/, "");
    return { kind: "number", value: num };
  }
  return { kind: "code", value: v.toLowerCase() };
}
function filterData(query) {
  const { kind, value } = normalizeQuery(query);
  if (kind === "empty") return [];
  if (kind === "code") {
    return searchData.filter(x => x.code.toLowerCase().startsWith(value));
  }
  const isLong = value.length > 4;
  if (isLong) {
    const pref = searchData.filter(x => value.startsWith(x.number));
    if (pref.length) return pref;
  }
  return searchData.filter(x => x.number.startsWith(value));
}
function renderResults(items) {
  const results = document.getElementById("search-results");
  if (items.length === 0) {
    results.innerHTML = "";
    return;
  }
  const html = items
    .slice(0, 200)
    .map(
      x =>
        `<div class="result" role="listitem">
          <div class="flag">${x.flag}</div>
          <div class="country">${x.name}</div>
          <div class="code">+${x.number}</div>
          <div class="dc-badge">${x.dc}</div>
        </div>`
    )
    .join("");
  results.innerHTML = html;
}
function handleInput(e) {
  if (e.target && e.target.id === "search-input") {
    const q = e.target.value || "";
    if (debounceId) clearTimeout(debounceId);
    debounceId = setTimeout(() => {
      const items = filterData(q);
      renderResults(items);
    }, 80);
  }
}
function bindEvents() {
  const btn = document.getElementById("theme-toggle");
  btn.addEventListener("click", toggleTheme);
  document.addEventListener("input", handleInput);
  const cards = document.getElementById("dc-cards");
  cards.addEventListener("click", e => {
    const target = e.target;
    if (target.classList.contains("details-value")) {
      const ip = target.getAttribute("data-ip");
      if (ip) {
        navigator.clipboard.writeText(ip).then(() => {
          const prev = target.textContent;
          target.textContent = "Copied";
          setTimeout(() => (target.textContent = prev || ip), 1200);
        });
      }
      return;
    }
    const card = e.target.closest(".card");
    if (card) {
      const id = card.id || "";
      if (expandedCardId && expandedCardId !== id) {
        const prev = document.getElementById(expandedCardId);
        if (prev) prev.classList.remove("expanded");
      }
      if (expandedCardId === id) {
        card.classList.remove("expanded");
        expandedCardId = null;
      } else {
        card.classList.add("expanded");
        expandedCardId = id;
      }
    }
  });
  document.addEventListener("keydown", e => {
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === "INPUT") return;
    if (e.key === "r" || e.key === "R") {
      e.preventDefault();
      refreshAll();
    } else if (e.key === "t" || e.key === "T") {
      e.preventDefault();
      toggleTheme();
    }
  });
}
function updateCountdown() {
  const el = document.getElementById("next-refresh");
  if (!el) return;
  el.textContent = `Next refresh in ${countdownLeft}s`;
  countdownLeft = Math.max(0, countdownLeft - 1);
}
function resetCountdown() {
  countdownLeft = REFRESH_MS / 1000;
  if (countdownTimer) clearInterval(countdownTimer);
  updateCountdown();
  countdownTimer = setInterval(updateCountdown, 1000);
}
async function start() {
  initTheme();
  renderCards();
  bindEvents();
  const ok = loadCfgData();
  if (!ok) await loadSearchData();
  resetCountdown();
  await refreshAll();
  setInterval(() => {
    resetCountdown();
    refreshAll();
  }, REFRESH_MS);
}
document.addEventListener("DOMContentLoaded", start);
