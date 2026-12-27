// Shared helpers used by every page. Each page's own script imports what it needs:
//   import { loadData, probabilityBar } from "./common.js";

/* ---------- Loading placeholders ----------
   While the data loads, empty boxes on the page show a soft grey shimmer in their place
   (the CSS is under "Loading placeholders"). Once every data file has arrived, or after
   10 seconds whatever happens, the page is marked loaded and the shimmer stops, so a box
   that is meant to stay empty never shimmers forever. */
const root = document.documentElement;
for (const box of document.querySelectorAll(":is(main, .hero) :is(div, section, article, ul)[id]:empty")) box.classList.add("slot");
let pending = 0;
const markLoaded = () => root.classList.add("loaded");
setTimeout(markLoaded, 10000);

/**
 * Fetch one of the JSON files the Python pipeline writes to site/data/.
 * `background`: the page is shown without waiting for this one.
 */
export async function loadData(name, { background = false } = {}) {
  if (!background) pending++;
  try {
    const response = await fetch(`data/${name}.json`); // already on its way: each page's <head> preloads its data
    if (!response.ok) throw new Error(`Could not load data/${name}.json (${response.status})`);
    return await response.json();
  } finally {
    if (!background) pending--;
    // the page draws as soon as the data arrives; right after that, show it (unless it asked for another file)
    setTimeout(() => pending === 0 && markLoaded());
  }
}

/* ---------- Light / dark switch ----------
   A button in the header. The choice is remembered on this device; a small script in each
   page's <head> applies it before the page is drawn, so there is no flash of the wrong colours. */
const SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/></svg>';
const prefersDark = matchMedia("(prefers-color-scheme: dark)");
const currentTheme = () => root.dataset.theme ?? (prefersDark.matches ? "dark" : "light");

function themeButton() {
  const button = el("button", "theme-toggle");
  button.type = "button";
  const update = () => {
    const dark = currentTheme() === "dark";
    button.innerHTML = dark ? SUN : MOON;
    button.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
    button.title = button.getAttribute("aria-label");
  };
  button.addEventListener("click", () => {
    root.dataset.theme = currentTheme() === "dark" ? "light" : "dark";
    try { localStorage.setItem("theme", root.dataset.theme); } catch { /* private browsing: just this visit */ }
    update();
  });
  prefersDark.addEventListener("change", update);
  update();
  return button;
}
if (!document.querySelector(".theme-toggle")) document.querySelector(".site-header .container")?.append(themeButton());

/** "2026-09-20" -> "Sun 20 Sep" */
export function formatDate(isoDate) {
  const date = new Date(`${isoDate}T12:00:00`);
  return date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

/** 0.4567 -> "46%" */
export function percent(p) {
  return `${Math.round(p * 100)}%`;
}

/** Create an element with optional class and text, e.g. el("p", "muted", "Hello"). */
export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const OUTCOME_NAMES = { home: "Home win", draw: "Draw", away: "Away win" };

/** Pick a forecaster's probabilities out of a match record, e.g. probs(match, "p") or probs(match, "elo"). */
export function probs(match, prefix) {
  const p = { home: match[`${prefix}_home`], draw: match[`${prefix}_draw`], away: match[`${prefix}_away`] };
  return p.home === null || p.home === undefined ? null : p;
}

/**
 * A horizontal bar split into home / draw / away segments.
 * `p` is {home, draw, away}; `source` names who made the forecast (for screen
 * readers and tooltips); `happened` is "home" | "draw" | "away" for played
 * matches: that segment stays bright with a tick, the others fade.
 */
export function probabilityBar(p, match, source, happened, { big = false } = {}) {
  const bar = el("div", `prob-bar${big ? " big" : ""}${happened ? " decided" : ""}`);
  bar.setAttribute("role", "img");
  bar.setAttribute(
    "aria-label",
    `${source}: ${match.home_team} win ${percent(p.home)}, ` +
      `draw ${percent(p.draw)}, ${match.away_team} win ${percent(p.away)}`
  );

  for (const outcome of ["home", "draw", "away"]) {
    const seg = el("div", `prob-seg ${outcome}`);
    seg.style.flexGrow = p[outcome]; // segment width is proportional to the probability
    seg.style.flexBasis = "0";
    seg.dataset.label = outcome === happened ? `✓ ${percent(p[outcome])}` : percent(p[outcome]);
    if (outcome === happened) seg.classList.add("happened");

    const team = outcome === "home" ? match.home_team : outcome === "away" ? match.away_team : null;
    const name = team ? `${team} win` : OUTCOME_NAMES[outcome];
    seg.dataset.tip = `${source}. ${name}: ${percent(p[outcome])}${outcome === happened ? " (what happened)" : ""}`;
    bar.append(seg);
  }
  labelObserver.observe(bar);
  return bar;
}

/** Show each segment's percentage only if it fits; recheck whenever the bar is resized. */
const MIN_LABEL_WIDTH_PX = 34;
const labelObserver = new ResizeObserver((entries) => {
  for (const { target } of entries) {
    for (const seg of target.children) {
      seg.textContent = seg.offsetWidth >= MIN_LABEL_WIDTH_PX ? seg.dataset.label : "";
    }
  }
});

/** Legend explaining the bar colours. */
export function outcomeLegend() {
  const legend = el("div", "legend");
  for (const outcome of ["home", "draw", "away"]) {
    const item = el("span");
    const swatch = el("span", "swatch");
    swatch.style.background = `var(--${outcome})`;
    item.append(swatch, OUTCOME_NAMES[outcome]);
    legend.append(item);
  }
  return legend;
}

/** One small tooltip, shown when hovering any element that has a data-tip attribute. */
export function enableTooltips() {
  const tip = el("div", "tooltip");
  tip.hidden = true;
  document.body.append(tip);

  document.addEventListener("pointermove", (event) => {
    const target = event.target.closest?.("[data-tip]");
    if (!target) {
      tip.hidden = true;
      return;
    }
    tip.textContent = target.dataset.tip;
    tip.hidden = false;
    const x = Math.min(event.clientX + 12, window.innerWidth - tip.offsetWidth - 8);
    tip.style.left = `${x}px`;
    tip.style.top = `${event.clientY + 16}px`;
  });
  document.addEventListener("scroll", () => (tip.hidden = true), { passive: true });
}

/** Show an error message in place of content if data fails to load. */
export function showError(container, error) {
  container.replaceChildren(el("p", "empty", `Sorry, the data could not be loaded. ${error.message}`));
  console.error(error);
}

// The "More" menu in the header is a <details> element, so it opens and closes without
// JavaScript. This just closes it when you click or tap anywhere else on the page.
document.addEventListener("click", (event) => {
  for (const menu of document.querySelectorAll("details.nav-more[open]")) {
    if (!menu.contains(event.target)) menu.open = false;
  }
});
