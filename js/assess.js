import { getAll, add } from "./storage.js";
import { checkDate, makeId, todayISO } from "./security.js";
import { loadChart } from "./dashboard.js";

export const CRITERIA = [
  { name: "Continuity", help: "How unbroken is the green or blue link?" },
  { name: "Width", help: "Is there enough space for habitat and movement?" },
  { name: "Native vegetation", help: "Are native plants present and healthy?" },
  { name: "Water condition", help: "Does the water area appear well cared for?" },
  { name: "Disturbance", help: "Are noise, waste, or other pressures low?" },
  { name: "Crossings", help: "Are road or other crossings safe and passable?" }
];
let historyChart;

export function renderCriteria() {
  const container = document.getElementById("criteria-list");
  container.replaceChildren();
  CRITERIA.forEach((criterion, index) => {
    const row = document.createElement("div");
    row.className = "criterion";
    const description = document.createElement("label");
    description.htmlFor = `criterion-${index}`;
    description.append(document.createTextNode(criterion.name));
    const help = document.createElement("small");
    help.textContent = criterion.help;
    description.append(help);
    const select = document.createElement("select");
    select.id = `criterion-${index}`;
    select.setAttribute("aria-label", `${criterion.name} score from 0 to 3`);
    for (let score = 0; score <= 3; score++) {
      const option = document.createElement("option");
      option.value = String(score);
      option.textContent = String(score);
      select.append(option);
    }
    select.addEventListener("change", updateTotal);
    row.append(description, select);
    container.append(row);
  });
  updateTotal();
}

export function updateTotal() {
  const total = CRITERIA.reduce((sum, _criterion, index) => sum + Number(document.getElementById(`criterion-${index}`).value), 0);
  document.getElementById("score-total").textContent = String(total);
  return total;
}

export function selectedScores() {
  return CRITERIA.map((_criterion, index) => {
    const value = Number(document.getElementById(`criterion-${index}`).value);
    if (!Number.isInteger(value) || value < 0 || value > 3) throw new Error("Each score must be from 0 to 3.");
    return value;
  });
}

export async function renderAssessmentHistory(corridorId, sample) {
  const corridor = sample.corridors.find(item => item.id === corridorId);
  const title = document.getElementById("history-title");
  const container = document.getElementById("assessment-history");
  title.textContent = corridor ? corridor.name : "Select a corridor";
  container.replaceChildren();
  const all = await getAll("assessments");
  const entries = all.filter(item => item.assetId === corridorId).sort((a, b) => a.date.localeCompare(b.date));
  if (!entries.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "No assessments recorded for this segment.";
    container.append(empty);
  }
  entries.slice().reverse().forEach(item => {
    const row = document.createElement("div");
    row.className = "history-row";
    const date = document.createElement("span");
    date.textContent = `${item.date}${item.role === "DEMO" ? " · DEMO DATA" : ` · ${item.role}`}`;
    const score = document.createElement("strong");
    score.textContent = `${item.totalScore} / 18`;
    row.append(date, score);
    container.append(row);
  });
  try { await loadChart(); }
  catch (error) {
    window.dispatchEvent(new CustomEvent("bgen:error", { detail: error.message }));
    return;
  }
  if (historyChart) historyChart.destroy();
  historyChart = new Chart(document.getElementById("history-chart"), {
    type: "line",
    data: { labels: entries.map(item => `${item.date}${item.demo ? " · DEMO DATA" : ""}`), datasets: [{ label: "Score / 18", data: entries.map(item => item.totalScore), borderColor: "#16866a", backgroundColor: "rgba(22,134,106,.12)", tension: .3, fill: true }] },
    options: { responsive: true, plugins: { legend: { display: false } }, scales: { y: { min: 0, max: 18, ticks: { stepSize: 3 } } } }
  });
}

export async function saveAssessment(corridorId, scores, role) {
  const date = checkDate(todayISO());
  const assessment = { id: makeId("assessment"), assetId: corridorId, userId: "local-user", role, date, scores, totalScore: scores.reduce((sum, score) => sum + score, 0), demo: false };
  await add("assessments", assessment);
  return assessment;
}
