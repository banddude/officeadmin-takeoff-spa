/**
 * PDF file picker that works in both shells:
 * - Tauri: native open dialog, returns filesystem paths.
 * - Web: hidden <input type="file">, returns File objects (works in iOS Safari,
 *   including picking from the Files app or iCloud Drive).
 */

import { open as openFileDialog } from '@tauri-apps/plugin-dialog';
import { IS_TAURI } from './env';

export type PickedPdf =
    | { kind: 'path'; name: string; path: string }
    | { kind: 'file'; name: string; file: File };

/** The display string and dedupe key for a picked file. */
export function pickedKey(p: PickedPdf): string {
    return p.kind === 'path' ? p.path : p.name;
}

/** Convert picked files into the shape uploadPdfs() expects. */
export function pickedToUpload(p: PickedPdf): File | { path: string; name: string } {
    return p.kind === 'file' ? p.file : { path: p.path, name: p.name };
}

export async function pickPdfFiles(): Promise<PickedPdf[]> {
    if (IS_TAURI) {
        const selected = await openFileDialog({
            multiple: true,
            filters: [{ name: 'PDF', extensions: ['pdf'] }]
        });
        if (!selected) return [];
        const paths = Array.isArray(selected) ? selected : [selected];
        return paths.map((path) => ({
            kind: 'path' as const,
            path,
            name: path.split(/[\\/]/).pop() || 'document.pdf'
        }));
    }

    return new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.multiple = true;
        input.accept = 'application/pdf,.pdf';
        input.style.display = 'none';
        document.body.appendChild(input);

        const finish = (files: PickedPdf[]) => {
            input.remove();
            resolve(files);
        };

        input.onchange = () => {
            const files = Array.from(input.files ?? []).map((file) => ({
                kind: 'file' as const,
                file,
                name: file.name
            }));
            finish(files);
        };
        // iOS Safari doesn't reliably fire 'cancel'; resolve empty if it does.
        input.addEventListener('cancel', () => finish([]));
        input.click();
    });
}
