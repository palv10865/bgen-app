import { initializeStorage, getAll, add, update, clearActivity } from "./storage.js";
import { cleanText, checkDate, makeSafePhoto, makeId, safeCoordinates, todayISO } from "./security.js";
import { initOverviewMap, initReportMap, locateUser, getReportCoordinates, resetReportLocation } from "./map.js";
import { renderReports } from "./report.js";
import { renderCriteria, renderAssessmentHistory, selectedScores, saveAssessment } from "./assess.js";
import { initGraph } from "./graph.js";
import { renderDashboard, exportReportsCsv, priorityRows } from "./dashboard.js";

const PAGES = ["home", "learn", "report", "assess", "priority", "graph", "pledge", "dashboard", "privacy"];
let sample;
let toastTimer;
let redrawGraph;

function showMessage(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
}

function todayLocal() {
  return todayISO();
}

function showPage(name) {
  const page = PAGES.includes(name) ? name : "home";
  document.querySelectorAll(".page").forEach(section => {
    const active = section.dataset.page === page;
    section.classList.toggle("active", active);
    section.hidden = !active;
  });
  document.querySelectorAll(".nav-item").forEach(button => {
    const active = button.dataset.pageLink === page || (button.dataset.pageLink === "more" && !["home", "learn", "report", "assess"].includes(page));
    button.classList.toggle("active", active);
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  document.getElementById("more-menu").hidden = true;
  if (page === "home") refreshMap();
  if (page === "report") initReportMap(sample.center).catch(error => showMessage(error.message));
  if (page === "assess") renderAssessmentHistory(document.getElementById("corridor-select").value, sample).catch(error => showMessage(error.message));
  if (page === "graph" && redrawGraph) redrawGraph();
  if (page === "priority") renderPriority().catch(error => showMessage(error.message));
  if (page === "dashboard") renderDashboard(sample).catch(error => showMessage(error.message));
}

function navigate(name) {
  if (!PAGES.includes(name)) return;
  history.replaceState(null, "", `#${name}`);
  showPage(name);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function refreshMap() {
  try {
    await initOverviewMap(sample, await getAll("reports"), document.getElementById("role-select").value);
  } catch (error) {
    document.getElementById("map").replaceChildren();
    const message = document.createElement("p");
    message.className = "empty-state";
    message.textContent = "The map library is unavailable. Reconnect once to load and cache it; other app features still work offline.";
    document.getElementById("map").append(message);
    if (navigator.onLine) showMessage(error.message);
  }
}

function populateLearn() {
  const concepts = document.getElementById("concept-grid");
  sample.learn.concepts.forEach(item => {
    const card = document.createElement("article");
    card.className = "concept-card";
    const icon = document.createElement("span");
    icon.className = "concept-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = item.icon;
    const title = document.createElement("h2");
    title.textContent = item.title;
    const description = document.createElement("p");
    description.textContent = item.description;
    card.append(icon, title, description);
    concepts.append(card);
  });
  const threats = document.getElementById("threat-list");
  sample.learn.threats.forEach(text => {
    const item = document.createElement("li");
    item.textContent = text;
    threats.append(item);
  });
}

function populateCorridors() {
  const select = document.getElementById("corridor-select");
  sample.corridors.forEach(corridor => select.add(new Option(`${corridor.name} · DEMO`, corridor.id)));
}

async function renderPriority() {
  const assessments = await getAll("assessments");
  const rows = priorityRows(sample, assessments);
  const body = document.getElementById("priority-table");
  body.replaceChildren();
  rows.forEach((corridor, index) => {
    const row = document.createElement("tr");
    [String(index + 1), corridor.name, `${corridor.score} / 18`, `${corridor.importance} / 5`, String(corridor.priority)].forEach((value, cellIndex) => {
      const cell = document.createElement("td");
      cell.textContent = value;
      if (cellIndex === 4) cell.className = "priority-score";
      row.append(cell);
    });
    body.append(row);
  });
}

async function refreshReportsAndOverview() {
  const role = document.getElementById("role-select").value;
  await renderReports(role, refreshReportsAndOverview);
  if (document.getElementById("page-home").classList.contains("active")) await refreshMap();
}

function bindNavigation() {
  document.querySelectorAll("[data-go]").forEach(button => button.addEventListener("click", () => navigate(button.dataset.go)));
  document.querySelectorAll(".nav-item").forEach(button => button.addEventListener("click", () => {
    if (button.dataset.pageLink === "more") {
      const menu = document.getElementById("more-menu");
      menu.hidden = !menu.hidden;
    } else navigate(button.dataset.pageLink);
  }));
  window.addEventListener("hashchange", () => showPage(location.hash.slice(1)));
}

function bindReport() {
  const date = document.getElementById("report-date");
  date.max = todayLocal();
  date.value = todayLocal();
  document.getElementById("report-description").addEventListener("input", event => {
    document.getElementById("description-count").textContent = `${event.target.value.length} / 300`;
  });
  document.getElementById("report-photo").addEventListener("change", event => {
    const file = event.target.files[0];
    document.getElementById("photo-feedback").textContent = file ? `${file.name} selected. Metadata will be removed before saving.` : "";
  });
  document.getElementById("report-gps").addEventListener("click", async () => {
    try { await locateUser("report"); } catch (error) { showMessage(error.message); }
  });
  document.getElementById("locate-me").addEventListener("click", async () => {
    try { await locateUser("overview"); } catch (error) { showMessage(error.message); }
  });
  document.getElementById("report-form").addEventListener("submit", async event => {
    event.preventDefault();
    const button = event.currentTarget.querySelector('[type="submit"]');
    button.disabled = true;
    try {
      const type = document.getElementById("report-type").value;
      if (!["Dumping", "Encroachment", "Tree cutting", "Pollution", "Barrier", "Other"].includes(type)) throw new Error("Choose a valid threat type.");
      const description = cleanText(document.getElementById("report-description").value, 300);
      const observedDate = checkDate(date.value);
      const coordinates = safeCoordinates(getReportCoordinates());
      const photo = await makeSafePhoto(document.getElementById("report-photo").files[0]);
      await add("reports", {
        id: makeId("report"), userId: "local-user", assetId: null, type, date: observedDate,
        status: "pending", description, coordinates, photo, demo: false
      });
      event.currentTarget.reset();
      date.value = todayLocal();
      document.getElementById("description-count").textContent = "0 / 300";
      document.getElementById("photo-feedback").textContent = "";
      resetReportLocation();
      showMessage("Report saved on this device as pending.");
      await refreshReportsAndOverview();
    } catch (error) {
      showMessage(error.message || "Could not save your report. Please try again.");
    } finally { button.disabled = false; }
  });
}

function bindAssessments() {
  renderCriteria();
  document.getElementById("corridor-select").addEventListener("change", event => {
    renderAssessmentHistory(event.target.value, sample).catch(error => showMessage(error.message));
  });
  document.getElementById("assessment-form").addEventListener("submit", async event => {
    event.preventDefault();
    try {
      const corridorId = document.getElementById("corridor-select").value;
      if (!sample.corridors.some(item => item.id === corridorId)) throw new Error("Select a valid demo corridor.");
      const role = document.getElementById("role-select").value;
      await saveAssessment(corridorId, selectedScores(), role);
      showMessage("Corridor assessment saved on this device.");
      await renderAssessmentHistory(corridorId, sample);
    } catch (error) { showMessage(error.message || "Could not save the assessment."); }
  });
}

function bindPledge() {
  document.getElementById("pledge-form").addEventListener("submit", async event => {
    event.preventDefault();
    try {
      const selected = [...event.currentTarget.querySelectorAll('input[name="pledge"]:checked')].map(input => input.value);
      if (!selected.length) throw new Error("Choose at least one action for your pledge.");
      const date = todayLocal();
      await Promise.all(selected.map(action => add("pledges", { id: makeId("pledge"), userId: "local-user", action: cleanText(action, 100), date, demo: false })));
      event.currentTarget.reset();
      const thanks = document.getElementById("pledge-thanks");
      thanks.replaceChildren();
      const title = document.createElement("h2");
      title.textContent = "Thank you for taking action";
      const message = document.createElement("p");
      message.textContent = `${selected.length} pledge choice${selected.length === 1 ? "" : "s"} saved on this device.`;
      thanks.append(title, message);
      showMessage("Your pledge is saved locally.");
    } catch (error) { showMessage(error.message); }
  });
}

function bindOtherActions() {
  document.getElementById("export-csv").addEventListener("click", () => exportReportsCsv().catch(error => showMessage(error.message)));
  document.getElementById("clear-local-data").addEventListener("click", async () => {
    if (!window.confirm("Clear locally saved reports, assessments, and pledges from this device? Demo examples will remain.")) return;
    try {
      await clearActivity();
      document.getElementById("pledge-thanks").replaceChildren();
      await refreshReportsAndOverview();
      await renderAssessmentHistory(document.getElementById("corridor-select").value, sample);
      await renderDashboard(sample);
      showMessage("Saved local activity cleared.");
    } catch (error) { showMessage(error.message); }
  });
  document.getElementById("theme-toggle").addEventListener("click", () => {
    document.body.classList.toggle("dark");
    try { localStorage.setItem("bgen-dark-mode", document.body.classList.contains("dark") ? "yes" : "no"); } catch { /* theme still works for this visit */ }
    if (document.getElementById("page-dashboard").classList.contains("active")) renderDashboard(sample).catch(error => showMessage(error.message));
    if (document.getElementById("page-assess").classList.contains("active")) {
      renderAssessmentHistory(document.getElementById("corridor-select").value, sample).catch(error => showMessage(error.message));
    }
  });
  document.getElementById("role-select").addEventListener("change", async () => {
    try { localStorage.setItem("bgen-demo-role", document.getElementById("role-select").value); } catch { /* role still works for this visit */ }
    try { await saveLocalRole(document.getElementById("role-select").value); }
    catch (error) { showMessage(error.message); }
    await refreshReportsAndOverview();
    if (document.getElementById("page-home").classList.contains("active")) await refreshMap();
    const coords = document.getElementById("selected-location").dataset.coords;
    if (coords) {
      const [lat, lng] = JSON.parse(coords);
      const precision = document.getElementById("role-select").value === "Coordinator" ? 5 : 2;
      document.getElementById("selected-location").textContent = `Approximate location: ${lat.toFixed(precision)}, ${lng.toFixed(precision)}`;
    }
  });
  document.querySelectorAll("[data-layer]").forEach(input => input.addEventListener("change", () => refreshMap()));
  window.addEventListener("bgen:error", event => showMessage(event.detail));
  window.addEventListener("online", updateConnection);
  window.addEventListener("offline", updateConnection);
}

function updateConnection() {
  const state = document.getElementById("connection-state");
  const online = navigator.onLine;
  state.querySelector("span:last-child").textContent = online ? "Online · offline-ready" : "Offline · saved data available";
  state.querySelector(".status-dot").style.background = online ? "#78a98e" : "#d18b2e";
}

async function saveLocalRole(role) {
  const users = await getAll("users");
  const localUser = users.find(user => user.id === "local-user");
  if (localUser) await update("users", "local-user", { role });
  else {
    try { await add("users", { id: "local-user", name: "", role, email: "" }); }
    catch (error) {
      if (error.message !== "This record already exists.") throw error;
      await update("users", "local-user", { role });
    }
  }
}

async function start() {
  const response = await fetch("./data/sample-data.json");
  if (!response.ok) throw new Error("Could not load the app's demo data.");
  sample = await response.json();
  await initializeStorage(sample);
  try {
    const role = localStorage.getItem("bgen-demo-role");
    if (["Visitor", "Volunteer", "Coordinator"].includes(role)) document.getElementById("role-select").value = role;
    if (localStorage.getItem("bgen-dark-mode") === "yes") document.body.classList.add("dark");
  } catch { /* defaults are safe when browser storage is disabled */ }
  try { await saveLocalRole(document.getElementById("role-select").value); }
  catch (error) { showMessage(error.message); }
  populateLearn();
  populateCorridors();
  redrawGraph = initGraph(sample);
  bindNavigation();
  bindReport();
  bindAssessments();
  bindPledge();
  bindOtherActions();
  await refreshReportsAndOverview();
  updateConnection();
  showPage(location.hash.slice(1) || "home");
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("./service-worker.js").catch(error => console.warn("Offline caching is unavailable.", error));
  }
}

start().catch(error => {
  console.error(error);
  showMessage(error.message || "The app could not start. Refresh and try again.");
});
