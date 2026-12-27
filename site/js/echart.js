// Charts drawn with Apache ECharts (https://echarts.apache.org), loaded from a CDN the first
// time a page needs a chart. Each chart takes the site's colours from the stylesheet, so it
// matches light and dark mode, redraws when the box changes size, and animates when its data
// changes (e.g. switching Title / Top 4 / Relegation). If ECharts can't load, the caller's
// `fallback` draws the older hand-made SVG chart instead.

const ECHARTS = "https://cdn.jsdelivr.net/npm/echarts@6.1.0/dist/echarts.esm.min.mjs";
let library = null;
const load = () => (library ??= import(ECHARTS));

/** A colour from the stylesheet: css("--accent") or css("var(--accent)") -> "#0d6b44". */
export function css(name) {
  const key = name.replace(/^var\((.*)\)$/, "$1").trim();
  return getComputedStyle(document.documentElement).getPropertyValue(key).trim() || key;
}

/** "#0d6b44" at 30% -> "rgba(13,107,68,0.3)". */
export function fade(colour, alpha) {
  let hex = colour.replace("#", "");
  if (hex.length === 3) hex = [...hex].map((c) => c + c).join("");
  if (!/^[0-9a-f]{6}$/i.test(hex)) return colour;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgba(${r},${g},${b},${alpha})`;
}

/** Shared look: fonts, axis colours and the tooltip, in the site's style. */
function theme() {
  const font = getComputedStyle(document.body).fontFamily;
  return {
    font,
    text: css("--text"),
    muted: css("--text-muted"),
    border: css("--border"),
    surface: css("--surface"),
    accent: css("--accent"),
    good: css("--good"),
    bad: css("--bad"),
    tooltip: {
      backgroundColor: css("--text"),
      borderWidth: 0,
      padding: [6, 9],
      textStyle: { color: css("--bg"), fontFamily: font, fontSize: 13 },
      extraCssText: "border-radius:8px;box-shadow:none;max-width:260px;white-space:normal;",
    },
  };
}

const mounted = new WeakMap();

/**
 * Draw (or update) a chart in `container`.
 * build(theme, width) returns an ECharts option; height(width) gives the box height;
 * label is read out by screen readers; fallback() draws something else if ECharts won't load.
 * The box takes its full height at once, so nothing jumps; the library (the biggest file on the
 * site) is only fetched when the chart is about to scroll into view.
 */
export function chart(container, build, { height = () => 240, label = "", fallback } = {}) {
  let entry = mounted.get(container);
  if (entry?.failed) return fallback?.();
  if (!entry) {
    const box = document.createElement("div");
    box.className = "echart";
    box.setAttribute("role", "img");
    container.replaceChildren(box);
    entry = { box, instance: null };
    mounted.set(container, entry);
    const near = new IntersectionObserver((seen) => {
      if (!seen.some((e) => e.isIntersecting)) return;
      near.disconnect();
      start(entry);
    }, { rootMargin: "400px" });
    near.observe(box);
  }
  Object.assign(entry, { build, height, fallback });
  entry.box.setAttribute("aria-label", label);
  if (entry.instance) draw(entry, false);
  else entry.box.style.height = `${height(entry.box.clientWidth || container.clientWidth || 340)}px`;
}

async function start(entry) {
  let echarts;
  try {
    echarts = await load();
  } catch (error) {
    console.warn("ECharts could not load; using the simple chart", error);
    entry.failed = true;
    entry.fallback?.();
    return;
  }
  const { box } = entry;
  // Wait until the box is on screen with a width (charts in hidden tabs start at zero)
  new ResizeObserver(() => {
    const width = box.clientWidth;
    if (!width) return;
    const wanted = `${entry.height(width)}px`;
    if (box.style.height !== wanted) box.style.height = wanted;
    if (!entry.instance) {
      entry.instance = echarts.init(box, null, { renderer: "svg" });
      draw(entry, true);
    } else {
      entry.instance.resize();
    }
  }).observe(box);
  // Light/dark switch: redraw with the new colours
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => entry.instance && draw(entry, true));
  new MutationObserver(() => entry.instance && draw(entry, true))
    .observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
}

function draw(entry, fresh) {
  const width = entry.box.clientWidth;
  entry.box.style.height = `${entry.height(width)}px`;
  entry.instance.resize();
  entry.instance.setOption(entry.build(theme(), width), { notMerge: fresh, lazyUpdate: false });
}

/* ---------- Ready-made charts ---------- */

function axisStyle(t) {
  return {
    axisLine: { lineStyle: { color: t.border } },
    axisTick: { show: false },
    axisLabel: { color: t.muted, fontFamily: t.font, fontSize: 12, hideOverlap: true },
    splitLine: { lineStyle: { color: t.border } },
  };
}

/** A 0-100% scale with a little headroom, at round steps. */
function niceTop(max) {
  for (const top of [0.1, 0.25, 0.5, 0.75, 1]) if (max <= top * 0.95) return top;
  return 1;
}

/**
 * A chance over the season (title, top 4, relegation...), with a glowing pulse on the latest value.
 * points: [{ label, value, tip }]; colour: a CSS colour or variable.
 */
export function chanceChart(container, points, { colour = "var(--accent)", fallback } = {}) {
  const last = points.length - 1;
  return chart(container, (t, width) => {
    const c = colour.startsWith("var(") ? css(colour) : colour;
    const top = niceTop(Math.max(...points.map((p) => p.value), 0.01));
    return {
      animationDuration: 350,
      animationEasing: "cubicOut",
      grid: { left: 44, right: 18, top: 16, bottom: 28 },
      tooltip: {
        ...t.tooltip, trigger: "axis",
        axisPointer: { type: "line", lineStyle: { color: t.muted, type: "dashed" } },
        formatter: (items) => points[items[0].dataIndex].tip,
      },
      xAxis: { type: "category", boundaryGap: false, data: points.map((p) => p.label), ...axisStyle(t), splitLine: { show: false } },
      yAxis: {
        type: "value", min: 0, max: top, interval: top <= 0.25 ? 0.05 : 0.25,
        ...axisStyle(t), axisLine: { show: false },
        axisLabel: { ...axisStyle(t).axisLabel, formatter: (v) => `${Math.round(v * 100)}%` },
      },
      series: [
        {
          type: "line", data: points.map((p) => p.value),
          symbol: "circle", symbolSize: (_, p) => (p.dataIndex === last ? 0 : width < 500 ? 4 : 6),
          lineStyle: { width: 2.5, color: c }, itemStyle: { color: c },
          emphasis: { scale: 1.6 },
          areaStyle: { color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: fade(c, 0.32) }, { offset: 1, color: fade(c, 0) }] } },
        },
        {
          type: "scatter", data: [[last, points[last].value]], symbolSize: 10,
          itemStyle: { color: c },
          silent: true, tooltip: { show: false }, z: 5,
        },
      ],
    };
  }, {
    height: (w) => (w < 500 ? 210 : 250),
    label: points.map((p) => `${p.label}: ${Math.round(p.value * 100)}%`).join(", "),
    fallback,
  });
}

/**
 * Points won against points expected, game by game, with the gap between them shaded
 * green (ahead of expectations) or red (behind).
 * rows: [{ label, actual, expected, tip }]
 */
export function pointsChart(container, rows, { fallback } = {}) {
  const labels = ["0", ...rows.map((r) => r.label)];
  const actual = [0, ...rows.map((r) => r.actual)];
  const expected = [0, ...rows.map((r) => r.expected)];
  const lastRow = rows.at(-1);
  return chart(container, (t) => {
    const ahead = lastRow.actual >= lastRow.expected;
    const gapColour = ahead ? t.good : t.bad;
    return {
      animationDuration: 350,
      grid: { left: 38, right: 30, top: 16, bottom: 28 },
      tooltip: {
        ...t.tooltip, trigger: "axis",
        axisPointer: { type: "line", lineStyle: { color: t.muted, type: "dashed" } },
        formatter: (items) => (items[0].dataIndex ? rows[items[0].dataIndex - 1].tip : "Start of the season"),
      },
      xAxis: { type: "category", boundaryGap: false, data: labels, ...axisStyle(t), splitLine: { show: false } },
      yAxis: { type: "value", min: 0, ...axisStyle(t), axisLine: { show: false } },
      series: [
        // The shaded gap: an invisible line at "expected", then the difference stacked on top of it
        { type: "line", data: expected, stack: "gap", stackStrategy: "all", symbol: "none", lineStyle: { opacity: 0 }, silent: true, tooltip: { show: false } },
        {
          type: "line", data: actual.map((a, i) => +(a - expected[i]).toFixed(2)), stack: "gap", stackStrategy: "all",
          symbol: "none", lineStyle: { opacity: 0 }, areaStyle: { color: fade(gapColour, 0.18) }, silent: true, tooltip: { show: false },
        },
        { name: "Points we expected", type: "line", data: expected, symbol: "none", lineStyle: { width: 2, type: "dashed", color: t.muted } },
        {
          name: "Points won", type: "line", data: actual, symbol: "circle", symbolSize: 5, showSymbol: false,
          lineStyle: { width: 2.8, color: t.accent }, itemStyle: { color: t.accent },
          endLabel: { show: true, formatter: String(lastRow.actual), color: t.text, fontFamily: t.font, fontWeight: 700 },
        },
      ],
    };
  }, {
    height: (w) => (w < 500 ? 200 : 230),
    label: `After ${rows.length} games: ${lastRow.actual} points won, ${lastRow.expected.toFixed(1)} expected`,
    fallback,
  });
}

/**
 * Several lines on one chart (e.g. each forecaster's running score).
 * labels: x-axis labels; series: [{ name, colour, dashed, values }]; format: number -> text; tip(i): tooltip.
 */
export function linesChart(container, labels, series, { format = String, tip = null, fallback } = {}) {
  return chart(container, (t) => {
    const all = series.flatMap((s) => s.values).filter((v) => v != null);
    let [low, high] = [Math.min(...all), Math.max(...all)];
    const margin = (high - low || Math.abs(high) || 1) * 0.12;
    [low, high] = [low - margin, high + margin];
    return {
      animationDuration: 350,
      grid: { left: 56, right: 18, top: 16, bottom: 28 },
      tooltip: {
        ...t.tooltip, trigger: "axis", show: !!tip,
        axisPointer: { type: "line", lineStyle: { color: t.muted, type: "dashed" } },
        formatter: (items) => tip(items[0].dataIndex),
      },
      xAxis: { type: "category", boundaryGap: false, data: labels, ...axisStyle(t), splitLine: { show: false } },
      yAxis: {
        type: "value", min: low, max: high, interval: (high - low) / 4,
        ...axisStyle(t), axisLine: { show: false },
        axisLabel: { ...axisStyle(t).axisLabel, formatter: (v) => format(v) },
      },
      series: series.map((s) => {
        const c = s.colour.startsWith("var(") ? css(s.colour) : s.colour;
        return {
          name: s.name, type: "line", data: s.values, connectNulls: false,
          symbol: "circle", symbolSize: 5, showSymbol: false,
          lineStyle: { width: s.dashed ? 2 : 2.6, type: s.dashed ? "dashed" : "solid", color: c }, itemStyle: { color: c },
          emphasis: { focus: "series" },
        };
      }),
    };
  }, {
    height: (w) => (w < 500 ? 210 : 250),
    label: series.map((s) => `${s.name}: ${format(s.values.filter((v) => v != null).at(-1))} now`).join(", "),
    fallback,
  });
}

function ordinal(n) {
  const suffix = n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th";
  return `${n}${suffix}`;
}

/**
 * Where every team could finish: one row per team, one column per league position, each square
 * shaded by the share of simulated seasons in which the team finished there.
 * teams: [{ team, positions: [p1st, p2nd, ...] }] in table order; zone(position) -> "cl" | "europe" | "releg" | "".
 */
const ZONES = ["cl", "europe", "", "releg"];

export function finishMap(container, teams, { seasons = 10000, zone = () => "" } = {}) {
  const n = teams.length;
  const data = [];
  let max = 0;
  teams.forEach((t, row) => t.positions.forEach((p, col) => {
    max = Math.max(max, p);
    if (p >= 0.005) data.push([col, row, p]);
  }));
  return chart(container, (t, width) => {
    const narrow = width < 600;
    const zoneColour = { cl: css("--zone-cl"), europe: css("--zone-europe"), releg: css("--zone-releg") };
    return {
      animationDuration: 350,
      grid: { left: narrow ? 78 : 100, right: 6, top: 26, bottom: 8 },
      tooltip: {
        ...t.tooltip,
        formatter: ({ value: [col, row, p] }) =>
          `<strong>${teams[row].team}</strong>: finished ${ordinal(col + 1)} in ${p < 0.01 ? "under 1%" : `${Math.round(p * 100)}%`} of ${seasons.toLocaleString("en-GB")} simulated seasons`,
      },
      xAxis: {
        type: "category", position: "top", data: teams.map((_, i) => String(i + 1)),
        axisLine: { show: false }, axisTick: { show: false },
        axisLabel: {
          fontFamily: t.font, fontSize: narrow ? 10 : 12, fontWeight: 600, interval: 0,
          color: (_, i) => zoneColour[zone(i + 1)] ?? t.muted,
        },
      },
      yAxis: {
        type: "category", inverse: true, data: teams.map((x) => x.team),
        axisLine: { show: false }, axisTick: { show: false },
        axisLabel: { color: t.text, fontFamily: t.font, fontSize: narrow ? 11 : 13, fontWeight: 600, width: narrow ? 70 : 92, overflow: "truncate" },
      },
      // One shade per zone: Champions League blue, Europe orange, mid-table green, relegation red
      visualMap: ZONES.map((z, seriesIndex) => {
        const c = z === "" ? t.accent : zoneColour[z];
        return {
          show: false, seriesIndex, min: 0, max: Math.min(max, 0.6), dimension: 2,
          inRange: { color: [fade(c, 0.1), fade(c, 0.5), c] },
        };
      }),
      series: ZONES.map((z) => ({
        type: "heatmap", data: data.filter(([col]) => zone(col + 1) === z),
        itemStyle: { borderColor: t.surface, borderWidth: narrow ? 1.5 : 2.5, borderRadius: narrow ? 2 : 4 },
        emphasis: { itemStyle: { borderColor: t.text, borderWidth: 1.5 } },
        label: {
          show: !narrow, fontFamily: t.font, fontSize: 11, fontWeight: 600,
          // Numbers in the squares worth reading (10%+): white on dark squares, dark on light ones
          formatter: ({ value: [, , p] }) => (p < 0.1 ? "" : `{${p >= 0.3 ? "dark" : "light"}|${Math.round(p * 100)}}`),
          rich: { dark: { color: "#ffffff", fontWeight: 700 }, light: { color: t.text, fontWeight: 600 } },
        },
      })),
    };
  }, {
    height: (w) => (w < 600 ? 22 : 27) * n + 40,
    label: teams.map((t) => `${t.team}: most likely ${ordinal(t.positions.indexOf(Math.max(...t.positions)) + 1)}`).join(", "),
  });
}

/**
 * The race: the leading teams' chances over the season, one line each in a shirt colour,
 * with the team's name at the end of its line.
 * labels: x-axis labels; teams: [{ team, colour (or null), values }]; tips(i): tooltip for column i.
 */
export function raceChart(container, labels, teams, { tip, label = "" } = {}) {
  return chart(container, (t, width) => {
    const narrow = width < 500;
    const top = niceTop(Math.max(...teams.flatMap((x) => x.values), 0.01));
    // Two teams with near-identical shirts (Inter and Como are both blue): draw the second one dashed
    const used = [];
    const close = (a, b) => {
      const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
      const [x, y] = [rgb(a), rgb(b)];
      return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 90;
    };
    return {
      animationDuration: 350,
      animationEasing: "cubicOut",
      grid: { left: 44, right: narrow ? 92 : 118, top: 16, bottom: 28 }, // room for "● Inter 43%" at the line ends
      tooltip: {
        ...t.tooltip, trigger: "axis", order: "valueDesc",
        axisPointer: { type: "line", lineStyle: { color: t.muted, type: "dashed" } },
        formatter: (items) => tip(items[0].dataIndex),
      },
      xAxis: { type: "category", boundaryGap: false, data: labels, ...axisStyle(t), splitLine: { show: false } },
      yAxis: {
        type: "value", min: 0, max: top, interval: top <= 0.25 ? 0.05 : 0.25,
        ...axisStyle(t), axisLine: { show: false },
        axisLabel: { ...axisStyle(t).axisLabel, formatter: (v) => `${Math.round(v * 100)}%` },
      },
      series: teams.map((x) => {
        const c = x.colour ?? t.text;
        const dashed = x.colour && used.some((u) => close(u, x.colour));
        if (x.colour) used.push(x.colour);
        return {
          name: x.team, type: "line", data: x.values, symbol: "circle", symbolSize: 5, showSymbol: false,
          lineStyle: { width: 2.8, color: c, type: dashed ? [6, 4] : "solid" }, itemStyle: { color: c },
          emphasis: { focus: "series", lineStyle: { width: 4 } },
          endLabel: {
            // the name in the text colour (readable on light and dark), led by a dot in the team's colour
            show: true, color: t.text, fontFamily: t.font, fontWeight: 700, fontSize: narrow ? 11 : 13,
            formatter: ({ value }) => `{dot|●} ${x.team} ${Math.round(value * 100)}%`,
            rich: { dot: { color: c, fontSize: narrow ? 11 : 13 } },
          },
          labelLayout: { moveOverlap: "shiftY" },
        };
      }),
    };
  }, { height: (w) => (w < 500 ? 240 : 300), label });
}
