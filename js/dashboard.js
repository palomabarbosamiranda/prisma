/* ============================================================
   DASHBOARD — KPIs (com count-up) e gráficos
   ============================================================ */

const fmtInt = (n) => new Intl.NumberFormat("pt-BR").format(Math.round(n));
const fmtPct = (n) => n.toFixed(1).replace(".", ",") + "%";

let trendChart, formatChart, donutChart;

/* ícones SVG de traço (não-emoji) usados nos cards de KPI */
const ICONS = {
  likes:    '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.29 1.51 4.04 3 5.5l7 7Z"/>',
  comments: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  shares:   '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.6" y1="13.5" x2="15.4" y2="17.5"/><line x1="15.4" y1="6.5" x2="8.6" y2="10.5"/>',
  link:     '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  check:    '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
  target:   '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  activity: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
};
const svg = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">${ICONS[k]}</svg>`;

/* anima um número de 0 até o valor final */
function animateValue(el, end, formatter, dur = 900) {
  const t0 = performance.now();
  function frame(now) {
    const p = Math.min(1, (now - t0) / dur);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = formatter(end * eased);
    if (p < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function renderKPIs(days) {
  const m = PRISMA_DATA.metrics[days];
  const d = PRISMA_DATA.deltas[days];
  const { conversionRate, engagement } = computeDerived(m);

  const cards = [
    { label: "Curtidas",          icon: "likes",    num: m.likes,        fmt: fmtInt, delta: d.likes },
    { label: "Comentários",       icon: "comments", num: m.comments,     fmt: fmtInt, delta: d.comments },
    { label: "Compartilhamentos", icon: "shares",   num: m.shares,       fmt: fmtInt, delta: d.shares },
    { label: "Cliques no link",   icon: "link",     num: m.linkClicks,   fmt: fmtInt, delta: d.linkClicks, highlight: true },
    { label: "Conversões",        icon: "check",    num: m.conversions,  fmt: fmtInt, delta: d.conversions, highlight: true },
    { label: "Taxa de conversão", icon: "target",   num: conversionRate, fmt: fmtPct, delta: null },
    { label: "Engajamento",       icon: "activity", num: engagement,     fmt: fmtPct, delta: null },
  ];

  const grid = document.getElementById("kpiGrid");
  grid.innerHTML = cards.map((c, i) => `
    <div class="kpi ${c.highlight ? "highlight" : ""}">
      <div class="kpi-top">
        <span class="kpi-label">${c.label}</span>
        <span class="kpi-icon">${svg(c.icon)}</span>
      </div>
      <div class="kpi-value" id="kpi-${i}">0</div>
      ${c.delta !== null
        ? `<div class="kpi-delta ${c.delta >= 0 ? "delta-up" : "delta-down"}">
             ${c.delta >= 0 ? "▲" : "▼"} ${Math.abs(c.delta)}% vs. período anterior</div>`
        : `<div class="kpi-delta muted">cálculo derivado</div>`}
    </div>`).join("");

  cards.forEach((c, i) => animateValue(document.getElementById(`kpi-${i}`), c.num, c.fmt));

  // expõe métricas atuais para a IA
  window.PRISMA_CURRENT = { days, ...m, conversionRate, engagement };
}

const GRID = "rgba(255,255,255,.06)";
const TICK = "#8b93a7";

function renderCharts() {
  const t = PRISMA_DATA.trend;
  const f = PRISMA_DATA.formats;

  if (trendChart) trendChart.destroy();
  trendChart = new Chart(document.getElementById("trendChart"), {
    type: "line",
    data: {
      labels: t.labels,
      datasets: [
        { label: "Cliques no link", data: t.linkClicks, borderColor: "#e5484d", backgroundColor: "rgba(229,72,77,.14)", tension: .35, fill: true, pointRadius: 3 },
        { label: "Conversões", data: t.conversions, borderColor: "#e08a8d", backgroundColor: "rgba(224,138,141,.10)", tension: .35, fill: true, yAxisID: "y1", pointRadius: 3 },
      ],
    },
    options: {
      responsive: true,
      plugins: { legend: { labels: { color: TICK } } },
      scales: {
        x: { grid: { color: GRID }, ticks: { color: TICK } },
        y: { grid: { color: GRID }, ticks: { color: TICK } },
        y1: { position: "right", grid: { drawOnChartArea: false }, ticks: { color: TICK } },
      },
    },
  });

  if (formatChart) formatChart.destroy();
  formatChart = new Chart(document.getElementById("formatChart"), {
    type: "bar",
    data: {
      labels: f.labels,
      datasets: [{ label: "Taxa de conversão (%)", data: f.conversionRate,
        backgroundColor: ["#e5484d", "#cf555a", "#a8474b", "#7d383b"], borderRadius: 6 }],
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { color: GRID }, ticks: { color: TICK } },
        y: { grid: { color: GRID }, ticks: { color: TICK } },
      },
    },
  });
}

const DONUT_COLORS = ["#e5484d", "#cf555a", "#a8474b", "#7d383b"];

function renderDonut() {
  const f = PRISMA_DATA.conversionsByFormat;
  const total = f.data.reduce((a, b) => a + b, 0);
  animateValue(document.getElementById("donutTotal"), total, fmtInt);

  if (donutChart) donutChart.destroy();
  donutChart = new Chart(document.getElementById("formatDonut"), {
    type: "doughnut",
    data: { labels: f.labels, datasets: [{ data: f.data, backgroundColor: DONUT_COLORS, borderWidth: 0, hoverOffset: 6 }] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "68%",
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: (ctx) => ` ${ctx.label}: ${fmtInt(ctx.parsed)} (${((ctx.parsed / total) * 100).toFixed(0)}%)` } },
      },
    },
  });

  document.getElementById("donutLegend").innerHTML = f.labels.map((l, i) => `
    <div class="legend-item">
      <span class="legend-dot" style="background:${DONUT_COLORS[i]}"></span>
      <span class="legend-label">${l}</span>
      <span class="legend-val">${((f.data[i] / total) * 100).toFixed(0)}%</span>
    </div>`).join("");
}

const STATUS = {
  publicado: { label: "Publicado", cls: "ok" },
  teste:     { label: "Em teste",  cls: "warn" },
  rascunho:  { label: "Rascunho",  cls: "mut" },
};

function renderTable() {
  const body = document.getElementById("postsBody");
  body.innerHTML = PRISMA_DATA.recentPosts.map((p) => {
    const s = STATUS[p.status] || STATUS.rascunho;
    return `<tr>
      <td class="td-tema">${p.tema}</td>
      <td>${p.formato}</td>
      <td>${fmtInt(p.clicks)}</td>
      <td>${fmtInt(p.conv)}</td>
      <td><span class="pill ${s.cls}">${s.label}</span></td>
    </tr>`;
  }).join("");
}

function initDashboard() {
  const sel = document.getElementById("periodSelect");
  renderKPIs(sel.value);
  renderCharts();
  renderDonut();
  renderTable();
  sel.addEventListener("change", () => renderKPIs(sel.value));
}

document.addEventListener("DOMContentLoaded", initDashboard);
