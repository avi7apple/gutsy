// In-memory AsyncStorage for Node scripts and tests (empty at start, like a fresh install).
const store = new Map();
const storage = {
    getItem: async (k) => (store.has(k) ? store.get(k) : null),
    setItem: async (k, v) => void store.set(k, String(v)),
    removeItem: async (k) => void store.delete(k),
    multiGet: async (keys) => keys.map((k) => [k, store.has(k) ? store.get(k) : null]),
    multiSet: async (pairs) => pairs.forEach(([k, v]) => store.set(k, String(v))),
    multiRemove: async (keys) => keys.forEach((k) => store.delete(k)),
    getAllKeys: async () => [...store.keys()],
    clear: async () => store.clear(),
};
module.exports = { __esModule: true, default: storage, ...storage };
