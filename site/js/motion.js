// Motion for every page, built on anime.js (https://animejs.com), loaded from a CDN.
// It only adds polish: if the library can't load, or the phone/computer is set to reduce
// motion, the page simply shows everything as it is.
//
// What it does:
//   - Cards, tiles and table rows further down the page glide up as you scroll to them.
//   - Numbers (42%, +21...) count up the first time they come into view.
//   - Prediction bars fill from left to right; small trend lines draw themselves.
//   - Tab buttons (Now / Predicted / What if?) get a pill that slides to the chosen tab.
//   - A soft light follows the pointer over cards (an idea from reactbits.dev's Spotlight Card).
//   - Pressing a matchday or tab sends out a small green-white-red burst (after reactbits' Click Spark).
//
// Safety: an earlier version used CSS fade-ins that some browsers didn't repaint, leaving cards
// faded on screen. So here, content that is on screen when the page opens is never hidden, and
// every animation has a timer that puts the element back to normal even if the animation stalls.

const ANIME = "https://cdn.jsdelivr.net/npm/animejs@4.5.0/dist/bundles/anime.esm.min.js";
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Blocks that glide in when scrolled to
const REVEAL = [
  ".match-grid > *", ".points > .point", ".upset-list > *", ".movers > *", ".stats > .stat",
  ".cards > .card", ".list-row", ".weekly-story", ".leaderboard > li",
  "tbody > tr", ".track-table tbody tr", ".compare-match", ".team-grid > *", ".fixtures > .fixture", ".story > *",
].join(",");
// Numbers that count up
const COUNT = ".stat-value, .spotlight-chance, .motw-pct, .meter-value, .pick-chance, .track-cell strong";
// Cards the pointer light follows
const GLOW = ".match, .point, .stat, .card, .spotlight, .list-row, .compare-match, .weekly-story, .team-grid > a";

/* ---------- The pointer light (no library needed) ---------- */

// Pages in the new, calmer design (<body class="v2">) skip the decorative effects:
// no pointer light and no burst; only motion that shows something (bars filling, rows arriving).
const calm = document.body.classList.contains("v2");

if (!calm && matchMedia("(hover: hover)").matches) {
  let frame = 0;
  document.addEventListener("pointermove", (event) => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const card = event.target.closest?.(GLOW);
      if (!card) return;
      const box = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${event.clientX - box.left}px`);
      card.style.setProperty("--my", `${event.clientY - box.top}px`);
    });
  }, { passive: true });
}

/* ---------- Sliding tab pill (no library needed for the layout; anime.js moves it) ---------- */

let anime = null; // the library, once loaded

function placeThumb(group, animate) {
  const thumb = group.querySelector(":scope > .seg-thumb");
  const chosen = group.querySelector('[aria-selected="true"]');
  if (!thumb || !chosen || !chosen.offsetWidth) return;
  const to = { translateX: chosen.offsetLeft, width: chosen.offsetWidth };
  if (animate && anime && !reduced) {
    anime.animate(thumb, { ...to, duration: 420, ease: "outBack(1.2)" });
  } else {
    thumb.style.transform = `translateX(${to.translateX}px)`;
    thumb.style.width = `${to.width}px`;
  }
}

function enhanceTabs(group) {
  if (group.querySelector(":scope > .seg-thumb")) return;
  const thumb = document.createElement("span");
  thumb.className = "seg-thumb";
  thumb.setAttribute("aria-hidden", "true");
  group.prepend(thumb);
  group.classList.add("has-thumb");
  placeThumb(group, false);
  new MutationObserver(() => placeThumb(group, true))
    .observe(group, { subtree: true, attributes: true, attributeFilter: ["aria-selected"] });
  new ResizeObserver(() => placeThumb(group, false)).observe(group);
}
document.querySelectorAll(".segmented").forEach(enhanceTabs);

/* ---------- Everything below needs anime.js ---------- */

if (!reduced) start();

async function start() {
  try {
    anime = await import(ANIME);
  } catch {
    return; // no motion, page unchanged
  }
  // A page opened in the background (prerendered on hover) waits until it is actually shown
  if (document.prerendering) await new Promise((r) => document.addEventListener("prerenderingchange", r, { once: true }));

  document.querySelectorAll(".segmented").forEach((g) => placeThumb(g, false));
  enterHero();

  const seen = new WeakSet();
  const io = new IntersectionObserver(onVisible, { rootMargin: "0px 0px -8% 0px" });
  const scan = (root) => {
    if (root.nodeType !== 1) return;
    const found = [];
    if (root.matches(`${REVEAL},${COUNT},.prob-bar,.sparkline`)) found.push(root);
    found.push(...root.querySelectorAll(`${REVEAL},${COUNT},.prob-bar,.sparkline`));
    for (const node of found) {
      if (seen.has(node)) continue;
      seen.add(node);
      // Only hide things that are below the screen right now; anything already visible stays put
      if (node.matches(REVEAL) && node.getBoundingClientRect().top > innerHeight) {
        node.style.opacity = "0";
        node.dataset.reveal = "";
      }
      io.observe(node);
    }
    if (root.matches(".segmented")) enhanceTabs(root);
    root.querySelectorAll(".segmented").forEach(enhanceTabs);
  };
  scan(document.body);
  new MutationObserver((records) => {
    for (const r of records) r.addedNodes.forEach(scan);
  }).observe(document.body, { childList: true, subtree: true });

  function onVisible(entries) {
    const glide = [];
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      io.unobserve(target);
      if (target.dataset.reveal !== undefined) glide.push(target);
      if (target.matches(COUNT)) countUp(target);
      if (target.matches(".prob-bar")) fillBar(target);
      if (target.matches(".sparkline")) drawLine(target);
    }
    if (glide.length) {
      safely(anime.animate(glide, {
        opacity: [0, 1], translateY: [22, 0],
        duration: 650, delay: anime.stagger(Math.min(60, 400 / glide.length)), ease: "outExpo",
      }), glide, 1400, (n) => { n.style.opacity = ""; n.style.transform = ""; delete n.dataset.reveal; });
    }
  }

  if (!calm) document.addEventListener("pointerdown", spark, { passive: true });
}

/** After `ms`, finish the animation if it hasn't finished, and tidy up the elements. */
function safely(animation, targets, ms, tidy) {
  const done = () => [].concat(targets).forEach(tidy);
  animation.then?.(done);
  setTimeout(() => {
    if (!animation.completed) animation.complete?.();
    done();
  }, ms);
}

/* ---------- Count-up numbers ---------- */

const NUMBER = /^(\D*?)([+\-−]?)(\d+(?:\.\d+)?)(.*)$/s;

function countUp(node) {
  const text = [...node.childNodes].find((c) => c.nodeType === 3 && c.nodeValue.trim());
  if (!text) return;
  const match = text.nodeValue.match(NUMBER);
  if (!match) return;
  const [, before, sign, digits, after] = match;
  const target = Number(digits);
  if (!target || /\d/.test(after)) return; // skip "1 in 40", "2-1" and the like
  const decimals = digits.includes(".") ? digits.split(".")[1].length : 0;
  const final = text.nodeValue;
  const state = { v: 0 };
  const animation = anime.animate(state, {
    v: target, duration: 1100, ease: "outExpo",
    onUpdate: () => { text.nodeValue = `${before}${sign}${state.v.toFixed(decimals)}${after}`; },
  });
  safely(animation, text, 1600, () => { text.nodeValue = final; });
}

/* ---------- Bars and lines ---------- */

function fillBar(bar) {
  safely(anime.animate(bar, {
    clipPath: ["inset(0% 100% 0% 0%)", "inset(0% 0% 0% 0%)"], duration: 900, ease: "outQuart",
  }), bar, 1400, (n) => { n.style.clipPath = ""; });
}

function drawLine(svg) {
  const line = svg.querySelector("polyline");
  if (!line) return;
  const drawable = anime.svg.createDrawable(line);
  safely(anime.animate(drawable, { draw: ["0 0", "0 1"], duration: 1000, ease: "inOutQuad" }), line, 1500, (n) => {
    n.style.strokeDasharray = ""; n.style.strokeDashoffset = "";
  });
}

/* ---------- The page title ---------- */

function enterHero() {
  const title = document.querySelector(".hero h1");
  if (!title) return;
  // Slide only (no fading), so the title can never be left invisible
  safely(anime.animate(title, { translateY: [18, 0], duration: 800, ease: "outExpo" }), title, 1200, (n) => { n.style.transform = ""; });
  const intro = document.querySelector(".hero h1 + p");
  if (intro) safely(anime.animate(intro, { translateY: [12, 0], duration: 800, delay: 80, ease: "outExpo" }), intro, 1200, (n) => { n.style.transform = ""; });
}

/* ---------- The tricolore burst ---------- */

const SPARK_TARGETS = ".md-chip, .segmented button, .strip-arrow, .share-action, .share-button";
const SPARK_COLOURS = ["#009246", "#ffffff", "#ce2b37", "#3ddc84"];

function spark(event) {
  if (!event.target.closest?.(SPARK_TARGETS)) return;
  const layer = document.createElement("div");
  layer.className = "spark-layer";
  layer.style.left = `${event.clientX}px`;
  layer.style.top = `${event.clientY}px`;
  const lines = [];
  for (let i = 0; i < 8; i++) {
    const line = document.createElement("span");
    line.style.background = SPARK_COLOURS[i % SPARK_COLOURS.length];
    line.style.rotate = `${i * 45}deg`;
    layer.append(line);
    lines.push(line);
  }
  document.body.append(layer);
  const animation = anime.animate(lines, {
    translateY: [-4, -22], scaleY: [1, 0], opacity: [1, 0], duration: 450, ease: "outQuad",
  });
  safely(animation, layer, 800, () => layer.remove());
}
