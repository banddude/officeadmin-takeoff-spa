/**
 * Push takeoff quantities into OfficeAdmin Books as a draft quote.
 * Only available in integrated web mode (launched from a Books project).
 */

import type { EstimateItem } from '../types/estimate';
import { getBooksProjectId, isBooksIntegrated } from './env';

export interface BooksQuoteResult {
    quoteNumber: string;
    /** Path on books.officeadmin.io to the draft quote */
    url: string;
}

export function canExportToBooks(): boolean {
    return isBooksIntegrated();
}

export async function exportEstimatesToBooks(
    items: EstimateItem[],
    workspaceName: string
): Promise<BooksQuoteResult> {
    const booksProjectId = getBooksProjectId();
    if (!booksProjectId) throw new Error('Not connected to a Books project');

    const lines = items.flatMap((item) => {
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
