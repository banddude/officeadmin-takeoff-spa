/**
 * Platform environment detection.
 *
 * The app runs in two shells:
 * - Tauri desktop (original ProTakeoff): Rust backend renders PDFs, fs persistence.
 * - Plain browser (web port): pdf.js rendering, Books API or IndexedDB persistence.
 */

export const IS_TAURI =
    typeof window !== 'undefined' &&
    ('__TAURI_INTERNALS__' in window || '__TAURI__' in window);

export const IS_WEB = !IS_TAURI;

/** Coarse touch-device check (iPhone/iPad/Android). */
export const IS_TOUCH_DEVICE =
    typeof window !== 'undefined' &&
    (navigator.maxTouchPoints > 0 || 'ontouchstart' in window);

/** Phone-sized viewport (e.g. iPhone portrait). Evaluated at call time. */
export function isSmallScreen(): boolean {
    return typeof window !== 'undefined' && window.matchMedia('(max-width: 768px)').matches;
}

import { useState, useEffect } from 'react';

/** React hook — true when viewport width <= 768 px. Re-evaluates on resize / rotation. */
export function useIsSmallScreen(): boolean {
    const [small, setSmall] = useState(() => isSmallScreen());
    useEffect(() => {
        const mq = window.matchMedia('(max-width: 768px)');
        const handler = (e: MediaQueryListEvent) => setSmall(e.matches);
        mq.addEventListener('change', handler);
        return () => mq.removeEventListener('change', handler);
    }, []);
    return small;
}

const BOOKS_PROJECT_KEY = 'protakeoff.booksProjectId';

/**
 * When launched from OfficeAdmin Books (books.officeadmin.io) the URL carries
 * ?project=<booksProjectId>. We remember it for the session so in-app
 * navigation doesn't lose the link.
 */
export function getBooksProjectId(): string | null {
    if (typeof window === 'undefined') return null;
    const fromUrl = new URLSearchParams(window.location.search).get('project');
    if (fromUrl) {
        try { sessionStorage.setItem(BOOKS_PROJECT_KEY, fromUrl); } catch { /* private mode */ }
        return fromUrl;
    }
    try { return sessionStorage.getItem(BOOKS_PROJECT_KEY); } catch { return null; }
}

/** True when the web app should persist through the Books API. */
export function isBooksIntegrated(): boolean {
    return IS_WEB && getBooksProjectId() !== null;
}
