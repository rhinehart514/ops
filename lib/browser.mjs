// One cold browser for every skill. It is a browser of its own: a fresh throwaway
// profile per run, headless, never the owner's signed-in windows or cookies.
//
// Engine, in order:
//   1. System Chrome or Chromium driven over the DevTools protocol. No install, no
//      download. Needs Node 22+ (built-in WebSocket). OPS_CHROME sets the binary.
//   2. Playwright through npx (@playwright/mcp, pinned below), only when there is no
//      system Chrome, Node has no WebSocket, or OPS_BROWSER=playwright. It says so on
//      stderr, because npx downloads the package and a browser on first use.
//
// Both engines take the same calls: goto, eval (a function's source, "() => ..."),
// click (a CSS selector, clicked in the page), press (a key such as "Tab"),
// screenshot (the viewport, or the whole page with { fullPage: true }), stop. The init script runs
// in every page before the product's own code (see initScript).
//
// cro's stranger run is the one place an agent drives the browser itself; it gets the
// same pinned Playwright MCP as its only tool (playwrightMcpServer), with the same init script.
import { writeFileSync, existsSync, mkdtempSync, rmSync, renameSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, basename } from "node:path";
import { spawn } from "node:child_process";

export const PLAYWRIGHT_MCP = "@playwright/mcp@0.0.85";
const CHROME_PATHS = [
  process.env.OPS_CHROME,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
].filter(Boolean);
export const DEVICES = {
  desktop: { width: 1440, height: 900, mobile: false, scale: 1, ua: null, mcp: ["--viewport-size", "1440x900"] },
  phone: { width: 393, height: 852, mobile: true, scale: 3, mcp: ["--device", "iPhone 15"],
    ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" },
};
export const chromePath = () => CHROME_PATHS.find((p) => existsSync(p)) ?? null;

// Runs in every page before the product's code:
// - Global Privacy Control on, so the product's analytics leaves our checks out.
// - Page errors, rejected promises, console errors and failed requests kept on window.__opsErrors.
// - `outbound`: a regex on same-origin paths that count an outbound click (a product's
//   "/out/<id>" redirect, say). A click there stops at a placeholder page instead, logs
//   "[ops-goal]", and the goal counts as reached without adding a production click.
// - `blockSubmits`: every form submit is cancelled (mon reads pay pages and never submits).
// - "[ops-nav] <status> ttfb=<ms> load=<ms> <path>" on every load, for runs that read the console.
// Hosted checkout and payment-link hosts. Opening one can create a real checkout session in the
// product owner's payment account, so no script ever loads, clicks or fetches them.
export const OFFSITE_CHECKOUT = /(^|\.)(checkout\.stripe\.com|buy\.stripe\.com|billing\.stripe\.com|checkout\.lemonsqueezy\.com|[a-z0-9-]+\.lemonsqueezy\.com|paddle\.com|gumroad\.com|polar\.sh)$/i;
// On-site routes that usually start a payment on the server (and then redirect off-site).
export const PAY_PATH = /(^|\/)(api\/|checkout|billing|portal|subscribe|payment|pay\b|purchase|upgrade\/(start|confirm))/i;
export const isCheckout = (url) => { try { const u = new URL(url); return OFFSITE_CHECKOUT.test(u.hostname) || PAY_PATH.test(u.pathname.slice(1)); } catch { return false; } };

export function initScript({ outbound = null, blockSubmits = false } = {}) {
  return `(() => {
  try { Object.defineProperty(navigator, "globalPrivacyControl", { get: () => true }); } catch {}
  if (location.protocol === "about:" && location.hash.startsWith("#ops-reached")) {
    const where = decodeURIComponent(location.hash.slice("#ops-reached=".length));
    document.addEventListener("DOMContentLoaded", () => {
      document.title = "Outside link reached";
      document.body.innerHTML = "<h1>You've reached the outside link</h1><p>The site sent you to: " + where.replace(/</g, "&lt;") + "</p><p>The test stops here.</p>";
    });
    return;
  }
  const errs = (window.__opsErrors = []);
  const push = (kind, t) => errs.length < 50 && errs.push({ kind, text: String(t).slice(0, 300) });
  addEventListener("error", (e) => {
    const t = e.target;
    if (t && t !== window && (t.src || t.href)) { push("resource", "failed " + String(t.src || t.href).slice(0, 200)); console.error("[ops-net] resource failed " + String(t.src || t.href).slice(0, 200)); }
    else push("error", e.message);
  }, true);
  addEventListener("unhandledrejection", (e) => push("rejection", e.reason && (e.reason.message || e.reason)));
  const ce = console.error.bind(console);
  console.error = (...a) => { if (!String(a[0]).startsWith("[ops-")) push("console", a.map((x) => (x && x.message) || x).join(" ")); ce(...a); };
  const of = window.fetch;
  window.fetch = async function (...args) {
    const url = String(args[0] instanceof Request ? args[0].url : args[0]);
    try {
      const r = await of.apply(this, args);
      if (r.status >= 400) console.error("[ops-net] " + r.status + " " + url.slice(0, 200));
      if (r.status >= 500) push("network", r.status + " " + url.slice(0, 200));
      return r;
    } catch (err) { push("network", "failed " + url.slice(0, 200)); console.error("[ops-net] failed " + url.slice(0, 200)); throw err; }
  };
  ${outbound ? `const OUT = new RegExp(${JSON.stringify(outbound)});
  document.addEventListener("click", (e) => {
    const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
    if (!a) return;
    let url; try { url = new URL(a.getAttribute("href"), location.href); } catch { return; }
    if (url.origin === location.origin && OUT.test(url.pathname)) {
      e.preventDefault(); e.stopImmediatePropagation();
      const dest = a.dataset.outboundUrl || url.searchParams.get("to") || url.searchParams.get("url") || url.pathname;
      console.warn("[ops-goal] outbound " + url.pathname + url.search + " -> " + dest);
      location.href = "about:blank#ops-reached=" + encodeURIComponent(dest);
    }
  }, true);` : ""}
  // Always: a click on a hosted checkout or payment-link host stops at the placeholder page.
  const PAYHOST = ${OFFSITE_CHECKOUT};
  document.addEventListener("click", (e) => {
    const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
    if (!a) return;
    let url; try { url = new URL(a.getAttribute("href"), location.href); } catch { return; }
    if (PAYHOST.test(url.hostname)) {
      e.preventDefault(); e.stopImmediatePropagation();
      console.warn("[ops-goal] checkout " + url.hostname);
      location.href = "about:blank#ops-reached=" + encodeURIComponent("a hosted checkout at " + url.hostname + " (not opened)");
    }
  }, true);
  ${blockSubmits ? `document.addEventListener("submit", (e) => { e.preventDefault(); e.stopImmediatePropagation(); window.__opsBlocked = (window.__opsBlocked || 0) + 1; }, true);` : ""}
  addEventListener("load", () => setTimeout(() => {
    const n = performance.getEntriesByType("navigation")[0];
    if (n) console.warn("[ops-nav] " + (n.responseStatus || "?") + " ttfb=" + Math.round(n.responseStart) + "ms load=" + Math.round(n.loadEventEnd || performance.now()) + "ms " + location.pathname);
  }, 0));
})();`;
}
export function writeInitScript(dir, opts) {
  const p = join(dir, "ops-init.js");
  writeFileSync(p, initScript(opts));
  return p;
}

// The pinned Playwright MCP server, for a run where an agent drives the browser (cro).
export function playwrightMcpServer({ device = "desktop", initFile, outDir, consoleLevel = "warning" }) {
  return { type: "stdio", command: "npx", args: ["-y", PLAYWRIGHT_MCP, "--isolated", "--headless", "--console-level", consoleLevel,
    "--image-responses", "omit", ...(initFile ? ["--init-script", initFile] : []), "--output-dir", outDir, ...DEVICES[device].mcp] };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const KEYCODES = { Tab: 9, Enter: 13, Escape: 27, ArrowDown: 40, ArrowUp: 38, ArrowLeft: 37, ArrowRight: 39, " ": 32 };
const wrap = (fn) => `(${fn})()`;

// ---------- engine 1: system Chrome over DevTools ----------
class ChromeBrowser {
  constructor(device, init, storageState) { this.engine = "chrome"; this.device = device; this.init = init; this.storageState = storageState; this.n = 0; this.waiters = new Map(); this.events = []; }
  async start() {
    const d = DEVICES[this.device];
    this.profile = mkdtempSync(join(tmpdir(), "ops-chrome-"));
    this.p = spawn(chromePath(), ["--headless=new", `--user-data-dir=${this.profile}`, "--remote-debugging-port=0", "--no-first-run", "--no-default-browser-check",
      "--disable-extensions", "--disable-sync", "--mute-audio", `--window-size=${d.width},${d.height}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
    const wsUrl = await new Promise((resolve, reject) => {
      let buf = ""; const t = setTimeout(() => reject(new Error("Chrome did not start within 20 s")), 20000);
      this.p.on("error", (e) => { clearTimeout(t); reject(e); });
      this.p.stderr.on("data", (c) => { buf += c; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(t); resolve(m[1]); } });
    });
    const port = new URL(wsUrl).port;
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    this.ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
    await new Promise((r, j) => { this.ws.onopen = r; this.ws.onerror = j; });
    this.ws.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && this.waiters.has(msg.id)) { this.waiters.get(msg.id)(msg); this.waiters.delete(msg.id); }
      else if (msg.method) this.events.push(msg);
    };
    await this.send("Page.enable"); await this.send("Runtime.enable"); await this.send("Network.enable");
    await this.send("Emulation.setDeviceMetricsOverride", { width: d.width, height: d.height, deviceScaleFactor: d.scale, mobile: d.mobile });
    if (d.ua) await this.send("Emulation.setUserAgentOverride", { userAgent: d.ua });
    if (d.mobile) await this.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    if (this.storageState) {
      const s = this.storageState;
      if (s.cookies?.length) await this.send("Network.setCookies", { cookies: s.cookies.map((c) => ({ name: c.name, value: c.value, domain: c.domain, path: c.path ?? "/", secure: !!c.secure, httpOnly: !!c.httpOnly, ...(c.sameSite ? { sameSite: c.sameSite } : {}), ...(c.expires > 0 ? { expires: c.expires } : {}) })) });
      const ls = (s.origins ?? []).map((o) => ({ origin: o.origin, items: o.localStorage ?? [] }));
      if (ls.length) await this.send("Page.addScriptToEvaluateOnNewDocument", { source: `(() => { const o = ${JSON.stringify(ls)}.find((x) => x.origin === location.origin); if (o) for (const i of o.items) try { localStorage.setItem(i.name, i.value); } catch {} })();` });
    }
    await this.send("Page.addScriptToEvaluateOnNewDocument", { source: this.init });
    return this;
  }
  send(method, params = {}, ms = 60000) {
    return new Promise((resolve) => {
      const id = ++this.n;
      const t = setTimeout(() => { this.waiters.delete(id); resolve({ error: { message: `timeout ${method}` } }); }, ms);
      this.waiters.set(id, (m) => { clearTimeout(t); resolve(m); });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async waitLoad(ms = 30000) { const t0 = Date.now(); while (Date.now() - t0 < ms && !this.events.some((e) => e.method === "Page.loadEventFired")) await sleep(200); }
  async goto(url, { settleMs = 2500 } = {}) {
    this.events = [];
    const r = await this.send("Page.navigate", { url });
    if (r.error || r.result?.errorText) return { ok: false, error: r.error?.message ?? r.result.errorText };
    await this.waitLoad(); await sleep(settleMs);
    const doc = this.events.find((e) => e.method === "Network.responseReceived" && e.params.type === "Document");
    return { ok: true, status: doc?.params.response.status ?? null };
  }
  async eval(fn) {
    const r = await this.send("Runtime.evaluate", { expression: wrap(fn), returnByValue: true, awaitPromise: true });
    return r.result?.result?.value ?? null;
  }
  async click(selector, { settleMs = 3000 } = {}) {
    this.events = [];
    const ok = await this.eval(`() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; }`);
    if (!ok) return { ok: false, error: `nothing matches ${selector}` };
    const t0 = Date.now();
    while (Date.now() - t0 < 1500 && !this.events.some((e) => e.method === "Page.frameStartedLoading" || e.method === "Page.frameNavigated")) await sleep(100);
    if (this.events.some((e) => e.method === "Page.frameStartedLoading")) await this.waitLoad(15000);
    await sleep(settleMs);
    return { ok: true };
  }
  // A key press the page sees as the person's own (Tab moves focus, Escape closes).
  async press(key) {
    const k = { key, code: key, windowsVirtualKeyCode: KEYCODES[key] ?? 0 };
    await this.send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...k });
    await this.send("Input.dispatchKeyEvent", { type: "keyUp", ...k });
    return { ok: true };
  }
  async screenshot(file, { fullPage = false, maxHeight = 8000 } = {}) {
    if (fullPage) {
      const m = await this.send("Page.getLayoutMetrics");
      const c = m.result?.cssContentSize ?? m.result?.contentSize;
      if (c) {
        const r = await this.send("Page.captureScreenshot", { format: "jpeg", quality: 60, captureBeyondViewport: true,
          clip: { x: 0, y: 0, width: Math.ceil(c.width), height: Math.min(Math.ceil(c.height), maxHeight), scale: 1 } });
        if (!r.result?.data) return false;
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, Buffer.from(r.result.data, "base64"));
        return true;
      }
    }
    const r = await this.send("Page.captureScreenshot", { format: "jpeg", quality: 60, captureBeyondViewport: false });
    if (!r.result?.data) return false;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, Buffer.from(r.result.data, "base64"));
    return true;
  }
  stop() { try { this.ws?.close(); } catch {} try { this.p?.kill("SIGKILL"); } catch {} try { rmSync(this.profile, { recursive: true, force: true }); } catch {} }
}

// ---------- engine 2: Playwright MCP through npx ----------
class McpBrowser {
  constructor(device, init, storageState) { this.engine = "playwright-mcp"; this.device = device; this.init = init; this.storageState = storageState; this.n = 0; this.waiters = new Map(); this.buf = ""; }
  async start() {
    // Screenshots resolve against the working directory, so the server runs inside its own temp folder.
    this.dir = mkdtempSync(join(tmpdir(), "ops-mcp-"));
    const initFile = join(this.dir, "ops-init.js"); writeFileSync(initFile, this.init);
    let ss = [];
    if (this.storageState) { const f = join(this.dir, "state.json"); writeFileSync(f, JSON.stringify(this.storageState)); ss = ["--storage-state", f]; }
    this.p = spawn("npx", ["-y", PLAYWRIGHT_MCP, "--isolated", "--headless", "--image-responses", "omit", "--init-script", initFile, "--output-dir", this.dir, ...DEVICES[this.device].mcp, ...ss],
      { cwd: this.dir, stdio: ["pipe", "pipe", "pipe"] });
    this.p.on("error", () => {});
    this.p.stdout.on("data", (d) => {
      this.buf += d; let i;
      while ((i = this.buf.indexOf("\n")) >= 0) { const l = this.buf.slice(0, i); this.buf = this.buf.slice(i + 1); try { const m = JSON.parse(l); this.waiters.get(m.id)?.(m); this.waiters.delete(m.id); } catch {} }
    });
    this.p.stderr.on("data", () => {});
    const init = await this.rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "ops-browser", version: "1" } }, 180_000);
    if (init.error) throw new Error(`Playwright MCP did not start: ${init.error.message}`);
    this.p.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
    return this;
  }
  rpc(method, params, ms = 90_000) {
    return new Promise((resolve) => {
      const n = ++this.n;
      const t = setTimeout(() => { this.waiters.delete(n); resolve({ error: { message: `timeout after ${ms / 1000}s` } }); }, ms);
      this.waiters.set(n, (m) => { clearTimeout(t); resolve(m); });
      this.p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: n, method, params }) + "\n");
    });
  }
  async call(name, a) {
    const m = await this.rpc("tools/call", { name, arguments: a });
    const t = (m.result?.content ?? []).map((c) => c.text ?? "").join("");
    return { ok: !m.error && !m.result?.isError, text: m.error ? m.error.message : t };
  }
  async goto(url, { settleMs = 2500 } = {}) {
    const nav = await this.call("browser_navigate", { url });
    if (!nav.ok) return { ok: false, error: nav.text.slice(0, 200) };
    await this.call("browser_wait_for", { time: Math.max(1, Math.round(settleMs / 1000)) });
    return { ok: true, status: await this.eval(`() => { const n = performance.getEntriesByType("navigation")[0]; return n && n.responseStatus || null; }`) };
  }
  async eval(fn) {
    const r = await this.call("browser_evaluate", { function: fn });
    const m = r.text.match(/### Result\s*\n([\s\S]*?)(\n###|$)/);
    try { return JSON.parse(m ? m[1].trim() : r.text); } catch { return null; }
  }
  async click(selector, { settleMs = 3000 } = {}) {
    const ok = await this.eval(`() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; }`);
    if (!ok) return { ok: false, error: `nothing matches ${selector}` };
    await this.call("browser_wait_for", { time: Math.max(1, Math.round(settleMs / 1000)) });
    return { ok: true };
  }
  async press(key) { const r = await this.call("browser_press_key", { key }); return { ok: r.ok }; }
  async screenshot(file, { fullPage = false } = {}) {
    const name = `${basename(file)}`;
    await this.call("browser_take_screenshot", { type: "jpeg", filename: name, ...(fullPage ? { fullPage: true } : {}) });
    const made = join(this.dir, name);
    if (!existsSync(made)) return false;
    mkdirSync(dirname(file), { recursive: true });
    renameSync(made, file);
    return true;
  }
  stop() { try { this.p?.kill("SIGKILL"); } catch {} try { rmSync(this.dir, { recursive: true, force: true }); } catch {} }
}

let warned = false;
// openBrowser({ device: "desktop" | "phone", outbound, blockSubmits, storageState }) -> started browser.
export async function openBrowser({ device = "desktop", outbound = null, blockSubmits = false, storageState = null } = {}) {
  if (!DEVICES[device]) throw new Error(`unknown device ${device}`);
  const init = initScript({ outbound, blockSubmits });
  const forced = process.env.OPS_BROWSER === "playwright";
  const why = forced ? "OPS_BROWSER=playwright" : !chromePath() ? "no system Chrome or Chromium found (set OPS_CHROME to its path)" : typeof WebSocket === "undefined" ? `Node ${process.versions.node} has no built-in WebSocket (Node 22+ drives Chrome directly)` : null;
  if (!why) return new ChromeBrowser(device, init, storageState).start();
  if (!warned) { process.stderr.write(`browser: ${why}; falling back to Playwright through npx (${PLAYWRIGHT_MCP}), which downloads the package and a browser on first use\n`); warned = true; }
  return new McpBrowser(device, init, storageState).start();
}

// What a person sees, read in the page: status, title, the main text and its length,
// the first screen's links and buttons, and the errors the init script caught.
export const PAGE_STATE = `() => {
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
  const main = document.querySelector("main") || document.body;
  const text = ((main && main.innerText) || "").replace(/\\s+/g, " ").trim();
  const all = ((document.body && document.body.innerText) || "").replace(/\\s+/g, " ").trim();
  const nav = performance.getEntriesByType("navigation")[0];
  return { url: location.href, title: document.title, status: nav && nav.responseStatus || null, ttfb_ms: nav ? Math.round(nav.responseStart) : null,
    h1: (document.querySelector("h1") || {}).innerText || null, text_chars: text.length, excerpt: text.slice(0, 280), body_text: all.slice(0, 20000),
    first_screen_ctas: [...document.querySelectorAll("a[href],button")].filter((el) => vis(el) && el.getBoundingClientRect().top < innerHeight).map((el) => (el.innerText || el.getAttribute("aria-label") || "").trim().replace(/\\s+/g, " ").slice(0, 60)).filter(Boolean).slice(0, 15),
    errors: (window.__opsErrors || []).slice(0, 20) };
}`;
