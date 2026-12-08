// IndexedDB 細包裝。資料庫名 recipe-book（同一網域其他 App 唔會撞名）。
// 開唔到（例如某啲私密瀏覽模式）就用記憶體代替，App 會顯示提示。

const DB_NAME = 'recipe-book';
const DB_VERSION = 1;
export const STORES = ['recipes', 'photos', 'plan', 'shopping', 'guides', 'meta'];

function promisify(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function openIdb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('no indexedDB'));
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of STORES) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: name === 'meta' ? 'key' : 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('blocked'));
  });
}

class IdbBackend {
  constructor(db) {
    this.db = db;
    this.persistent = true;
  }
  async all(store) {
    const tx = this.db.transaction(store, 'readonly');
    return promisify(tx.objectStore(store).getAll());
  }
  async get(store, key) {
    const tx = this.db.transaction(store, 'readonly');
    return promisify(tx.objectStore(store).get(key));
  }
  async put(store, value) {
    const tx = this.db.transaction(store, 'readwrite');
    tx.objectStore(store).put(value);
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }
  async putMany(store, values) {
    const tx = this.db.transaction(store, 'readwrite');
    const os = tx.objectStore(store);
    for (const v of values) os.put(v);
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }
  async delete(store, key) {
    const tx = this.db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(key);
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
  async replaceAll(store, values) {
    const tx = this.db.transaction(store, 'readwrite');
    const os = tx.objectStore(store);
    os.clear();
    for (const v of values) os.put(v);
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }
}

class MemoryBackend {
  constructor() {
    this.data = Object.fromEntries(STORES.map((s) => [s, new Map()]));
    this.persistent = false;
  }
  keyOf(store, v) {
    return store === 'meta' ? v.key : v.id;
  }
  async all(store) {
    return [...this.data[store].values()];
  }
  async get(store, key) {
    return this.data[store].get(key);
  }
  async put(store, value) {
    this.data[store].set(this.keyOf(store, value), value);
  }
  async putMany(store, values) {
    for (const v of values) this.data[store].set(this.keyOf(store, v), v);
  }
  async delete(store, key) {
    this.data[store].delete(key);
  }
  async replaceAll(store, values) {
    this.data[store].clear();
    await this.putMany(store, values);
  }
}

/** 開資料庫；失敗就回傳記憶體版本（backend.persistent === false）。 */
export async function openDatabase() {
  try {
    return new IdbBackend(await openIdb());
  } catch {
    return new MemoryBackend();
  }
}
