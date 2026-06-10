/**
 * Backend shim: one call surface that routes to the Tauri/Rust backend on
 * desktop and to the pdf.js engine + web storage in the browser.
 *
 * Desktop semantics are preserved exactly; web mode implements the same
 * contracts the slices already depend on.
 */

import { invoke } from '@tauri-apps/api/core';
import { IS_TAURI } from './env';
import * as pdfEngine from './pdfEngine';
import { getWebStorage } from './storage';

/** Open a PDF by its persisted path token. Returns page count. */
export async function openFile(id: string, path: string): Promise<number> {
    if (IS_TAURI) {
        return invoke<number>('open_file', { id, path });
    }
    if (pdfEngine.isOpen(id)) {
        // Already resident (e.g. just uploaded this session)
        const bytes = pdfEngine.getPdfBytes(id)!;
        return pdfEngine.openPdfFromData(id, bytes);
    }
    const bytes = await getWebStorage().loadFile(path);
    return pdfEngine.openPdfFromData(id, bytes);
}

/**
 * Web-only: open a brand new PDF from raw bytes and persist it.
 * Returns the page count and the path token to store on PdfFile.path.
 */
export async function openFileFromBytes(id: string, name: string, bytes: Uint8Array): Promise<{ pageCount: number; pathToken: string }> {
    const pageCount = await pdfEngine.openPdfFromData(id, bytes, name);
    // pdf.js transfers the input buffer to its worker (detaching `bytes`),
    // so persist from the engine's retained copy.
    const kept = pdfEngine.getPdfBytes(id);
    if (!kept) throw new Error('PDF bytes unavailable after open');
    const pathToken = await getWebStorage().saveFile(id, name, kept);
    return { pageCount, pathToken };
}

export async function generatePageThumbnail(id: string, pageNumber: number): Promise<string> {
    if (IS_TAURI) {
        return invoke<string>('generate_page_thumbnail', { id, pageNumber });
    }
    return pdfEngine.renderThumbnailBase64(id, pageNumber);
}

export interface IngestionResultLike {
    doc_id: string;
}

/** Text ingestion. On the web text extraction is on-demand, so this is a fast no-op. */
export async function ingestFile(id: string, path: string): Promise<IngestionResultLike> {
    if (IS_TAURI) {
        return invoke<IngestionResultLike>('ingest_file', { id, path });
    }
    return { doc_id: id };
}

export interface IndexSearchResultLike {
    doc_id: string;
    matches: string[];
}

export async function searchIndex(docId: string, query: string): Promise<IndexSearchResultLike> {
    if (IS_TAURI) {
        return invoke<IndexSearchResultLike>('search_index', { docId, query });
    }
    const pages = await pdfEngine.searchDocumentText(docId, query);
    return {
        doc_id: docId,
        matches: pages.flatMap((p) => p.snippets.map((s) => `p.${p.page_idx + 1}: ${s}`)),
    };
}

export interface PageSearchResultLike {
    page_idx: number;
    hits: unknown[];
}

export async function searchDocument(id: string, query: string): Promise<PageSearchResultLike[]> {
    if (IS_TAURI) {
        return invoke<PageSearchResultLike[]>('search_document', { id, query });
    }
    // Web: page-level matches without quad coordinates (no canvas highlights).
    const pages = await pdfEngine.searchDocumentText(id, query);
    return pages.map((p) => ({ page_idx: p.page_idx, hits: p.snippets.map((s) => ({ snippet: s })) }));
}

export async function searchPage(id: string, pageIdx: number, query: string): Promise<unknown[]> {
    if (IS_TAURI) {
        return invoke<unknown[]>('search_page', { id, pageIdx, query });
    }
    const text = await pdfEngine.extractPageText(id, pageIdx);
    return text.toLowerCase().includes(query.toLowerCase()) ? [{ snippet: query }] : [];
}

/** Desktop-only .ptf file operations. Web persistence is automatic. */
export async function saveProjectFile(path: string, data: string): Promise<void> {
    if (!IS_TAURI) return;
    await invoke('save_project_file', { path, data });
}

export async function loadProjectFile(path: string): Promise<string> {
    if (!IS_TAURI) throw new Error('Project files are desktop-only');
    return invoke<string>('load_project_file', { path });
}
