import { chromium } from "playwright-core";
import "dotenv/config";

/**
 * streamviewer — opens methstreams in a Chrome window that strips every game
 * page down to the site header, the link selector and the video player, with
 * the player stretched to fill the window. League pages are left alone so the
 * site can still be browsed normally. See README.md.
 *
 * Game pages come in two layouts: methstreams' own /stream/ pages, and the NBA
 * ones, which methstreams now hands off to its sister site nbafire.net
 * (/event/ pages, Tailwind, the player nested inside a grid column). Both
 * share `body > header`, `#linkSelector` and `#videoPlayer`, so the cleanup
 * keeps those plus the chain of containers that holds them, wherever it is.
 */

// NBA games live on nbafire.net, so start there directly rather than through
// methstreams' redirects (which have pointed at dead domains before). The
// methstreams home page is the fallback.
const NBA_LIST = "https://nbafire.net/nba-streams";
const START_URLS = process.argv[2] ? [process.argv[2]] : [NBA_LIST, "https://methstreams.gy/"];
const CHROME_PATH =
  process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";

// Serialized into the page as an init script, so it runs at the start of every
// navigation (and in every frame) — it must be self-contained. Only top-level
// game pages (/stream/ or /event/) are stripped.
function stripStreamPage() {
  if (window.top !== window || !/^\/(stream|event)\//.test(location.pathname)) return;

  // Everything is scoped to html:has(#videoPlayer), so a page without the
  // player (or a site redesign that renames it) is shown untouched instead of
  // blanked. `path` = any ancestor of the link selector or player.
  const G = "html:has(#videoPlayer)";
  const path = ":has(#linkSelector, #videoPlayer)";
  const css = `
    ${G}, ${G} body { height: 100% !important; margin: 0 !important; padding: 0 !important;
                      overflow: hidden !important; background: #111 !important; }
    ${G} body :not(body > header, body > header *, #linkSelector, #linkSelector *,
                   #videoPlayer, #videoPlayer *, ${path}) { display: none !important; }
    ${G} body, ${G} body ${path} {
      display: flex !important; flex-direction: column !important; flex: 1 1 auto !important;
      min-height: 0 !important; width: 100% !important; max-width: none !important;
      margin: 0 !important; padding: 0 !important; gap: 0 !important; box-sizing: border-box !important; }
    ${G} body > header { flex: 0 0 auto !important; }
    ${G} #linkSelector { flex: 0 0 auto !important; margin: 6px 0 !important; }
    ${G} #videoPlayer { flex: 1 1 auto !important; min-height: 0 !important; height: auto !important;
                        width: 100% !important; max-width: none !important; margin: 0 !important;
                        padding: 0 !important; border-radius: 0 !important; }
    ${G} #videoPlayer iframe { width: 100% !important; height: 100% !important; border-radius: 0 !important; display: block; }
  `;

  // Init scripts run before <html> exists, so wait for the parser to create it.
  const addStyle = () => {
    const style = document.createElement("style");
    style.textContent = css;
    document.documentElement.appendChild(style);
  };
  if (document.documentElement) addStyle();
  else new MutationObserver((_, obs) => {
    if (document.documentElement) { obs.disconnect(); addStyle(); }
  }).observe(document, { childList: true });

  // Removes every sibling of the kept elements and of their ancestors, so the
  // page holds only header → … → link selector / player. Returns the ancestors
  // (the containers to watch), or null if this page has no player.
  const strip = () => {
    const player = document.getElementById("videoPlayer");
    if (!player) return null;
    const keep = [document.querySelector("body > header"), document.getElementById("linkSelector"), player]
      .filter(Boolean);
    const ancestors = new Set([document.body]);
    for (const el of keep) {
      for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) ancestors.add(p);
    }
    for (const parent of ancestors) {
      for (const el of [...parent.children]) {
        if (!keep.includes(el) && !ancestors.has(el) && el.tagName !== "STYLE") el.remove();
      }
    }
    return ancestors;
  };
  document.addEventListener("DOMContentLoaded", () => {
    const ancestors = strip();
    if (!ancestors) return;
    // Late-injected overlays/ads get removed as soon as they appear — at the
    // top of <body> or anywhere along the path to the player. The player's
    // own contents aren't watched, so switching links still works.
    const obs = new MutationObserver(strip);
    for (const el of ancestors) obs.observe(el, { childList: true });
  });
}

// Also an init script, but for every frame on a game page — the <video>
// lives inside the third-party player's iframe (sometimes nested), which the
// top page can't reach. Restarts any video that pauses or stalls on its own;
// a pause right after a click or key press in that frame counts as the user's
// and is left alone until they press play again.
function keepPlaying() {
  if (window.top === window && !/^\/(stream|event)\//.test(location.pathname)) return;

  const log = (msg) => console.log(`[streamviewer] ${msg}`);
  const userPaused = new WeakSet();
  const lastTimes = new WeakMap();
  let lastInteraction = 0;
  const touched = () => { lastInteraction = Date.now(); };
  addEventListener("pointerdown", touched, true);
  addEventListener("keydown", touched, true);

  const resume = (v, why) => {
    v.play().then(() => log(`resumed (${why})`)).catch((err) => {
      // Autoplay with sound refused — muted playback is always allowed.
      if (err.name !== "NotAllowedError" || v.muted) return;
      v.muted = true;
      v.play().then(() => log(`resumed muted (${why}) — unmute in the player`)).catch(() => {});
    });
  };

  // Media events don't bubble, but they do reach a capturing listener.
  document.addEventListener("pause", (e) => {
    const v = e.target;
    if (!(v instanceof HTMLVideoElement)) return;
    if (Date.now() - lastInteraction < 1500) { userPaused.add(v); return; }
    setTimeout(() => { if (v.paused && !v.ended && !userPaused.has(v)) resume(v, "paused"); }, 500);
  }, true);
  document.addEventListener("play", (e) => userPaused.delete(e.target), true);

  setInterval(() => {
    for (const v of document.querySelectorAll("video")) {
      if (v.ended || userPaused.has(v)) continue;
      if (v.paused) {
        if (v.readyState > 0 || v.currentSrc) resume(v, "found paused");
        continue;
      }
      // Playing but frozen: if there's buffered video ahead, it's stuck on a
      // gap — jump past it to the newest buffered point.
      const [prev, count] = lastTimes.get(v) || [-1, 0];
      const stuck = v.currentTime === prev ? count + 1 : 0;
      lastTimes.set(v, [v.currentTime, stuck]);
      if (stuck >= 3 && v.buffered.length) {
        const end = v.buffered.end(v.buffered.length - 1);
        if (end - v.currentTime > 0.5) {
          v.currentTime = end - 0.3;
          lastTimes.delete(v);
          log("skipped a stall");
        }
      }
    }
  }, 2000);
}

const browser = await chromium.launch({
  headless: false,
  executablePath: CHROME_PATH,
  // Let the player start (and be restarted) without a click first.
  args: ["--autoplay-policy=no-user-gesture-required"],
});
const context = await browser.newContext({ viewport: null });
await context.addInitScript(stripStreamPage);
await context.addInitScript(keepPlaying);
const page = await context.newPage();

// Ad scripts love opening popunder tabs — close anything that isn't our page.
context.on("page", (p) => { if (p !== page) p.close().catch(() => {}); });
page.on("console", (msg) => { if (msg.text().startsWith("[streamviewer]")) console.log(msg.text()); });

// methstreams' header "NBA" link (/league/nbastreams) redirects to the dead
// methstreams.gs domain; send it to the NBA list instead. (The home page's NBA
// card, /league/nbastreams44, still redirects correctly.)
await context.route(/^https?:\/\/(www\.)?methstreams\.[a-z]+\/league\/nbastreams\/?$/, (route) =>
  route.fulfill({ status: 302, headers: { location: NBA_LIST } }));

// Try each start page in turn. If none loads (offline, or every domain has
// moved), leave the window on Chrome's error page so an address can be typed.
for (const url of START_URLS) {
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
    break;
  } catch (err) {
    console.log(`[streamviewer] couldn't open ${url}: ${String(err.message).split("\n")[0]}`);
  }
}
console.log("streamviewer open — browse freely; game pages get stripped. Close the window to exit.");
// Closing the window doesn't always take Chrome's process down with it, so
// treat the page closing as the exit signal too, not just the disconnect.
await new Promise((resolve) => {
  browser.on("disconnected", resolve);
  page.on("close", resolve);
});
await browser.close().catch(() => {});
