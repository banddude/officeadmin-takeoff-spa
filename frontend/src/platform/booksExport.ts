/**
 * Push takeoff quantities into OfficeAdmin Books as a draft quote.
 * Only available in integrated web mode (launched from a Books project).
 *
 * The export separates base-bid items from alternate items:
 *   - Base bid items are exported as normal quote lines.
 *   - Alternate items are grouped under "ALTERNATES" lines with their
 *     alternate name as the group prefix, matching the QB estimate format.
 */

import type { EstimateItem, EstimateRollup } from '../types/estimate';
import { getBooksProjectId, isBooksIntegrated } from './env';

export interface BooksQuoteResult {
    quoteNumber: string;
    /** Path on books.officeadmin.io to the draft quote */
    url: string;
}

export function canExportToBooks(): boolean {
    return isBooksIntegrated();
}

/** Build quote lines from a flat EstimateItem list (legacy path for callers that pass all items). */
function itemsToLines(items: EstimateItem[]) {
    return items.flatMap((item) => {
        const main = {
            description: item.name || 'Takeoff item',
            quantity: item.quantity,
            unitPriceDollars: item.unitPrice || 0,
            group: item.group || null,
            unit: item.unit || null,
        };
        const subs = item.subItems.map((sub) => ({
            description: `${item.name || 'Takeoff item'} – ${sub.name}`,
            quantity: sub.quantity,
            unitPriceDollars: sub.unitPrice || 0,
            group: item.group || null,
            unit: sub.unit || null,
        }));
        return [main, ...subs];
    }).filter((l) => l.quantity > 0);
}

/**
 * Export using a full EstimateRollup so base bid and alternates are
 * correctly separated in the draft quote.
 */
export async function exportRollupToBooks(
    rollup: EstimateRollup,
    workspaceName: string
): Promise<BooksQuoteResult> {
    const booksProjectId = getBooksProjectId();
    if (!booksProjectId) throw new Error('Not connected to a Books project');

    // Base bid lines (only non-zero quantities)
    const baseLines = itemsToLines(rollup.baseItems);

    // Alternate lines — group name = alternate label with (Deduct) suffix
    const altLines = rollup.alternates.flatMap((alt) => {
        const groupLabel = `ALTERNATES — ${alt.name}${alt.type === 'deduct' ? ' (Deduct)' : ''}`;
        return itemsToLines(alt.items.map((i) => ({ ...i, group: groupLabel })));
    });

    const lines = [...baseLines, ...altLines];

    if (lines.length === 0) {
        throw new Error('No takeoff quantities to export yet');
    }

    const res = await fetch(`/api/v1/projects/${booksProjectId}/takeoff/export-quote`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceName, lines }),
    });

    if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Export failed (${res.status})`);
    }

    const json = await res.json();
    return { quoteNumber: json.quote?.quoteNumber ?? '', url: json.url ?? '' };
}

/** Legacy flat export — kept for backward compatibility. */
export async function exportEstimatesToBooks(
    items: EstimateItem[],
    workspaceName: string
): Promise<BooksQuoteResult> {
    const booksProjectId = getBooksProjectId();
    if (!booksProjectId) throw new Error('Not connected to a Books project');

    const lines = itemsToLines(items);

    if (lines.length === 0) {
        throw new Error('No takeoff quantities to export yet');
    }

    const res = await fetch(`/api/v1/projects/${booksProjectId}/takeoff/export-quote`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceName, lines }),
    });

    if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Export failed (${res.status})`);
    }

    const json = await res.json();
    return { quoteNumber: json.quote?.quoteNumber ?? '', url: json.url ?? '' };
}
