// Promise wrapper for the closet Web Worker (singleton, reuses one worker thread)

let workerInstance = null;
let seq = 1;
const pending = new Map();

function getWorker() {
  if (!workerInstance) {
    workerInstance = new Worker(new URL('../worker/closetWorker.js', import.meta.url), {
      type: 'module',
    });
    workerInstance.onmessage = (e) => {
      const { id, ok, result, error } = e.data;
      const entry = pending.get(id);
      if (!entry) return;
      pending.delete(id);
      if (ok) entry.resolve(result);
      else entry.reject(new Error(error));
    };
    workerInstance.onerror = (err) => {
      for (const entry of pending.values()) {
        entry.reject(new Error(err.message || 'Worker error'));
      }
      pending.clear();
    };
  }
  return workerInstance;
}

export function runWorkerJob(type, payload) {
  const w = getWorker();
  const id = seq++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    w.postMessage({ id, type, payload });
  });
}
