// Small touches of motion, using only what the browser has built in (no library to download).
//   - Prediction bars fill from left to right the first time they are seen.
//   - Tab buttons (Now / Predicted / What if?) have a line that slides to the chosen tab.
// The page itself never waits for this: text and numbers are always shown straight away, final and
// in place. The shimmer on the key numbers is plain CSS (see "The shimmer" in style.css).

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- The line under the chosen tab ---------- */

function placeThumb(group) {
  const thumb = group.querySelector(":scope > .seg-thumb");
  const chosen = group.querySelector('[aria-selected="true"]');
  if (!thumb || !chosen || !chosen.offsetWidth) return;
  thumb.style.transform = `translateX(${chosen.offsetLeft}px)`;
  thumb.style.width = `${chosen.offsetWidth}px`;
}

function enhanceTabs(group) {
  if (group.querySelector(":scope > .seg-thumb")) return;
  const thumb = document.createElement("span");
  thumb.className = "seg-thumb";
  thumb.setAttribute("aria-hidden", "true");
  group.prepend(thumb);
  group.classList.add("has-thumb");
  // Slides only when someone picks a tab; while the page loads it is simply in place
  if (!reduced) group.addEventListener("click", () => thumb.classList.add("slides"), { capture: true, once: true });
  new MutationObserver(() => placeThumb(group)).observe(group, { subtree: true, attributes: true, attributeFilter: ["aria-selected"] });
  new ResizeObserver(() => placeThumb(group)).observe(group);
}

/* ---------- Bars ---------- */

const io = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    if (!isIntersecting) continue;
    io.unobserve(target);
    target.animate({ clipPath: ["inset(0 100% 0 0)", "inset(0 0 0 0)"] }, { duration: 350, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" });
  }
});

/** Set up everything inside `root`, now and as the page's own script adds to it. */
function scan(root) {
  if (root.nodeType !== 1) return;
  if (root.matches(".segmented")) enhanceTabs(root);
  root.querySelectorAll(".segmented").forEach(enhanceTabs);
  if (reduced) return;
  if (root.matches(".prob-bar")) io.observe(root);
  root.querySelectorAll(".prob-bar").forEach((bar) => io.observe(bar));
}
scan(document.body);
new MutationObserver((records) => {
  for (const r of records) r.addedNodes.forEach(scan);
}).observe(document.body, { childList: true, subtree: true });

/* ---------- Last of all: the rod of clubs, and counting the visit ---------- */

// Both wait until the page itself is up, so they never hold up the matches
function extras() {
  import("./clubs.js").catch(() => {});
  countVisit();
}

/** Visit counts, without cookies (goatcounter.com). Only on the real site, not on a test copy. */
function countVisit() {
  if (location.hostname !== "sofiaroveda.github.io" || window.top !== window) return;
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://gc.zgo.at/count.js";
  script.dataset.goatcounter = "https://calciometrics.goatcounter.com/count";
  document.head.append(script);
}

const later = () => (window.requestIdleCallback ? requestIdleCallback(extras, { timeout: 2000 }) : setTimeout(extras, 500));
if (document.documentElement.classList.contains("loaded") || !document.querySelector("main[data-live]")) later();
else {
  const shown = new MutationObserver(() => {
    if (!document.documentElement.classList.contains("loaded")) return;
    shown.disconnect();
    later();
  });
  shown.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
}
