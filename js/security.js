// Shared input checks and privacy helpers for this browser-only demo.
export function cleanText(value, maxLength) {
  if (typeof value !== "string") throw new Error("Please enter text in the required field.");
  const cleaned = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  if (!cleaned || cleaned.length > maxLength) throw new Error(`Please enter between 1 and ${maxLength} characters.`);
  return cleaned;
}

export function checkDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Choose a valid date.");
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) throw new Error("Choose a valid date.");
  if (value > todayISO()) throw new Error("The date cannot be in the future.");
  return value;
}

export function todayISO() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

export function requireRole(role, allowed) {
  if (!allowed.includes(role)) throw new Error(`This action is available to ${allowed.join(" or ")} roles only.`);
}

export async function makeSafePhoto(file) {
  if (!file) return null;
  if (!["image/jpeg", "image/png"].includes(file.type)) throw new Error("Choose a JPG or PNG image.");
  if (file.size > 2 * 1024 * 1024) throw new Error("The photo must be 2 MB or smaller.");
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser cannot prepare the selected photo.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    // Re-encoding pixels omits EXIF metadata, including embedded GPS.
    const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
    if (dataUrl.length > 1_800_000) throw new Error("This photo is too large to store on this device.");
    return dataUrl;
  } finally {
    image.close();
  }
}

export function makeId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}`;
}

export function safeCoordinates(value) {
  if (!Array.isArray(value) || value.length !== 2) throw new Error("Choose a location on the map first.");
  const [lat, lng] = value.map(Number);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new Error("The selected location is not valid.");
  }
  return [lat, lng];
}
