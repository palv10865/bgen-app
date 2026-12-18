import { getAll, update } from "./storage.js";
import { requireRole } from "./security.js";

const STATUSES = ["pending", "verified", "rejected", "referred", "resolved"];

function badge(status) {
  const element = document.createElement("span");
  element.className = `status-badge status-${status}`;
  element.textContent = status;
  return element;
}

export async function renderReports(role, onChanged) {
  const reports = (await getAll("reports")).sort((a, b) => b.date.localeCompare(a.date));
  const container = document.getElementById("reports-list");
  container.replaceChildren();
  if (!reports.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "No reports yet. Community observations will appear here.";
    container.append(empty);
    return reports;
  }
  for (const report of reports) {
    const row = document.createElement("div");
    row.className = "report-row";
    const info = document.createElement("div");
    info.className = "report-info";
    const title = document.createElement("strong");
    title.textContent = `${report.type} · ${report.demo ? "DEMO DATA" : report.date}`;
    const detail = document.createElement("small");
    detail.textContent = report.demo ? report.description : `${report.description} · ${report.date}`;
    info.append(title, detail);
    if (role === "Coordinator" && report.coordinates) {
      const location = document.createElement("small");
      location.textContent = `Exact local coordinates: ${report.coordinates[0].toFixed(5)}, ${report.coordinates[1].toFixed(5)}`;
      info.append(location);
    }
    row.append(info, badge(report.status));
    if (role === "Coordinator" && !report.demo) {
      const actions = document.createElement("div");
      actions.className = "review-actions";
      for (const nextStatus of ["verified", "rejected"]) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = nextStatus === "verified" ? "Verify" : "Reject";
        button.setAttribute("aria-label", `${nextStatus} report`);
        button.addEventListener("click", async () => {
          try {
            requireRole(role, ["Coordinator"]);
            await update("reports", report.id, { status: nextStatus, reviewedAt: new Date().toISOString().slice(0, 10) });
            await onChanged();
          } catch (error) { window.dispatchEvent(new CustomEvent("bgen:error", { detail: error.message })); }
        });
        actions.append(button);
      }
      row.append(actions);
    }
    container.append(row);
  }
  return reports;
}

export function reportStatuses() {
  return [...STATUSES];
}
