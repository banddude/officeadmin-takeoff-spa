/**
 * Browser-side PDF engine backed by pdf.js.
 *
 * Mirrors what the Tauri/Rust MuPDF backend provides on desktop:
 * open a document by id, rasterize pages at a zoom level, generate
 * thumbnails, and extract/search page text.
 */

import type { PDFDocumentProxy } from 'pdfjs-dist';

interface OpenDoc {
    doc: PDFDocumentProxy;
    bytes: Uint8Array;
    name: string;
}

const docs = new Map<string, OpenDoc>();

let pdfjsPromise: Promise<typeof import('pdfjs-dist')> | null = null;

async function pdfjs() {
    if (!pdfjsPromise) {
        pdfjsPromise = import('pdfjs-dist').then((lib) => {
            lib.GlobalWorkerOptions.workerSrc = new URL(
                'pdfjs-dist/build/pdf.worker.min.mjs',
                import.meta.url
            ).toString();
            return lib;
        });
    }
    return pdfjsPromise;
}

export async function openPdfFromData(id: string, data: ArrayBuffer | Uint8Array, name = 'document.pdf'): Promise<number> {
    const lib = await pdfjs();
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    // pdf.js transfers the buffer to its worker, so keep our own copy for re-reads/uploads
    const keep = bytes.slice();
    const doc = await lib.getDocument({ data: bytes }).promise;
    docs.set(id, { doc, bytes: keep, name });
    return doc.numPages;
}

export function isOpen(id: string): boolean {
    return docs.has(id);
}

export function getPdfBytes(id: string): Uint8Array | null {
    return docs.get(id)?.bytes ?? null;
}

export function closePdf(id: string): void {
    const entry = docs.get(id);
    if (entry) {
        entry.doc.destroy().catch(() => undefined);
        docs.delete(id);
    }
}

/**
 * Rasterize a page (0-based index) at the given zoom (1.0 = 72 dpi).
 * Caps the output so giant E-sheets don't blow past iOS Safari canvas limits.
 */
export async function renderPageToCanvas(id: string, pageIndex: number, zoom: number): Promise<HTMLCanvasElement> {
    const entry = docs.get(id);
    if (!entry) throw new Error(`PDF ${id} is not open`);

    const page = await entry.doc.getPage(pageIndex + 1); // pdf.js is 1-based
    let viewport = page.getViewport({ scale: zoom });

    // iOS Safari rejects canvases over ~16M pixels. Stay safely below.
    const MAX_PIXELS = 12_000_000;
    const pixels = viewport.width * viewport.height;
    if (pixels > MAX_PIXELS) {
        const shrink = Math.sqrt(MAX_PIXELS / pixels);
        viewport = page.getViewport({ scale: zoom * shrink });
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext('2d', { alpha: false })!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    return canvas;
}

export interface DisplayRender {
    canvas: HTMLCanvasElement;
    /** Page dimensions at the requested zoom, BEFORE any canvas-size capping. */
    logicalWidth: number;
    logicalHeight: number;
}

/**
 * Render a page for canvas display. If the raster had to be capped for
 * Safari limits, logicalWidth/Height still reflect the requested zoom so
 * callers can scale the sprite up and keep markup coordinates identical
 * to the desktop app.
 */
export async function renderPageForDisplay(id: string, pageIndex: number, zoom: number): Promise<DisplayRender> {
    const entry = docs.get(id);
    if (!entry) throw new Error(`PDF ${id} is not open`);
    const page = await entry.doc.getPage(pageIndex + 1);
    const intended = page.getViewport({ scale: zoom });
    const canvas = await renderPageToCanvas(id, pageIndex, zoom);
    return { canvas, logicalWidth: intended.width, logicalHeight: intended.height };
}

/** Base64 PNG thumbnail, matching the desktop backend's 0.15-zoom thumbnails. */
export async function renderThumbnailBase64(id: string, pageIndex: number): Promise<string> {
    const canvas = await renderPageToCanvas(id, pageIndex, 0.15);
    const dataUrl = canvas.toDataURL('image/png');
    return dataUrl.slice('data:image/png;base64,'.length);
}

export async function extractPageText(id: string, pageIndex: number): Promise<string> {
    const entry = docs.get(id);
    if (!entry) throw new Error(`PDF ${id} is not open`);
    const page = await entry.doc.getPage(pageIndex + 1);
    const content = await page.getTextContent();
    return content.items.map((it) => ('str' in it ? it.str : '')).join(' ');
}

export interface WebPageSearchResult {
    page_idx: number;
    snippets: string[];
}

/** Case-insensitive substring search across all pages, snippet context like the desktop index search. */
export async function searchDocumentText(id: string, query: string): Promise<WebPageSearchResult[]> {
    const entry = docs.get(id);
    if (!entry || !query.trim()) return [];

    const q = query.toLowerCase();
    const results: WebPageSearchResult[] = [];

    for (let i = 0; i < entry.doc.numPages; i++) {
        const text = await extractPageText(id, i);
        const lower = text.toLowerCase();
        const snippets: string[] = [];
        let from = 0;
        while (snippets.length < 10) {
            const at = lower.indexOf(q, from);
            if (at === -1) break;
            const start = Math.max(0, at - 30);
            const end = Math.min(text.length, at + q.length + 30);
            snippets.push(`${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`);
            from = at + q.length;
        }
        if (snippets.length > 0) results.push({ page_idx: i, snippets });
    }
    return results;
}
