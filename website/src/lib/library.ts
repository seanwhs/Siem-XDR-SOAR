/**
 * Dynamic Content Library — files persisted in IndexedDB (client-side only),
 * with a JSON manifest you can export and re-import on any machine.
 */
const DB_NAME = "triad-library";
const STORE = "items";

export type LibraryKind = "book" | "doc" | "comic" | "video" | "slide" | "guide" | "story";

export interface LibraryItem {
  id: string;
  title: string;
  kind: LibraryKind;
  description: string;
  mime: string;
  size: number;
  addedAt: string;
  blob: Blob;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(mode: IDBTransactionMode): Promise<IDBObjectStore> {
  const db = await openDb();
  return db.transaction(STORE, mode).objectStore(STORE);
}

export async function listItems(): Promise<LibraryItem[]> {
  const store = await tx("readonly");
  return new Promise((resolve, reject) => {
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as LibraryItem[]).sort((a, b) => b.addedAt.localeCompare(a.addedAt)));
    req.onerror = () => reject(req.error);
  });
}

export async function addItem(item: Omit<LibraryItem, "id" | "addedAt"> & { addedAt?: string }): Promise<LibraryItem> {
  const full: LibraryItem = {
    ...item,
    addedAt: item.addedAt ?? new Date().toISOString(),
    id: `item-${Date.now()}-${Math.floor(Math.random() * 1e6).toString(16)}`,
  };
  const store = await tx("readwrite");
  return new Promise((resolve, reject) => {
    const req = store.put(full);
    req.onsuccess = () => resolve(full);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteItem(id: string): Promise<void> {
  const store = await tx("readwrite");
  return new Promise((resolve, reject) => {
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

/** Manifest-only export (titles, kinds, metadata — no file payloads). */
export interface LibraryManifestEntry {
  id: string;
  title: string;
  kind: LibraryKind;
  description: string;
  mime: string;
  size: number;
  addedAt: string;
}

export async function exportManifest(): Promise<string> {
  const items = await listItems();
  const manifest = {
    app: "triad-library",
    version: 1,
    exportedAt: new Date().toISOString(),
    items: items.map(({ blob: _blob, ...meta }) => meta as LibraryManifestEntry),
  };
  return JSON.stringify(manifest, null, 2);
}

/** Full export including base64 payloads for small items (< 4 MB each). */
export async function exportManifestWithContent(): Promise<string> {
  const items = await listItems();
  const entries = [];
  for (const { blob, ...meta } of items) {
    const entry: Record<string, unknown> = { ...meta };
    if (blob.size <= 4 * 1024 * 1024) {
      entry.contentBase64 = await blobToBase64(blob);
    } else {
      entry.contentOmitted = true;
    }
    entries.push(entry);
  }
  return JSON.stringify({ app: "triad-library", version: 1, exportedAt: new Date().toISOString(), items: entries }, null, 2);
}

export async function importManifest(json: string): Promise<{ restored: number; skipped: number }> {
  const parsed = JSON.parse(json) as { app?: string; items?: Array<Record<string, unknown>> };
  if (!parsed || parsed.app !== "triad-library" || !Array.isArray(parsed.items)) {
    throw new Error("Not a Triad library export");
  }
  let restored = 0;
  let skipped = 0;
  for (const entry of parsed.items) {
    if (typeof entry.contentBase64 === "string") {
      const blob = base64ToBlob(entry.contentBase64 as string, String(entry.mime ?? "application/octet-stream"));
      await addItem({
        title: String(entry.title ?? "Untitled"),
        kind: (entry.kind as LibraryKind) ?? "doc",
        description: String(entry.description ?? ""),
        mime: String(entry.mime ?? blob.type),
        size: Number(entry.size ?? blob.size),
        addedAt: String(entry.addedAt ?? new Date().toISOString()),
        blob,
      });
      restored += 1;
    } else {
      skipped += 1;
    }
  }
  return { restored, skipped };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function base64ToBlob(dataUrl: string, mime: string): Blob {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const bytes = atob(base64);
  const arr = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

export const KIND_LABELS: Record<LibraryKind, string> = {
  book: "Book",
  doc: "Document",
  comic: "Comic",
  video: "Video",
  slide: "Slides",
  guide: "Guide",
  story: "Story",
};
