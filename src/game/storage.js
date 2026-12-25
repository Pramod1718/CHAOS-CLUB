export function createMemoryStorage() {
  const values = new Map();
  return {
    getItem(key) {
      return values.has(String(key)) ? values.get(String(key)) : null;
    },
    setItem(key, value) {
      values.set(String(key), String(value));
    },
    removeItem(key) {
      values.delete(String(key));
    },
    clear() {
      values.clear();
    }
  };
}

export function getAvailableStorage(getStorage, fallback = createMemoryStorage()) {
  try {
    const storage = getStorage();
    if (!storage || typeof storage.getItem !== "function" || typeof storage.setItem !== "function") return fallback;
    const probe = "__chaos_club_storage_probe__";
    storage.setItem(probe, "1");
    storage.getItem(probe);
    storage.removeItem?.(probe);
    return storage;
  } catch {
    return fallback;
  }
}
