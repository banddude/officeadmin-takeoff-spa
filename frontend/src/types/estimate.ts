import type { Markup } from '../stores/useProjectStore';

export interface SubItem {
    name: string;
    quantity: number;
    unit: string;
    unitPrice: number;
    total: number;
}

export interface EstimateItem {
    id: string;
    markup: Markup;
    color: string;
    name: string;
    type: string;
    quantity: number;
    quantityDisplay: string;
    unit: string;
    unitPrice: number;
    itemTotal: number;
    subItemsTotal: number;
    grandTotal: number;
    group: string;
    hasSubItems: boolean;
    subItems: SubItem[];
    // Alternate scope (first-class). Undefined / null = base bid item.
    alternateName?: string;
    alternateType?: 'add' | 'deduct';
    isAlternate?: boolean;
}

/** One named alternate scope with all its items and the net dollar impact. */
export interface AlternateGroup {
    name: string;
    type: 'add' | 'deduct' | 'mixed';
    items: EstimateItem[];
    /** Sum of grandTotal for all items (may be negative for deducts) */
    total: number;
    /** True when ALL items are unit-rate (qty > 1 or unit === 'ea') and there is only one unique price */
    isUnitRate: boolean;
    unitRate?: number;
    unit?: string;
}

/**
 * Rollup of the full estimate split into base bid and per-alternate groups.
 * Used by EstimatesView and the quote export.
 */
export interface EstimateRollup {
    baseItems: EstimateItem[];
    baseBidTotal: number;
    alternates: AlternateGroup[];
    grandTotal: number;  // base + all "add" alternates (if all accepted) — informational only
}
