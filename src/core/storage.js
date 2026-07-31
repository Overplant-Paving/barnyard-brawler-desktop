// localStorage wrapper that never throws (private mode, quota, disabled storage).

export function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw == null) return structuredClone(fallback);
    const parsed = JSON.parse(raw);
    if (parsed == null || typeof parsed !== typeof fallback) return structuredClone(fallback);
    return Array.isArray(fallback) ? parsed : { ...structuredClone(fallback), ...parsed };
  } catch {
    return structuredClone(fallback);
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function clear(key) {
  try { localStorage.removeItem(key); } catch { /* ignore */ }
}
