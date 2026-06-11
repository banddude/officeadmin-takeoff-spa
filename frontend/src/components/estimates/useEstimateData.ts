import { useMemo } from 'react';
import { useProjectStore, type ItemVariable } from '../../stores/useProjectStore';
import { convertLinear, convertArea } from '../../utils/units';
import { evaluateFormula, slugifyVariableName } from '../../utils/formulas';
import { type EstimateItem, type SubItem, type EstimateRollup, type AlternateGroup } from '../../types/estimate';

const resolveVariables = (vars?: ItemVariable[]): Record<string, number> => {
    if (!vars) return {};
    return vars.reduce((acc, v) => ({ ...acc, [v.name]: v.value }), {});
};

// ---------------------------------------------------------------------------
// Legacy ALTERNATES group auto-detection (Phase E)
// Existing workspaces that put alternate items into a group literally named
// "ALTERNATES" (or prefixed "ALT ...") get first-class alternate info
// inferred from the item name when the explicit `alternate` field is absent.
// Pattern: leading "01 - ", "02 - ", "Alt 01 ", etc.
// ---------------------------------------------------------------------------

const ALT_GROUP_RE = /^(alternates?|alt\b)/i;
const ALT_NUM_RE = /^(?:alt\s*)?(\d{1,2})\s*[-–—]\s*/i;

function inferAlternateFromLegacy(
    groupName: string,
    itemName: string,
): { alternateName: string; alternateType: 'add' | 'deduct' } | null {
    if (!ALT_GROUP_RE.test(groupName.trim())) return null;

    const numMatch = ALT_NUM_RE.exec(itemName);
    const num = numMatch ? numMatch[1].padStart(2, '0') : '??';
    const remainder = numMatch ? itemName.slice(numMatch[0].length) : itemName;
    const isDeduct = /deduct/i.test(itemName);
    const alternateName = `Alt ${num} — ${remainder.trim()}`;

    return { alternateName, alternateType: isDeduct ? 'deduct' : 'add' };
}

export function useEstimateData(): EstimateItem[] {
    const currentProject = useProjectStore(state => state.currentProject);
    const getPageScale = useProjectStore(state => state.getPageScale);

    return useMemo<EstimateItem[]>(() => {
        if (!currentProject) return [];

        const allMarkups = Object.values(currentProject.markups)
            .flat()
            .filter(m =>
                m.type !== 'legend' &&
                m.type !== 'ruler' &&
                m.type !== 'note' &&
                m.type !== 'draw' &&
                m.type !== 'highlight'
            )
            .filter(m => m.paths.length > 0 && m.paths.some(p => p.length > 0));

        return allMarkups.map(markup => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const props = markup.properties as any;
            const pageScale = getPageScale(markup.pageId);
            const ppf = pageScale.pixelsPerFoot;

            let quantity = 0;
            let unit = props.unit || '';

            if (markup.type === 'area' && typeof props.value === 'number') {
                quantity = convertArea(Math.abs(props.value), props.unit, ppf);
            } else if ((markup.type === 'linear' || markup.type === 'segment') && typeof props.value === 'number') {
                quantity = convertLinear(props.value, props.unit, ppf);
            } else if (markup.type === 'count') {
                quantity = props.count || 0;
                unit = 'ea';
            }

            let displayQty = quantity;
            if (props.formula) {
                try {
                    const context = { ...resolveVariables(props.variables), qty: quantity, Qty: quantity };
                    const res = evaluateFormula(props.formula, context);
                    if (res !== null) displayQty = res;
                } catch { /* ignore */ }
            }

            const itemTotal = displayQty * (props.unitCost || 0);

            // Sub-items
            const subItems: SubItem[] = [];
            let subItemsTotal = 0;
            const subResultsContext: Record<string, number> = {};

            if (props.subItems && Array.isArray(props.subItems)) {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                props.subItems.forEach((sub: any) => {
                    let subQty = 0;
                    try {
                        const subContext = {
                            ...resolveVariables(props.variables),
                            ...subResultsContext,
                            qty: quantity,
                            Qty: quantity
                        };
                        const subRes = evaluateFormula(sub.quantityFormula, subContext);
                        if (subRes !== null) {
                            subQty = subRes;
                            subResultsContext[sub.name] = subQty;
                            const slug = slugifyVariableName(sub.name);
                            if (slug !== sub.name) {
                                subResultsContext[slug] = subQty;
                            }
                        }
                    } catch { /* ignore */ }
                    const subTotal = subQty * (sub.unitPrice || 0);
                    subItemsTotal += subTotal;
                    subItems.push({
                        name: sub.name,
                        quantity: subQty,
                        unit: sub.unit || '',
                        unitPrice: sub.unitPrice || 0,
                        total: subTotal,
                    });
                });
            }

            const grandTotal = itemTotal + subItemsTotal;

            // Resolve alternate info: explicit field first, then legacy detection
            let alternateName: string | undefined;
            let alternateType: 'add' | 'deduct' | undefined;
            let isAlternate: boolean | undefined;

            if (props.alternate?.isAlternate) {
                isAlternate = true;
                alternateName = props.alternate.name;
                alternateType = props.alternate.type;
            } else if (markup.type === 'count') {
                // Phase E: legacy ALTERNATES group auto-detection
                const legacy = inferAlternateFromLegacy(
                    props.group || '',
                    props.name || '',
                );
                if (legacy) {
                    isAlternate = true;
                    alternateName = legacy.alternateName;
                    alternateType = legacy.alternateType;
                }
            }

            return {
                id: markup.id,
                markup,
                color: props.color || '#000',
                name: props.name || markup.type,
                type: markup.type,
                quantity: displayQty,
                quantityDisplay: `${displayQty.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${unit}`,
                unit,
                unitPrice: props.unitCost || (grandTotal > 0 && displayQty > 0 ? grandTotal / displayQty : 0),
                itemTotal,
                subItemsTotal,
                grandTotal: grandTotal,
                group: props.group || 'Ungrouped',
                hasSubItems: subItems.length > 0,
                subItems,
                isAlternate,
                alternateName,
                alternateType,
            };
        });
    }, [currentProject, getPageScale]);
}

// ---------------------------------------------------------------------------
// useEstimateRollup — splits estimate items into base bid + alternate groups
// ---------------------------------------------------------------------------

export function useEstimateRollup(): EstimateRollup {
    const items = useEstimateData();

    return useMemo<EstimateRollup>(() => {
        const baseItems = items.filter((i) => !i.isAlternate);
        const altItems  = items.filter((i) => i.isAlternate && i.alternateName);

        // Group by alternateName
        const altMap = new Map<string, EstimateItem[]>();
        for (const item of altItems) {
            const key = item.alternateName!;
            if (!altMap.has(key)) altMap.set(key, []);
            altMap.get(key)!.push(item);
        }

        const alternates: AlternateGroup[] = Array.from(altMap.entries()).map(
            ([name, groupItems]) => {
                const total = groupItems.reduce((s, i) => {
                    const sign = i.alternateType === 'deduct' ? -1 : 1;
                    return s + sign * i.grandTotal;
                }, 0);

                const types = new Set(groupItems.map((i) => i.alternateType ?? 'add'));
                const type: AlternateGroup['type'] =
                    types.size > 1 ? 'mixed' : (types.values().next().value as 'add' | 'deduct');

                // Unit-rate detection: single unique unit price across all items
                const prices = new Set(groupItems.map((i) => i.unitPrice));
                const units  = new Set(groupItems.map((i) => i.unit));
                const isUnitRate = prices.size === 1 && units.size === 1;

                return {
                    name,
                    type,
                    items: groupItems,
                    total,
                    isUnitRate,
                    unitRate: isUnitRate ? [...prices][0] : undefined,
                    unit: isUnitRate ? [...units][0] : undefined,
                };
            }
        );

        const baseBidTotal = baseItems.reduce((s, i) => s + i.grandTotal, 0);
        const grandTotal =
            baseBidTotal +
            alternates
                .filter((a) => a.type === 'add')
                .reduce((s, a) => s + a.total, 0);

        return { baseItems, baseBidTotal, alternates, grandTotal };
    }, [items]);
}
