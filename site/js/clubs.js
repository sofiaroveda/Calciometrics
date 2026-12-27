// The rod at the foot of every page: all twenty clubs in table order, each one a way to its team page.
import { loadData, el } from "./common.js";
import { manOf } from "./men.js";

const box = document.getElementById("clubs");
try {
  const table = await loadData("table", { background: true });
  const line = el("div", "clubs-rod");
  for (const { team, position, points } of table) {
    const link = el("a", "club");
    link.href = `team.html?team=${encodeURIComponent(team)}`;
    link.title = `${team}: ${points} points`;
    link.setAttribute("aria-label", `${position}. ${team}`);
    link.append(manOf(team), el("span", "", team.slice(0, 3)));
    line.append(link);
  }
  box.append(el("p", "clubs-title", "Every club, in table order"), line);
} catch {
  box.remove(); // no table: the page is complete without it
}
