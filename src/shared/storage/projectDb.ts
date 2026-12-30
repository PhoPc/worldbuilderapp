import type { ProjectType } from '../types/app';

const DB_NAME = 'worldbuilder-projects-v1';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_AUTOSAVES = 'autosaves';

export interface SavedProjectRecord {
  id: string;
  projectType: ProjectType;
  name: string;
  blob: Blob;
  updatedAt: string;
  width?: number;
  height?: number;
  fileName?: string;
  fileHandle?: FileSystemFileHandle;
}

export interface AutoSaveRecord {
  projectType: ProjectType;
  projectId: string;
  name: string;
  blob: Blob;
  savedAt: string;
  width?: number;
  height?: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openProjectDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_AUTOSAVES)) {
        db.createObjectStore(STORE_AUTOSAVES, { keyPath: 'projectType' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('Failed to open IndexedDB'));
    };
  });
  return dbPromise;
}

function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openProjectDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = executor(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
      }),
  );
}

export async function putSavedProject(record: SavedProjectRecord): Promise<void> {
  try {
    await runTx(STORE_PROJECTS, 'readwrite', (store) => store.put(record));
  } catch {
    // Handle cloning may fail in certain browsers; retry without fileHandle
    const safeRecord: SavedProjectRecord = { ...record };
    delete safeRecord.fileHandle;
    await runTx(STORE_PROJECTS, 'readwrite', (store) => store.put(safeRecord));
  }
}

export async function getSavedProject(id: string): Promise<SavedProjectRecord | null> {
  try {
    const res = await runTx<SavedProjectRecord | undefined>(STORE_PROJECTS, 'readonly', (store) =>
      store.get(id),
    );
    return res ?? null;
  } catch {
    return null;
  }
}

export async function deleteSavedProject(id: string): Promise<void> {
  try {
    await runTx(STORE_PROJECTS, 'readwrite', (store) => store.delete(id));
  } catch {
    // Ignore storage cleanup errors
  }
}

export async function putAutoSaveDraft(record: AutoSaveRecord): Promise<void> {
  try {
    await runTx(STORE_AUTOSAVES, 'readwrite', (store) => store.put(record));
  } catch {
    // Ignore quota errors on background auto-save
  }
}

export async function getAutoSaveDraft(projectType: ProjectType): Promise<AutoSaveRecord | null> {
  try {
    const res = await runTx<AutoSaveRecord | undefined>(STORE_AUTOSAVES, 'readonly', (store) =>
      store.get(projectType),
    );
    return res ?? null;
  } catch {
    return null;
  }
}

export async function clearAutoSaveDraft(projectType: ProjectType): Promise<void> {
  try {
    await runTx(STORE_AUTOSAVES, 'readwrite', (store) => store.delete(projectType));
  } catch {
    // Ignore cleanup errors
  }
}
