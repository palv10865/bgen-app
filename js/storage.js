// Data access is isolated here so a future API can replace browser storage.
const DATABASE = "bgen-local";
const VERSION = 1;
const TABLES = ["users", "assets", "reports", "assessments", "pledges"];
let databasePromise;
let persistentAvailable = true;
let memory = Object.fromEntries(TABLES.map(table => [table, []]));

function openDatabase() {
  if (!("indexedDB" in window)) return Promise.reject(new Error("IndexedDB is unavailable."));
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DATABASE, VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        for (const table of TABLES) {
          if (!db.objectStoreNames.contains(table)) db.createObjectStore(table, { keyPath: "id" });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Could not open local storage."));
    });
  }
  return databasePromise;
}

async function transaction(table, mode, action) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(table, mode);
    const store = tx.objectStore(table);
    let request;
    let result;
    try { request = action(store); } catch (error) { reject(error); return; }
    if (request) {
      request.onsuccess = () => { result = request.result; };
      request.onerror = () => reject(request.error || new Error("Could not save local data."));
    } else {
      result = undefined;
    }
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error || new Error("Could not update local data."));
    tx.onabort = () => reject(tx.error || new Error("The local data update was cancelled."));
  });
}

export async function initializeStorage(sample) {
  try {
    const initialized = localStorage.getItem("bgen-seeded-v1") === "yes";
    if (!initialized) {
      await transaction("assets", "readwrite", store => {
        sample.assets.forEach(asset => store.put({ id: asset.id, type: asset.type, name: asset.name, geometry: asset.coordinates, demo: true }));
        sample.patches.forEach(patch => store.put({ id: patch.id, type: "green", name: patch.name, geometry: [patch.lat, patch.lng], importance: patch.importance, demo: true }));
        sample.corridors.forEach(corridor => store.put({ id: corridor.id, type: "corridor", name: corridor.name, geometry: corridor.coordinates, from: corridor.from, to: corridor.to, importance: corridor.importance, demo: true }));
      });
      await transaction("reports", "readwrite", store => sample.reports.forEach(report => store.put({ ...report, demo: true, userId: "demo" })));
      await transaction("assessments", "readwrite", store => sample.assessments.forEach(item => store.put({ ...item, totalScore: item.scores.reduce((sum, score) => sum + score, 0), userId: "demo", role: "DEMO" })));
      localStorage.setItem("bgen-seeded-v1", "yes");
    }
  } catch (error) {
    console.warn("Persistent storage could not be opened; using temporary in-memory demo data.", error);
    persistentAvailable = false;
    memory.assets = [
      ...sample.assets.map(asset => ({ id: asset.id, type: asset.type, name: asset.name, geometry: asset.coordinates, demo: true })),
      ...sample.patches.map(patch => ({ id: patch.id, type: "green", name: patch.name, geometry: [patch.lat, patch.lng], importance: patch.importance, demo: true })),
      ...sample.corridors.map(corridor => ({ id: corridor.id, type: "corridor", name: corridor.name, geometry: corridor.coordinates, from: corridor.from, to: corridor.to, importance: corridor.importance, demo: true }))
    ];
    memory.reports = sample.reports.map(report => ({ ...report, demo: true, userId: "demo" }));
    memory.assessments = sample.assessments.map(item => ({ ...item, totalScore: item.scores.reduce((sum, score) => sum + score, 0), userId: "demo", role: "DEMO" }));
    try { localStorage.setItem("bgen-storage-warning", "yes"); } catch { /* browser storage may be disabled */ }
  }
}

export async function getAll(table) {
  if (!TABLES.includes(table)) throw new Error("Unknown local data collection.");
  if (!persistentAvailable) return [...memory[table]];
  return transaction(table, "readonly", store => store.getAll());
}

export async function add(table, record) {
  if (!TABLES.includes(table)) throw new Error("Unknown local data collection.");
  if (!persistentAvailable) {
    memory[table].push(record);
    return record;
  }
  try { await transaction(table, "readwrite", store => store.add(record)); }
  catch (error) {
    if (error && error.name === "ConstraintError") throw new Error("This record already exists.");
    throw new Error("Could not save data on this device. Check available browser storage.");
  }
  return record;
}

export async function update(table, id, patch) {
  if (!TABLES.includes(table)) throw new Error("Unknown local data collection.");
  if (!persistentAvailable) {
    const index = memory[table].findIndex(item => item.id === id);
    if (index < 0) throw new Error("That record could not be found.");
    memory[table][index] = { ...memory[table][index], ...patch };
    return;
  }
  const current = await transaction(table, "readonly", store => store.get(id));
  if (!current) throw new Error("That record could not be found.");
  try { await transaction(table, "readwrite", store => store.put({ ...current, ...patch })); }
  catch { throw new Error("Could not update data on this device."); }
}

export async function clearActivity() {
  for (const table of ["reports", "assessments", "pledges"]) {
    if (!persistentAvailable) {
      memory[table] = memory[table].filter(record => record.demo);
    } else {
      try {
        const records = await transaction(table, "readonly", store => store.getAll());
        await transaction(table, "readwrite", store => {
          store.clear();
          records.filter(record => record.demo).forEach(record => store.put(record));
        });
      } catch {
        throw new Error(`Could not clear ${table}. Close other tabs and try again.`);
      }
    }
  }
}
