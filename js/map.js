let overviewMap;
let reportMap;
let overviewLayers = {};
let reportPin;
let leafletPromise;

function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (!leafletPromise) {
    leafletPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
      script.crossOrigin = "anonymous";
      script.onload = () => window.L ? resolve(window.L) : reject(new Error("Map library did not start."));
      script.onerror = () => reject(new Error("Map library is unavailable offline."));
      document.head.append(script);
    });
  }
  return leafletPromise;
}

function popup(label, detail = "") {
  const box = document.createElement("div");
  const title = document.createElement("strong");
  title.textContent = label;
  box.append(title);
  if (detail) {
    const line = document.createElement("div");
    line.textContent = detail;
    box.append(line);
  }
  return box;
}

function makeTiles(L) {
  return L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  });
}

function clearLayerGroup(group) {
  if (group) group.clearLayers();
}

export async function initOverviewMap(sample, savedReports = [], role = "Visitor") {
  const L = await loadLeaflet();
  if (!overviewMap) {
    overviewMap = L.map("map", { scrollWheelZoom: false }).setView(sample.center, 14);
    makeTiles(L).addTo(overviewMap);
    overviewLayers = Object.fromEntries(["water", "green", "corridors", "threats", "barriers", "actions"].map(name => [name, L.layerGroup().addTo(overviewMap)]));
  }
  Object.values(overviewLayers).forEach(clearLayerGroup);
  sample.assets.forEach(asset => {
    const group = overviewLayers[asset.type];
    if (!group) return;
    const coords = asset.coordinates;
    if (asset.type === "water") L.polygon(coords, { color: "#197d9b", fillColor: "#45a9ca", fillOpacity: .45, weight: 2 }).bindPopup(popup(asset.name, "DEMO DATA")).addTo(group);
    else L.circleMarker(coords, { radius: 7, color: asset.type === "barriers" ? "#a76516" : "#2869a4", fillColor: asset.type === "barriers" ? "#cf8b2d" : "#4b88c9", fillOpacity: .9 }).bindPopup(popup(asset.name, "DEMO DATA")).addTo(group);
  });
  sample.patches.forEach(patch => L.circleMarker([patch.lat, patch.lng], { radius: 8, color: "#228956", fillColor: "#40a86a", fillOpacity: .85 }).bindPopup(popup(patch.name, "Green patch · DEMO DATA")).addTo(overviewLayers.green));
  sample.corridors.forEach(corridor => L.polyline(corridor.coordinates, { color: "#7a58bb", weight: 5, opacity: .8 }).bindPopup(popup(corridor.name, "Corridor · DEMO DATA")).addTo(overviewLayers.corridors));
  savedReports.forEach(report => {
    if (!report.coordinates) return;
    const coords = role === "Coordinator" ? report.coordinates : report.coordinates.map(value => Math.round(value * 100) / 100);
    const detail = report.demo ? "DEMO DATA · illustrative report" : "Approximate report location";
    L.circleMarker(coords, { radius: 7, color: "#b53c39", fillColor: "#d85048", fillOpacity: .9 }).bindPopup(popup(`Threat · ${report.type}`, detail)).addTo(overviewLayers.threats);
  });
  document.querySelectorAll("[data-layer]").forEach(input => {
    const group = overviewLayers[input.dataset.layer];
    if (group && input.checked && !overviewMap.hasLayer(group)) overviewMap.addLayer(group);
    if (group && !input.checked && overviewMap.hasLayer(group)) overviewMap.removeLayer(group);
  });
  setTimeout(() => overviewMap.invalidateSize(), 50);
}

export async function initReportMap(center) {
  const L = await loadLeaflet();
  if (!reportMap) {
    reportMap = L.map("report-map", { scrollWheelZoom: false }).setView(center, 14);
    makeTiles(L).addTo(reportMap);
    reportMap.on("click", event => setReportPin([event.latlng.lat, event.latlng.lng]));
  }
  setTimeout(() => reportMap.invalidateSize(), 50);
  return reportMap;
}

function setReportPin(coords) {
  if (!reportMap) return;
  const L = window.L;
  if (reportPin) reportMap.removeLayer(reportPin);
  reportPin = L.circleMarker(coords, { radius: 8, color: "#0e5144", fillColor: "#16866a", fillOpacity: 1 }).addTo(reportMap);
  reportPin.bindPopup(popup("Selected approximate location")).openPopup();
  const role = document.getElementById("role-select").value;
  const precision = role === "Coordinator" ? 5 : 2;
  document.getElementById("selected-location").textContent = `Approximate location: ${coords[0].toFixed(precision)}, ${coords[1].toFixed(precision)}`;
  document.getElementById("selected-location").dataset.coords = JSON.stringify(coords);
}

export function locateUser(target) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error("Location services are not available in this browser.")); return; }
    navigator.geolocation.getCurrentPosition(position => {
      const coords = [position.coords.latitude, position.coords.longitude];
      if (target === "report") {
        if (reportMap) reportMap.setView(coords, 16);
        setReportPin(coords);
      } else if (overviewMap) overviewMap.setView(coords, 16);
      resolve(coords);
    }, () => reject(new Error("Could not get your location. Check permission or select a map point instead.")), { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 });
  });
}

export function getReportCoordinates() {
  const value = document.getElementById("selected-location").dataset.coords;
  return value ? JSON.parse(value) : null;
}

export function resetReportLocation() {
  if (reportPin && reportMap) reportMap.removeLayer(reportPin);
  reportPin = null;
  const label = document.getElementById("selected-location");
  label.textContent = "No location selected";
  delete label.dataset.coords;
}
