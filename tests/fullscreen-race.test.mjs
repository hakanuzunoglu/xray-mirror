// Task #651 / #652 review F1: the order of taps and the browser's fullscreen events must never leave the browser
// fullscreen with the page out of full screen and no way out. Runs the page's own full-screen script block against a
// stand-in browser whose fullscreen requests resolve only when the test says so. No dependencies: node tests/fullscreen-race.test.mjs
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const page = fileURLToPath(new URL("../" + (process.argv[2] || "index.html"), import.meta.url));
const html = readFileSync(page, "utf8");
const a = html.indexOf("// ------------------------------ full screen (#651)");
const b = html.indexOf("// ------------------------------ head tracking");
if (a < 0 || b < a) { console.log("FAIL: the full-screen script block is not found"); process.exit(1); }
const block = html.slice(a, b);

function browser() {
  const listeners = {}, els = {}, pending = [];
  const el = id => (els[id] ||= { id, hidden: true, style: {}, onclick: null });
  const classes = new Set();
  const root = {
    classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) },
    requestFullscreen() { return new Promise((res, rej) => pending.push({ kind: "enter", res, rej })); },
  };
  const document = {
    documentElement: root, fullscreenElement: null,
    getElementById: el,
    addEventListener: (t, f) => (listeners[t] ||= []).push(f),
    exitFullscreen() { return new Promise((res, rej) => pending.push({ kind: "exit", res, rej })); },
  };
  const fire = t => (listeners[t] || []).forEach(f => f({}));
  const stagecol = { clientWidth: 390, clientHeight: 844 };
  const stage = { parentElement: stagecol, style: { setProperty() {} } };
  el("fsenter").hidden = false;   // the camera is running
  const ctx = {
    document, stage, window: { scrollY: 0, scrollTo() {}, addEventListener() {} },
    getComputedStyle: () => ({ getPropertyValue: () => "1.3333" }),
    ResizeObserver: class { observe() {} }, $: el,
  };
  vm.createContext(ctx);
  vm.runInContext(block, ctx);
  // the browser finishes its oldest pending request: the fullscreen state changes, then the event, then the promise
  const settle = async () => {
    const p = pending.shift();
    if (!p) return;                 // nothing asked of the browser: nothing changes
    document.fullscreenElement = p.kind === "enter" ? root : null;
    fire("fullscreenchange"); p.res(); await new Promise(r => setTimeout(r, 0));
  };
  const refuse = async () => { pending.shift().rej(new Error("refused")); await new Promise(r => setTimeout(r, 0)); };
  const state = () => ({
    browserFs: !!document.fullscreenElement, pageFull: classes.has("xr-full"),
    enter: !el("fsenter").hidden, exit: !el("fsexit").hidden, pending: pending.map(p => p.kind),
  });
  const tap = id => el(id).onclick();
  const esc = () => { document.fullscreenElement = null; fire("fullscreenchange"); };   // the browser's own exit
  return { tap, settle, refuse, esc, state, pending };
}

let fail = 0;
const ok = (name, s, want) => {
  const bad = Object.keys(want).filter(k => JSON.stringify(s[k]) !== JSON.stringify(want[k]));
  if (bad.length) { fail = 1; console.log(`FAIL: ${name}: ${bad.map(k => `${k}=${JSON.stringify(s[k])} (want ${JSON.stringify(want[k])})`).join(", ")}`); }
};
// no half-state: page in and browser out is allowed (iPhone), browser in with the page out never is;
// and whenever the browser is fullscreen, the exit button shows
const sane = (name, s) => {
  if (s.browserFs && !s.exit) { fail = 1; console.log(`FAIL: ${name}: the browser is fullscreen and no exit button shows`); }
  if (s.pageFull === s.enter || s.pageFull && !s.exit) { fail = 1; console.log(`FAIL: ${name}: wrong buttons for the page state`, s); }
};

{ // F1: Exit tapped while the native request is still pending, then the browser enters
  const t = browser();
  t.tap("fsenter"); t.tap("fsexit");
  sane("F1 before native", t.state());
  await t.settle();                 // native fullscreen arrives late
  sane("F1 native arrived", t.state());
  ok("F1 the page asks the browser to leave at once", t.state(), { pageFull: false, pending: ["exit"], exit: true });
  await t.settle();                 // the browser leaves
  ok("F1 end", t.state(), { browserFs: false, pageFull: false, enter: true, exit: false, pending: [] });
}
{ // plain in and out
  const t = browser();
  t.tap("fsenter"); await t.settle();
  ok("in", t.state(), { browserFs: true, pageFull: true, enter: false, exit: true });
  t.tap("fsexit"); await t.settle();
  ok("out", t.state(), { browserFs: false, pageFull: false, enter: true, exit: false, pending: [] });
}
{ // the browser's own exit or Esc leaves the page fully
  const t = browser();
  t.tap("fsenter"); await t.settle(); t.esc();
  ok("browser exit", t.state(), { browserFs: false, pageFull: false, enter: true, exit: false });
}
{ // the browser refuses (iPhone has no element fullscreen at all): the page view alone, fully in, and out again
  const t = browser();
  t.tap("fsenter"); await t.refuse();
  ok("refused", t.state(), { browserFs: false, pageFull: true, enter: false, exit: true });
  t.tap("fsexit");
  ok("refused, out", t.state(), { browserFs: false, pageFull: false, enter: true, exit: false, pending: [] });
}
{ // Full screen tapped again while our own exit is still pending: the user's last ask (in) stands, page fully in
  const t = browser();
  t.tap("fsenter"); await t.settle(); t.tap("fsexit"); t.tap("fsenter");
  sane("re-enter before exit done", t.state());
  await t.settle();
  ok("re-enter", t.state(), { browserFs: false, pageFull: true, enter: false, exit: true });
  t.tap("fsexit");
  ok("re-enter, out", t.state(), { pageFull: false, enter: true, exit: false });
}
{ // Exit, Full screen, Exit, all while the first native request is pending
  const t = browser();
  t.tap("fsenter"); t.tap("fsexit"); t.tap("fsenter"); t.tap("fsexit");
  while (t.pending.length) { await t.settle(); sane("taps while pending", t.state()); }
  ok("taps while pending", t.state(), { browserFs: false, pageFull: false, enter: true, exit: false });
}
if (!fail) console.log(`PASS: full screen follows the user's last ask in every order of taps and browser events (${page.split("/").pop()})`);
process.exit(fail);
