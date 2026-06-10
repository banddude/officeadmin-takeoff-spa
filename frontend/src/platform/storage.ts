/**
 * Web storage drivers for projects and PDF files.
 *
 * Integrated mode (launched from OfficeAdmin Books with ?project=<id>):
 *   everything persists through the Books API, scoped to that Books project,
 *   so takeoffs sync across Mike's phone, laptop, and the office.
 *
 * Standalone web mode: IndexedDB so nothing is lost on reload.
 *
 * PDF file references are stored in PdfFile.path using a scheme prefix:
 *   books:<fileId>  – stored in Books (Cloudflare R2)
 *   idb:<fileId>    – stored in IndexedDB
 * Desktop Tauri keeps using plain filesystem paths.
 */

import type { Project } from '../types/store';
import { getBooksProjectId, isBooksIntegrated } from './env';

export interface ProjectIndexItem {
    id: string;
    name: string;
    updatedAt: string;
    createdAt: string;
}

export interface WebStorageDriver {
    readIndex(): Promise<ProjectIndexItem[]>;
    readProject(id: string): Promise<Project | null>;
    writeProject(project: Project): Promise<void>;
    /** Best-effort synchronous save for beforeunload/pagehide. Fires and forgets. */
    writeProjectSync?(project: Project): void;
    deleteProject(id: string): Promise<void>;
    /** Persist PDF bytes, returns the path token to store on PdfFile.path */
    saveFile(fileId: string, name: string, bytes: Uint8Array): Promise<string>;
    /** Resolve a path token created by saveFile back into bytes */
    loadFile(pathToken: string): Promise<Uint8Array>;
}

// ---------------------------------------------------------------------------
// Books API driver
// ---------------------------------------------------------------------------

class BooksApiError extends Error {
    status: number;
    constructor(status: number, message: string) {
        super(message);
        this.status = status;
    }
}

async function booksFetch(path: string, init?: RequestInit): Promise<Response> {
    const res = await fetch(path, { credentials: 'same-origin', ...init });
    if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new BooksApiError(res.status, `Books API ${res.status} on ${path}: ${body.slice(0, 200)}`);
    }
    return res;
}

class BooksDriver implements WebStorageDriver {
    private booksProjectId: string;

    constructor(booksProjectId: string) {
        this.booksProjectId = booksProjectId;
    }

    private base() {
        return `/api/v1/projects/${this.booksProjectId}/takeoff`;
    }

    async readIndex(): Promise<ProjectIndexItem[]> {
        const res = await booksFetch(this.base());
        const json = await res.json();
        return (json.workspaces ?? []) as ProjectIndexItem[];
    }

    async readProject(id: string): Promise<Project | null> {
        try {
            const res = await booksFetch(`${this.base()}/${id}`);
            const json = await res.json();
            return (json.workspace?.data ?? null) as Project | null;
        } catch (e) {
            if (e instanceof BooksApiError && e.status === 404) return null;
            throw e;
        }
    }

    async writeProject(project: Project): Promise<void> {
        await booksFetch(`${this.base()}/${project.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: project.name, data: project }),
        });
    }

    writeProjectSync(project: Project): void {
        // sendBeacon is fire-and-forget, survives page unload, and sends
        // with credentials (cookies) so the auth context is preserved.
        const payload = JSON.stringify({ name: project.name, data: project });
        navigator.sendBeacon(
            `${this.base()}/${project.id}`,
            new Blob([payload], { type: 'application/json' }),
        );
    }

    async deleteProject(id: string): Promise<void> {
        await booksFetch(`${this.base()}/${id}`, { method: 'DELETE' });
    }

    async saveFile(fileId: string, name: string, bytes: Uint8Array): Promise<string> {
        // 1. Ask Books for a presigned R2 PUT URL (registers the file row)
        const presignRes = await booksFetch(`${this.base()}/files`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ fileId, fileName: name, fileSize: bytes.byteLength }),
        });
        const { uploadUrl, file } = await presignRes.json();

        // 2. Upload the bytes straight to R2 (keeps big plan sets off the API)
        const putRes = await fetch(uploadUrl, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/pdf' },
            body: new Blob([bytes as BlobPart], { type: 'application/pdf' }),
        });
        if (!putRes.ok) {
            throw new Error(`Plan upload failed (${putRes.status})`);
        }

        return `books:${file?.id ?? fileId}`;
    }

    async loadFile(pathToken: string): Promise<Uint8Array> {
        const fileId = pathToken.replace(/^books:/, '');
        const res = await booksFetch(`${this.base()}/files/${fileId}`);
        const { downloadUrl } = await res.json();

        // Prefer direct R2 fetch; fall back to streaming through the API if
        // the bucket's CORS policy blocks reading the response.
        try {
            const direct = await fetch(downloadUrl);
            if (direct.ok) return new Uint8Array(await direct.arrayBuffer());
        } catch {
            // CORS or network failure; fall through to the proxy
        }
        const proxied = await booksFetch(`${this.base()}/files/${fileId}?raw=1`);
        return new Uint8Array(await proxied.arrayBuffer());
    }
}

// ---------------------------------------------------------------------------
// IndexedDB driver (standalone fallback)
// ---------------------------------------------------------------------------

const IDB_NAME = 'protakeoff';
const IDB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_FILES = 'files';

function openIdb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(IDB_NAME, IDB_VERSION);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(STORE_PROJECTS)) db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
            if (!db.objectStoreNames.contains(STORE_FILES)) db.createObjectStore(STORE_FILES, { keyPath: 'id' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

function idbRequest<T>(req: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

class IdbDriver implements WebStorageDriver {
    private dbPromise: Promise<IDBDatabase> | null = null;
    private settledDb: IDBDatabase | null = null;

    private db(): Promise<IDBDatabase> {
        if (!this.dbPromise) {
            this.dbPromise = openIdb();
            this.dbPromise.then(db => { this.settledDb = db; });
        }
        return this.dbPromise;
    }

    async readIndex(): Promise<ProjectIndexItem[]> {
        const db = await this.db();
        const all = await idbRequest(db.transaction(STORE_PROJECTS).objectStore(STORE_PROJECTS).getAll());
        return (all as Project[]).map((p) => ({
            id: p.id, name: p.name, updatedAt: p.updatedAt, createdAt: p.createdAt,
        })).sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    }

    async readProject(id: string): Promise<Project | null> {
        const db = await this.db();
        const result = await idbRequest(db.transaction(STORE_PROJECTS).objectStore(STORE_PROJECTS).get(id));
        return (result as Project | undefined) ?? null;
    }

    async writeProject(project: Project): Promise<void> {
        const db = await this.db();
        await idbRequest(db.transaction(STORE_PROJECTS, 'readwrite').objectStore(STORE_PROJECTS).put(project));
    }

    writeProjectSync(project: Project): void {
        // IndexedDB transactions created during pagehide still commit
        // as long as .put() is called synchronously in the same tick.
        if (this.settledDb) {
            try {
                const tx = this.settledDb.transaction(STORE_PROJECTS, 'readwrite');
                tx.objectStore(STORE_PROJECTS).put(project);
            } catch { /* best effort */ }
        }
    }

    async deleteProject(id: string): Promise<void> {
        const db = await this.db();
        await idbRequest(db.transaction(STORE_PROJECTS, 'readwrite').objectStore(STORE_PROJECTS).delete(id));
    }

    async saveFile(fileId: string, name: string, bytes: Uint8Array): Promise<string> {
        const db = await this.db();
        await idbRequest(
            db.transaction(STORE_FILES, 'readwrite').objectStore(STORE_FILES).put({ id: fileId, name, bytes })
        );
        return `idb:${fileId}`;
    }

    async loadFile(pathToken: string): Promise<Uint8Array> {
        const fileId = pathToken.replace(/^idb:/, '');
        const db = await this.db();
        const rec = await idbRequest(db.transaction(STORE_FILES).objectStore(STORE_FILES).get(fileId));
        if (!rec) throw new Error(`PDF file ${fileId} not found in local storage`);
        return (rec as { bytes: Uint8Array }).bytes;
    }
}

// ---------------------------------------------------------------------------

let driver: WebStorageDriver | null = null;

export function getWebStorage(): WebStorageDriver {
    if (!driver) {
        const booksProjectId = getBooksProjectId();
        driver = isBooksIntegrated() && booksProjectId
            ? new BooksDriver(booksProjectId)
            : new IdbDriver();
    }
    return driver;
}
