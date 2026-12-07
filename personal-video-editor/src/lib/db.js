/**
 * Tiny IndexedDB key/value store for binary assets (the source video, PNG overlays).
 * Project JSON itself lives in localStorage (see store/project.js).
 */
const DB_NAME = 'personal-video-editor';
const STORE = 'files';
let dbPromise;

function db() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function tx(mode, fn) {
  return db().then(
    (d) =>
      new Promise((resolve, reject) => {
        const t = d.transaction(STORE, mode);
        const req = fn(t.objectStore(STORE));
        t.oncomplete = () => resolve(req?.result);
        t.onerror = () => reject(t.error);
      }),
  );
}

export const putFile = (key, blob) => tx('readwrite', (s) => s.put(blob, key));
export const getFile = (key) => tx('readonly', (s) => s.get(key));
export const deleteFile = (key) => tx('readwrite', (s) => s.delete(key));
export const clearFiles = () => tx('readwrite', (s) => s.clear());
