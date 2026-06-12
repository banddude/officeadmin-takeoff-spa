/**
 * Lightweight count + total-value summary of a page's takeoff markups.
 *
 * Mirrors the row math in MarkupListPanel's data memo (same type filters,
 * same quantity/formula/cost rules) so the mobile chip and the table always
 * agree. Keep the two in sync if the table's processing changes.
 */
import { type Markup, type ItemVariable } from '../stores/useProjectStore';
import { evaluateFormula } from './formulas';
import { convertArea, convertLinear } from './units';

export interface TakeoffSummary {
    count: number;
    totalCost: number;
}

const resolveVariables = (vars?: ItemVariable[]): Record<string, number> => {
    if (!vars) return {};
    return vars.reduce((acc, v) => ({ ...acc, [v.name]: v.value }), {});
};

export function summarizeTakeoff(markups: Markup[], pixelsPerFoot: number): TakeoffSummary {
    let count = 0;
    let totalCost = 0;

    for (const m of markups) {
        if (m.type === 'legend' || m.type === 'ruler' || m.type === 'note' || m.type === 'draw' || m.type === 'highlight') continue;
        if (m.paths.length === 0 || !m.paths.some(p => p.length > 0)) continue;

        count++;

        const props = m.properties as {
            value?: number;
            unit?: string;
            count?: number;
            formula?: string;
            variables?: ItemVariable[];
            unitCost?: number;
        };

        let scaleVal = 0;
        if (m.type === 'area' && typeof props.value === 'number') {
            scaleVal = convertArea(Math.abs(props.value), props.unit as Parameters<typeof convertArea>[1], pixelsPerFoot);
        } else if ((m.type === 'linear' || m.type === 'segment') && typeof props.value === 'number') {
            scaleVal = convertLinear(props.value, props.unit as Parameters<typeof convertLinear>[1], pixelsPerFoot);
        } else if (m.type === 'count') {
            scaleVal = props.count || 0;
        }

        let formulaVal: number | null = null;
        if (props.formula) {
            try {
                const context = { ...resolveVariables(props.variables), qty: scaleVal, Qty: scaleVal };
                const result = evaluateFormula(props.formula, context);
                if (result !== null) formulaVal = result;
            } catch { /* ignore */ }
        }

        const quantityForCost = formulaVal !== null ? formulaVal : scaleVal;
        totalCost += quantityForCost * (props.unitCost || 0);
    }

    return { count, totalCost };
}
