function components(patches, corridors, removedId = "") {
  const ids = patches.filter(patch => patch.id !== removedId).map(patch => patch.id);
  const adjacency = new Map(ids.map(id => [id, []]));
  corridors.forEach(edge => {
    if (edge.from !== removedId && edge.to !== removedId && adjacency.has(edge.from) && adjacency.has(edge.to)) {
      adjacency.get(edge.from).push(edge.to);
      adjacency.get(edge.to).push(edge.from);
    }
  });
  const groups = [];
  const visited = new Set();
  for (const id of ids) {
    if (visited.has(id)) continue;
    const group = [];
    const stack = [id];
    visited.add(id);
    while (stack.length) {
      const current = stack.pop();
      group.push(current);
      adjacency.get(current).forEach(next => {
        if (!visited.has(next)) { visited.add(next); stack.push(next); }
      });
    }
    groups.push(group);
  }
  return { groups, adjacency };
}

export function articulationPoints(patches, corridors) {
  const baseCount = components(patches, corridors).groups.length;
  return patches.filter(patch => components(patches, corridors, patch.id).groups.length > baseCount).map(patch => patch.id);
}

function drawGraph(canvas, patches, corridors, brokenLinks, removedId, points) {
  const bounds = canvas.getBoundingClientRect();
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.round(bounds.width * scale));
  canvas.height = Math.max(1, Math.round(bounds.height * scale));
  const context = canvas.getContext("2d");
  if (!context) return;
  context.scale(scale, scale);
  const width = bounds.width;
  const height = bounds.height;
  const margin = 52;
  const positions = new Map();
  patches.forEach((patch, index) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * index / patches.length);
    positions.set(patch.id, [width / 2 + Math.cos(angle) * (width / 2 - margin), height / 2 + Math.sin(angle) * (height / 2 - margin)]);
  });
  corridors.forEach(edge => {
    const a = positions.get(edge.from);
    const b = positions.get(edge.to);
    if (!a || !b || edge.from === removedId || edge.to === removedId) return;
    context.beginPath();
    context.moveTo(a[0], a[1]);
    context.lineTo(b[0], b[1]);
    context.strokeStyle = "#9278c4";
    context.lineWidth = 3;
    context.stroke();
  });
  brokenLinks.forEach(link => {
    const a = positions.get(link.from);
    const b = positions.get(link.to);
    if (!a || !b || link.from === removedId || link.to === removedId) return;
    context.beginPath();
    context.setLineDash([6, 5]);
    context.moveTo(a[0], a[1]);
    context.lineTo(b[0], b[1]);
    context.strokeStyle = "#d85048";
    context.lineWidth = 2;
    context.stroke();
    context.setLineDash([]);
  });
  patches.forEach(patch => {
    const point = positions.get(patch.id);
    const removed = patch.id === removedId;
    context.beginPath();
    context.arc(point[0], point[1], 19, 0, Math.PI * 2);
    context.fillStyle = removed ? "#d9deda" : points.includes(patch.id) ? "#e5aa54" : "#51ad79";
    context.fill();
    context.lineWidth = 2;
    context.strokeStyle = "#fff";
    context.stroke();
    context.fillStyle = "#172a27";
    context.font = "11px sans-serif";
    context.textAlign = "center";
    context.fillText(patch.id.toUpperCase(), point[0], point[1] + 4);
    context.fillText(patch.name.replace(/^Demo /, ""), point[0], point[1] + 34);
  });
}

export function initGraph(sample) {
  const selector = document.getElementById("remove-patch");
  selector.replaceChildren(new Option("None — show full network", ""));
  sample.patches.forEach(patch => selector.add(new Option(patch.name, patch.id)));
  const points = articulationPoints(sample.patches, sample.corridors);
  const draw = () => {
    const removedId = selector.value;
    const analysis = components(sample.patches, sample.corridors, removedId);
    drawGraph(document.getElementById("network-graph"), sample.patches, sample.corridors, sample.brokenLinks || [], removedId, points);
    const stats = document.getElementById("graph-summary");
    stats.replaceChildren();
    const values = [["Patches", analysis.adjacency.size], ["Corridors", sample.corridors.filter(edge => edge.from !== removedId && edge.to !== removedId).length], ["Connected groups", analysis.groups.length], ["Broken links", (sample.brokenLinks || []).filter(edge => edge.from !== removedId && edge.to !== removedId).length], ["Articulation points", points.length]];
    values.forEach(([label, value]) => {
      const stat = document.createElement("div");
      stat.className = "graph-stat";
      const strong = document.createElement("strong");
      strong.textContent = String(value);
      stat.append(strong, document.createTextNode(label));
      stats.append(stat);
    });
    const findings = document.getElementById("graph-findings");
    findings.replaceChildren();
    const sentence = document.createElement("div");
    sentence.className = "finding";
    sentence.textContent = removedId
      ? `${sample.patches.find(patch => patch.id === removedId)?.name || "Selected patch"} removed: the network has ${analysis.groups.length} connected group${analysis.groups.length === 1 ? "" : "s"}.`
      : `The network has ${analysis.groups.length} connected group${analysis.groups.length === 1 ? "" : "s"}.`;
    findings.append(sentence);
    const pointNames = points.map(id => sample.patches.find(patch => patch.id === id)?.name).filter(Boolean);
    const note = document.createElement("div");
    note.className = "finding";
    note.textContent = pointNames.length ? `Demo articulation points: ${pointNames.join(", ")}.` : "No articulation points in this demo graph.";
    findings.append(note);
    const gaps = (sample.brokenLinks || []).filter(edge => edge.from !== removedId && edge.to !== removedId);
    if (gaps.length) {
      const gapNote = document.createElement("div");
      gapNote.className = "finding";
      gapNote.textContent = `Illustrative potential gaps: ${gaps.map(edge => edge.name).join("; ")}. This connection gap is invented for the DEMO graph, not a local survey finding.`;
      findings.append(gapNote);
    }
  };
  selector.onchange = draw;
  window.addEventListener("resize", draw);
  draw();
  return draw;
}
