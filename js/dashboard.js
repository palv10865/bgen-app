import { getAll } from "./storage.js";

let chartLibraryPromise;
let dashboardCharts = [];

export function loadChart() {
  const configure = ChartConstructor => {
    ChartConstructor.defaults.color = getComputedStyle(document.body).getPropertyValue("--muted").trim();
    ChartConstructor.defaults.font.family = "DM Sans, system-ui, sans-serif";
    return ChartConstructor;
  };
  if (window.Chart) return Promise.resolve(configure(window.Chart));
  if (!chartLibraryPromise) {
    chartLibraryPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/chart.js@4.4.4/dist/chart.umd.min.js";
      script.crossOrigin = "anonymous";
      script.onload = () => window.Chart ? resolve(configure(window.Chart)) : reject(new Error("Chart library did not start."));
      script.onerror = () => reject(new Error("Charts are unavailable offline. Saved data is unaffected."));
      document.head.append(script);
    });
  }
  return chartLibraryPromise;
}

function chart(canvas, config) {
  if (!window.Chart) return;
  dashboardCharts.push(new Chart(canvas, config));
}

export async function renderDashboard(sample) {
  const [assets, reports, assessments, pledges] = await Promise.all(["assets", "reports", "assessments", "pledges"].map(getAll));
  const counts = [
    ["Mapped assets", assets.length],
    ["Threat reports", reports.length],
    ["Assessments", assessments.length],
    ["Pledges", pledges.length]
  ];
  const stats = document.getElementById("dashboard-stats");
  stats.replaceChildren();
  counts.forEach(([label, value]) => {
    const card = document.createElement("div");
    card.className = "stat-card";
    const caption = document.createElement("small");
    caption.textContent = label;
    const total = document.createElement("strong");
    total.textContent = String(value);
    card.append(caption, total);
    stats.append(card);
  });
  const activity = document.getElementById("dashboard-activity");
  activity.replaceChildren();
  const recent = [...reports.map(item => ({ ...item, kind: "Report", label: item.type })), ...assessments.map(item => ({ ...item, kind: "Assessment", label: item.assetId })), ...pledges.map(item => ({ ...item, kind: "Pledge", label: item.action }))].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7);
  if (!recent.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "New reports, assessments, and pledges appear here.";
    activity.append(empty);
  } else recent.forEach(item => {
    const row = document.createElement("div");
    row.className = "activity-row";
    const label = document.createElement("span");
    label.textContent = `${item.kind} · ${item.label}${item.demo ? " · DEMO" : ""}`;
    const date = document.createElement("small");
    date.className = "muted";
    date.textContent = item.date;
    row.append(label, date);
    activity.append(row);
  });

  dashboardCharts.forEach(item => item.destroy());
  dashboardCharts = [];
  const ChartConstructor = await loadChart().catch(error => {
    window.dispatchEvent(new CustomEvent("bgen:error", { detail: error.message }));
    return null;
  });
  if (!ChartConstructor) return;
  const palette = ["#16866a", "#197d9b", "#d18b2e", "#d85048", "#7957b6", "#648a55"];
  const userReports = reports.filter(item => !item.demo);
  const typeNames = [...new Set([...sample.reports.map(item => item.type), ...userReports.map(item => item.type)])];
  const reportTypes = typeNames.map(name => userReports.filter(item => item.type === name).length + sample.reports.filter(item => item.type === name).length);
  const allReportStatusCounts = ["pending", "verified", "rejected", "referred", "resolved"].map(status => userReports.filter(item => item.status === status).length + sample.reports.filter(item => item.status === status).length);
  const scoreRecords = [...sample.assessments.map(item => ({ ...item, demo: true })), ...assessments.filter(item => !item.demo)].sort((a, b) => a.date.localeCompare(b.date));
  chart(document.getElementById("report-type-chart"), { type: "bar", data: { labels: typeNames, datasets: [{ data: reportTypes, backgroundColor: palette }] }, options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } } });
  chart(document.getElementById("report-status-chart"), { type: "doughnut", data: { labels: ["Pending", "Verified", "Rejected", "Referred", "Resolved"], datasets: [{ data: allReportStatusCounts, backgroundColor: palette.slice(0, 5) }] }, options: { plugins: { legend: { position: "bottom" } } } });
  chart(document.getElementById("dashboard-score-chart"), { type: "line", data: { labels: scoreRecords.map(item => `${item.date}${item.demo ? " · DEMO DATA" : ""}`), datasets: [{ label: "Score / 18", data: scoreRecords.map(item => item.totalScore ?? item.scores.reduce((sum, score) => sum + score, 0)), borderColor: "#16866a", tension: .3 }] }, options: { scales: { y: { min: 0, max: 18 } } } });
}

function csvCell(value) {
  let text = String(value ?? "");
  if (/^[\t\r\n ]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export async function exportReportsCsv() {
  const reports = await getAll("reports");
  const rows = [["report_id", "type", "date", "status", "description", "approx_lat", "approx_lng", "demo"]];
  reports.forEach(report => rows.push([
    report.id, report.type, report.date, report.status, report.description,
    report.coordinates?.[0] == null ? "" : report.coordinates[0].toFixed(2),
    report.coordinates?.[1] == null ? "" : report.coordinates[1].toFixed(2),
    report.demo ? "yes" : "no"
  ]));
  const blob = new Blob([rows.map(row => row.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "bgen-reports.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function priorityRows(sample, assessments) {
  return sample.corridors.map(corridor => {
    const latest = assessments.filter(item => item.assetId === corridor.id).sort((a, b) => b.date.localeCompare(a.date))[0];
    const score = latest
      ? (Number.isFinite(latest.totalScore) ? latest.totalScore : latest.scores.reduce((sum, value) => sum + value, 0))
      : corridor.score;
    const priority = (18 - score) * corridor.importance;
    return { ...corridor, score, priority };
  }).sort((a, b) => b.priority - a.priority);
}
