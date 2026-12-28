"use strict";

const byId = id => document.getElementById(id);
const snapshot = document.documentElement.dataset.snapshot;
if (snapshot) byId("dateLabel").textContent = "收盘快照";
const ranges = document.querySelectorAll("[data-years]");
const plot = byId("plot");
const chart = byId("chart");
const cursor = byId("cursor");
const tooltip = byId("tooltip");
const zones = {
  growth: ["低分位区", "关注分批定投创业板"],
  neutral: ["中性区", "维持原定投计划"],
  dividend: ["高分位区", "关注分批买入中证红利"],
  pending: ["样本不足", "未满 250 个共同交易日，暂无信号"],
};
const price = new Intl.NumberFormat("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ratioText = value => value === null ? "—" : value.toFixed(4);
const rankText = value => value === null ? "—" : `${(value * 100).toFixed(2)}%`;

let points = [];
let years = 0;
let view = [];
let scale;
let selected = -1;

function validPoint(p) {
  const positive = n => Number.isFinite(n) && n > 0;
  if (!p || !/^\d{4}-\d{2}-\d{2}$/.test(p.date) ||
      ![p.ratio, p.growth, p.dividend].every(positive)) return false;
  if (p.zone === "pending") return p.rank === null && p.low === null && p.high === null;
  return Object.hasOwn(zones, p.zone) && Number.isFinite(p.rank) && p.rank >= 0 && p.rank <= 1 &&
    positive(p.low) && positive(p.high) && p.low <= p.high;
}

function drawSparkline(svg) {
  const key = svg.dataset.series;
  const recent = points.slice(-60);
  const values = recent.map(p => p[key]);
  const min = Math.min(...values);
  const spread = Math.max(...values) - min;
  const label = `${key === "growth" ? "创业板指" : "中证红利"}近 ${recent.length} 个交易日走势`;
  svg.setAttribute("aria-label", label);
  svg.closest(".metric").querySelector(".period").textContent = `近${recent.length}日`;
  const line = values.map((value, i) => {
    const x = i * 200 / Math.max(1, values.length - 1);
    const y = spread ? 29 - (value - min) / spread * 26 : 16;
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  }).join("L");
  svg.innerHTML = `<title>${label}</title>
    <defs><linearGradient id="${key}Fill" x2="0" y2="1">
      <stop stop-color="currentColor" stop-opacity=".2"/>
      <stop offset="1" stop-color="currentColor" stop-opacity="0"/>
    </linearGradient></defs>
    <path fill="url(#${key}Fill)" d="M${line}V32H0Z"/>
    <path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"
      vector-effect="non-scaling-stroke" d="M${line}"/>`;
}

function showSummary(p) {
  byId("date").textContent = p.date;
  byId("growth").textContent = price.format(p.growth);
  byId("dividend").textContent = price.format(p.dividend);
  byId("ratio").textContent = ratioText(p.ratio);
  byId("rank").textContent = rankText(p.rank);
  byId("latestLow").textContent = ratioText(p.low);
  byId("latestHigh").textContent = ratioText(p.high);
  byId("gauge").hidden = p.rank === null;
  byId("gauge").style.cssText = p.rank === null ? "" : `--rank: ${p.rank * 100}%`;
  byId("reference").dataset.zone = p.zone;
  const [zone, signal] = zones[p.zone];
  byId("zone").textContent = zone;
  byId("signal").textContent = signal;
  document.querySelectorAll(".spark").forEach(drawSparkline);
}

function notify(kind, message) {
  byId("notice").hidden = !message;
  byId("notice").dataset.kind = kind;
  byId("message").textContent = message;
  byId("retry").hidden = !message || kind === "loading";
}

async function load(refresh = false) {
  byId("refresh").disabled = true;
  byId("refreshLabel").textContent = refresh ? "刷新中" : "加载中";
  notify("loading", points.length ? "正在更新行情，当前仍显示上次数据…" : "正在加载历史行情…");
  try {
    const source = snapshot || (refresh ? "/api/history?refresh=1" : "/api/history");
    const response = await fetch(source, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `行情服务异常（${response.status}）`);
    if (!Array.isArray(data.points) || !data.points.length || !data.points.every(validPoint)) {
      throw new Error("没有可用的历史行情或行情格式异常。");
    }
    if (points.length && data.points.at(-1).date < points.at(-1).date) {
      throw new Error("服务返回的收盘日期早于当前页面。");
    }
    points = data.points;
    showSummary(points.at(-1));
    byId("dashboard").hidden = false;
    showRange();
    notify("warning", data.warning || "");
  } catch (error) {
    let reason = error.message;
    if (error instanceof TypeError) reason = snapshot ? "快照下载失败，请检查网络。" : "无法连接行情服务，请检查网络和本地服务。";
    if (error instanceof SyntaxError) reason = "行情服务未返回有效数据。";
    if (points.length) {
      notify("warning", `更新失败，仍显示 ${points.at(-1).date} 的数据。${reason}`);
    } else {
      notify("error", `行情加载失败：${reason}`);
    }
  } finally {
    byId("refresh").disabled = false;
    byId("refreshLabel").textContent = snapshot ? "重载快照" : "刷新";
  }
}

function showRange() {
  const end = points.at(-1).date;
  // 日期已按 YYYY-MM-DD 排序；裁剪时保留服务端基于全部历史算出的分位。
  const cutoff = `${Number(end.slice(0, 4)) - years}${end.slice(4)}`;
  view = years ? points.filter(p => p.date >= cutoff) : points;
  for (const button of ranges) {
    button.setAttribute("aria-pressed", Number(button.dataset.years) === years);
  }
  byId("interval").textContent = `${view[0].date} 至 ${end} · ${view.length.toLocaleString("zh-CN")} 个共同交易日`;
  hideDetail();
  draw();
}

function yAxis() {
  let min = Infinity;
  let max = 0;
  for (const p of view) {
    min = Math.min(min, p.ratio, p.low ?? Infinity);
    max = Math.max(max, p.ratio, p.high ?? 0);
  }
  const span = Math.max(max - min, max * 0.01, 0.0005);
  const target = span / 7;
  const unit = 10 ** Math.floor(Math.log10(target));
  const step = [1, 2, 2.5, 5, 10].find(n => n * unit >= target) * unit;
  const base = Math.max(0, Math.floor((min - span * 0.05) / step));
  const count = Math.ceil((max + span * 0.05) / step) - base;
  const digits = Math.max(2, -Math.floor(Math.log10(unit)) + (step === 2.5 * unit ? 1 : 0));
  return { min: base * step, count, step, digits };
}

function draw() {
  const width = plot.clientWidth;
  if (!view.length || !width) return;
  const axis = yAxis();
  const top = 18;
  const bottom = plot.clientHeight - 32;
  const left = 40 + (axis.digits - 2) * 7;
  const right = width - (width >= 500 ? 72 : 13);
  const last = view.length - 1;
  const x = i => last ? left + (right - left) * i / last : (left + right) / 2;
  const y = v => bottom - (v - axis.min) * (bottom - top) / (axis.count * axis.step);
  scale = { top, bottom, left, right, x, y };

  const bands = [`<defs>
    <linearGradient id="peach" x2="0" y2="1">
      <stop stop-color="#fff9f1"/><stop offset="1" stop-color="#ffedd6"/>
    </linearGradient>
    <linearGradient id="mint" x2="0" y2="1">
      <stop stop-color="#d4f5e9"/><stop offset="1" stop-color="#ecfaf5"/>
    </linearGradient>
    <linearGradient id="ratioFill" x2="0" y2="1">
      <stop stop-color="#3167ef" stop-opacity=".23"/>
      <stop offset="1" stop-color="#3167ef" stop-opacity="0"/>
    </linearGradient>
  </defs>`];
  const lines = [];
  const ticks = [];
  const path = (key, start) => {
    const vertices = [];
    for (let i = start; i <= last; i++) {
      vertices.push(`${x(i).toFixed(2)},${y(view[i][key]).toFixed(2)}`);
    }
    return `M${vertices.join("L")}`;
  };
  const first = view.findIndex(p => p.rank !== null);
  if (first !== -1) {
    for (const [key, edge] of [["low", bottom], ["high", top]]) {
      const boundary = path(key, first);
      bands.push(`<path class="band ${key}" d="${boundary}L${x(last)},${edge}H${x(first)}Z"/>`);
      lines.push(`<path class="limit ${key}" d="${boundary}"/>`);
    }
  }

  for (let i = 0; i <= axis.count; i++) {
    const value = axis.min + i * axis.step;
    const row = y(value);
    ticks.push(`<path class="grid" d="M${left},${row}H${right}"/>
      <text x="${left - 9}" y="${row + 4}" text-anchor="end">${value.toFixed(axis.digits)}</text>`);
  }
  // 以自然月对齐刻度，再定位到对应的实际交易日，避免按笔数等分造成年份跳动。
  const month = date => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7));
  const startMonth = month(view[0].date);
  const span = month(view[last].date) - startMonth;
  const desired = span / Math.max(1, Math.floor((right - left) / 90));
  const step = [1, 2, 3, 6, 12, 24, 36, 48, 60, 72, 96, 120].find(n => n >= desired) || span;
  const dates = new Set([0, last]);
  let nextMonth = startMonth + step;
  for (let i = 1; i < last; i++) {
    if (month(view[i].date) < nextMonth) continue;
    if (x(i) - left >= 84 && right - x(i) >= 84) dates.add(i);
    nextMonth += step;
  }
  for (const index of dates) {
    const label = view[index].date.slice(0, span ? 7 : 10);
    const anchor = last && index === last ? "end" : last && index === 0 ? "start" : "middle";
    ticks.push(`<text x="${x(index)}" y="${bottom + 24}" text-anchor="${anchor}">${label}</text>`);
  }

  const latest = view[last].ratio;
  const row = y(latest);
  const curve = path("ratio", 0);
  bands.push(`<path fill="url(#ratioFill)" d="${curve}V${bottom}H${x(0)}Z"/>`);
  lines.push(`<path class="curve" d="${curve}"/>`);

  // 仅标注当前显示范围内的真实极值，靠近边缘时将文字向图内收。
  const extreme = (index, offset) => {
    const px = x(index);
    const py = y(view[index].ratio);
    const tx = Math.max(left + 24, Math.min(right - 24, px));
    lines.push(`<circle class="dot last" cx="${px}" cy="${py}" r="4"/>
      <text class="extreme" x="${tx}" y="${py + offset}" text-anchor="middle">${ratioText(view[index].ratio)}</text>`);
  };
  const minIndex = view.reduce((best, p, i) => p.ratio < view[best].ratio ? i : best, 0);
  const maxIndex = view.reduce((best, p, i) => p.ratio > view[best].ratio ? i : best, 0);
  if (y(view[minIndex].ratio) - y(view[maxIndex].ratio) > 50) {
    if (maxIndex !== last) extreme(maxIndex, -11);
    if (minIndex !== last) extreme(minIndex, 18);
  }
  lines.push(`<circle class="last" cx="${x(last)}" cy="${row}" r="9" opacity=".16"/>
    <circle class="last dot" cx="${x(last)}" cy="${row}" r="5"/>`);
  if (width >= 500) {
    lines.push(`<rect class="last" x="${right + 8}" y="${row - 11}" width="62" height="22" rx="5"/>
      <text class="badge" x="${right + 39}" y="${row + 4}" text-anchor="middle">${ratioText(latest)}</text>`);
  }
  // 仅将数值坐标、格式化数字和已校验的日期写入 SVG。
  chart.innerHTML = [...bands, ...ticks, ...lines].join("");
  if (selected >= 0) showDetail(selected);
}

function hideDetail() {
  selected = -1;
  cursor.hidden = tooltip.hidden = true;
}

function showDetail(index) {
  selected = index;
  const p = view[index];
  byId("tipDate").textContent = p.date;
  byId("tipRatio").textContent = ratioText(p.ratio);
  byId("tipRank").textContent = rankText(p.rank);
  byId("tipGrowth").textContent = price.format(p.growth);
  byId("tipDividend").textContent = price.format(p.dividend);
  byId("tipLow").textContent = ratioText(p.low);
  byId("tipHigh").textContent = ratioText(p.high);
  byId("tipZone").textContent = zones[p.zone][0];
  byId("tipZone").className = { growth: "low", dividend: "high", neutral: "neutral" }[p.zone] || "";

  const x = scale.x(index);
  const y = scale.y(p.ratio);
  cursor.hidden = tooltip.hidden = false;
  cursor.style.cssText = `left:${x}px;top:${scale.top}px;height:${scale.bottom - scale.top}px;--y:${y - scale.top}px`;
  const width = tooltip.offsetWidth;
  const height = tooltip.offsetHeight;
  const left = x < plot.clientWidth / 2 ? Math.min(x + 14, plot.clientWidth - width) : Math.max(0, x - width - 14);
  const top = y < plot.clientHeight / 2 ? plot.clientHeight - height - 4 : 4;
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

function inspect(event) {
  if (!scale) return;
  const x = event.clientX - plot.getBoundingClientRect().left;
  const position = (x - scale.left) / (scale.right - scale.left);
  const index = Math.round(Math.min(1, Math.max(0, position)) * (view.length - 1));
  if (index !== selected) showDetail(index);
}

plot.addEventListener("pointerdown", inspect);
plot.addEventListener("pointermove", inspect);
plot.addEventListener("pointerleave", event => {
  if (event.pointerType === "mouse") hideDetail();
});
plot.addEventListener("pointercancel", hideDetail);
plot.addEventListener("blur", hideDetail);
document.addEventListener("pointerdown", event => {
  if (!plot.contains(event.target)) hideDetail();
});
plot.addEventListener("keydown", event => {
  if (event.key === "Escape") return hideDetail();
  const last = view.length - 1;
  const current = selected < 0 ? last : selected;
  const keys = { ArrowLeft: Math.max(0, current - 1), ArrowRight: Math.min(last, current + 1), Home: 0, End: last };
  if (Object.hasOwn(keys, event.key)) {
    event.preventDefault();
    showDetail(keys[event.key]);
  }
});

for (const button of ranges) {
  button.addEventListener("click", () => {
    years = Number(button.dataset.years);
    showRange();
  });
}
byId("refresh").addEventListener("click", () => load(true));
byId("retry").addEventListener("click", () => load(true));
new ResizeObserver(draw).observe(plot);
load();
