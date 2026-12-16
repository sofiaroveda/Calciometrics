// Small SVG charts for the market: a price line chart and a sparkline.
// Drawn by hand (no chart library) so they share the site's colours and tooltip.

const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

/** A 0-100% scale that fits the data with a little headroom (so small chances aren't squashed flat). */
function niceTop(maxValue) {
  for (const top of [0.1, 0.25, 0.5, 0.75, 1]) if (maxValue <= top * 0.95) return top;
  return 1;
}

/**
 * Line chart of a probability over the season.
 * points: [{ label: "MD 3", value: 0.23, tip: "text for the tooltip" }, ...]
 * colour: a CSS colour (e.g. "var(--accent)"); width: the width in pixels it will be shown at.
 */
export function priceChart(points, { colour = "var(--accent)", width = 640, height = 220 } = {}) {
  // Drawn at the width it will be shown at, so the labels stay readable on phones
  const pad = { top: 14, right: 16, bottom: 28, left: 40 };
  const top = niceTop(Math.max(...points.map((p) => p.value), 0.01));
  const x = (i) => pad.left + (points.length === 1 ? 0.5 : i / (points.length - 1)) * (width - pad.left - pad.right);
  const y = (v) => pad.top + (1 - v / top) * (height - pad.top - pad.bottom);

  const svg = svgEl("svg", { viewBox: `0 0 ${width} ${height}`, class: "price-chart", role: "img" });
  svg.setAttribute("aria-label", points.map((p) => `${p.label}: ${Math.round(p.value * 100)}%`).join(", "));

  // Gridlines and y labels (recessive), at round steps: 0/25/50/75/100% or 0/5/10...%
  const step = top <= 0.25 ? 0.05 : 0.25;
  for (let v = 0; v <= top + 1e-9; v += step) {
    svg.append(svgEl("line", { x1: pad.left, x2: width - pad.right, y1: y(v), y2: y(v), class: "grid" }));
    const label = svgEl("text", { x: pad.left - 8, y: y(v) + 4, "text-anchor": "end", class: "axis-label" });
    label.textContent = `${Math.round(v * 100)}%`;
    svg.append(label);
  }
  // X labels: first, last and a few in between
  const every = Math.max(1, Math.ceil(points.length / 7));
  points.forEach((p, i) => {
    if (i % every && i !== points.length - 1) return;
    const label = svgEl("text", { x: x(i), y: height - 8, "text-anchor": "middle", class: "axis-label" });
    label.textContent = p.label;
    svg.append(label);
  });

  // Shaded area under the line, then the line, then the points (with tooltips)
  const line = points.map((p, i) => `${x(i)},${y(p.value)}`).join(" ");
  svg.append(svgEl("polygon", {
    points: `${x(0)},${y(0)} ${line} ${x(points.length - 1)},${y(0)}`,
    fill: colour, "fill-opacity": "0.12",
  }));
  svg.append(svgEl("polyline", { points: line, fill: "none", stroke: colour, "stroke-width": 2.5, "stroke-linejoin": "round" }));
  points.forEach((p, i) => {
    const hit = svgEl("circle", { cx: x(i), cy: y(p.value), r: 12, fill: "transparent", class: "hit" });
    hit.dataset.tip = p.tip ?? `${p.label}: ${Math.round(p.value * 100)}%`;
    const dot = svgEl("circle", { cx: x(i), cy: y(p.value), r: i === points.length - 1 ? 5 : 3.5, fill: colour, class: "dot" });
    svg.append(dot, hit);
  });
  return svg;
}

/** A tiny trend line for tables. `values` are probabilities, oldest first. */
export function sparkline(values, { colour = "var(--accent)", width = 84, height = 26 } = {}) {
  const top = niceTop(Math.max(...values, 0.01));
  const x = (i) => 2 + (values.length === 1 ? 0.5 : i / (values.length - 1)) * (width - 4);
  const y = (v) => 3 + (1 - v / top) * (height - 6);
  const svg = svgEl("svg", { viewBox: `0 0 ${width} ${height}`, class: "sparkline", "aria-hidden": "true" });
  svg.append(svgEl("polyline", {
    points: values.map((v, i) => `${x(i)},${y(v)}`).join(" "),
    fill: "none", stroke: colour, "stroke-width": 2, "stroke-linejoin": "round",
  }));
  svg.append(svgEl("circle", { cx: x(values.length - 1), cy: y(values[values.length - 1]), r: 2.5, fill: colour }));
  return svg;
}

/**
 * Two running totals over the season: points actually won (solid) and the points our
 * pre-match predictions expected (dashed). The gap between them is over/underperformance.
 * rows: [{ label: "3", actual: 7, expected: 5.4, tip: "text for the tooltip" }, ...] (one per game, in order)
 */
export function pointsChart(rows, { width = 640, height = 220 } = {}) {
  const pad = { top: 14, right: 16, bottom: 28, left: 36 };
  const max = Math.max(...rows.map((r) => Math.max(r.actual, r.expected)), 3);
  const step = max <= 20 ? 5 : 10;
  const top = Math.ceil((max * 1.05) / step) * step;
  const n = rows.length + 1; // a starting point at zero, then one per game
  const x = (i) => pad.left + (i / Math.max(1, n - 1)) * (width - pad.left - pad.right);
  const y = (v) => pad.top + (1 - v / top) * (height - pad.top - pad.bottom);

  const svg = svgEl("svg", { viewBox: `0 0 ${width} ${height}`, class: "price-chart points-chart", role: "img" });
  const last = rows.at(-1);
  svg.setAttribute("aria-label", `After ${rows.length} games: ${last.actual} points won, ${last.expected.toFixed(1)} expected`);

  for (let v = 0; v <= top; v += step) {
    svg.append(svgEl("line", { x1: pad.left, x2: width - pad.right, y1: y(v), y2: y(v), class: "grid" }));
    const label = svgEl("text", { x: pad.left - 8, y: y(v) + 4, "text-anchor": "end", class: "axis-label" });
    label.textContent = v;
    svg.append(label);
  }
  const every = Math.max(1, Math.ceil(rows.length / 7));
  rows.forEach((r, i) => {
    if ((i + 1) % every && i !== rows.length - 1) return;
    const label = svgEl("text", { x: x(i + 1), y: height - 8, "text-anchor": "middle", class: "axis-label" });
    label.textContent = r.label;
    svg.append(label);
  });

  const line = (key) => [`${x(0)},${y(0)}`, ...rows.map((r, i) => `${x(i + 1)},${y(r[key])}`)].join(" ");
  // Shade the gap between the two lines: green when ahead of expectations, red when behind
  const ahead = last.actual >= last.expected;
  svg.append(svgEl("polygon", {
    points: `${line("actual")} ${[...rows].reverse().map((r, i) => `${x(rows.length - i)},${y(r.expected)}`).join(" ")} ${x(0)},${y(0)}`,
    class: ahead ? "gap ahead" : "gap behind",
  }));
  svg.append(svgEl("polyline", { points: line("expected"), class: "expected-line" }));
  svg.append(svgEl("polyline", { points: line("actual"), class: "actual-line" }));
  rows.forEach((r, i) => {
    const hit = svgEl("circle", { cx: x(i + 1), cy: y(r.actual), r: 10, fill: "transparent", class: "hit" });
    hit.dataset.tip = r.tip;
    svg.append(svgEl("circle", { cx: x(i + 1), cy: y(r.actual), r: i === rows.length - 1 ? 4.5 : 2.5, class: "actual-dot" }), hit);
  });
  return svg;
}

/**
 * Several lines on one chart, e.g. each forecaster's running score after each matchday.
 * labels: x-axis labels; series: [{ name, colour, dashed, values: [number|null, ...] }]
 * format: turns a value into axis/tooltip text; tip(i): the tooltip for column i.
 */
export function lineChart(labels, series, { width = 640, height = 220, format = String, tip = null } = {}) {
  const pad = { top: 14, right: 16, bottom: 28, left: 52 };
  const all = series.flatMap((s) => s.values).filter((v) => v != null);
  let [low, high] = [Math.min(...all), Math.max(...all)];
  const margin = (high - low || Math.abs(high) || 1) * 0.12;
  [low, high] = [low - margin, high + margin];
  const x = (i) => pad.left + (labels.length === 1 ? 0.5 : i / (labels.length - 1)) * (width - pad.left - pad.right);
  const y = (v) => pad.top + (1 - (v - low) / (high - low)) * (height - pad.top - pad.bottom);

  const svg = svgEl("svg", { viewBox: `0 0 ${width} ${height}`, class: "price-chart line-chart", role: "img" });
  svg.setAttribute("aria-label", series.map((s) => `${s.name}: ${format(s.values.filter((v) => v != null).at(-1))} now`).join(", "));

  for (let k = 0; k <= 4; k++) {
    const v = low + ((high - low) * k) / 4;
    svg.append(svgEl("line", { x1: pad.left, x2: width - pad.right, y1: y(v), y2: y(v), class: "grid" }));
    const label = svgEl("text", { x: pad.left - 8, y: y(v) + 4, "text-anchor": "end", class: "axis-label" });
    label.textContent = format(v);
    svg.append(label);
  }
  const every = Math.max(1, Math.ceil(labels.length / 8));
  labels.forEach((text, i) => {
    if (i % every && i !== labels.length - 1) return;
    const label = svgEl("text", { x: x(i), y: height - 8, "text-anchor": "middle", class: "axis-label" });
    label.textContent = text;
    svg.append(label);
  });

  for (const s of series) {
    const pts = s.values.map((v, i) => (v == null ? null : `${x(i)},${y(v)}`)).filter(Boolean).join(" ");
    svg.append(svgEl("polyline", {
      points: pts, fill: "none", stroke: s.colour, "stroke-width": s.dashed ? 2 : 2.5, "stroke-linejoin": "round",
      ...(s.dashed ? { "stroke-dasharray": "5 4" } : {}),
    }));
    const lastIndex = s.values.findLastIndex((v) => v != null);
    if (lastIndex >= 0) svg.append(svgEl("circle", { cx: x(lastIndex), cy: y(s.values[lastIndex]), r: 4, fill: s.colour }));
  }
  // One invisible column per matchday for the tooltip, so hovering anywhere above a label works
  if (tip) {
    const step = labels.length > 1 ? (width - pad.left - pad.right) / (labels.length - 1) : width;
    labels.forEach((_, i) => {
      const hit = svgEl("rect", { x: x(i) - step / 2, y: pad.top, width: step, height: height - pad.top - pad.bottom, fill: "transparent", class: "hit" });
      hit.dataset.tip = tip(i);
      svg.append(hit);
    });
  }
  return svg;
}
