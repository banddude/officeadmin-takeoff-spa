import type { ItemTemplate, ToolType, MeasurementProperties } from '../stores/useProjectStore';

// Extended template type with source and category metadata
export interface ExtendedTemplate extends ItemTemplate {
    source: 'bundled' | 'remote';
    category: string;
}

/**
 * Load bundled templates from the public JSON file
 */
export async function loadBundledTemplates(): Promise<ExtendedTemplate[]> {
    try {
        const response = await fetch(`${import.meta.env.BASE_URL}example_templates.json`);
        if (!response.ok) {
            console.warn('Failed to load bundled templates:', response.statusText);
            return [];
        }
        const data = await response.json();

        const templates: ItemTemplate[] = data.templates || [];

        return templates.map(t => ({
            ...t,
            source: 'bundled' as const,
            category: (t.properties as MeasurementProperties)?.group || 'General',
        }));
    } catch (error) {
        console.error('Error loading bundled templates:', error);
        return [];
    }
}

/**
 * Get all templates (bundled only, no remote fetch in offline authless build)
 */
export async function getAllTemplates(): Promise<ExtendedTemplate[]> {
    return loadBundledTemplates();
}

/**
 * Get unique categories from a list of templates
 */
export function getTemplateCategories(templates: ExtendedTemplate[]): string[] {
    const categories = new Set<string>();
    for (const t of templates) {
        if (t.category) {
            categories.add(t.category);
        }
    }
    return ['All', ...Array.from(categories).sort()];
}

/**
 * Filter templates by category
 */
export function filterTemplatesByCategory(
    templates: ExtendedTemplate[],
    category: string
): ExtendedTemplate[] {
    if (category === 'All') {
        return templates;
    }
    return templates.filter(t => t.category === category);
}

/**
 * Filter templates by tool type
 */
export function filterTemplatesByToolType(
    templates: ExtendedTemplate[],
    toolType: ToolType | 'all'
): ExtendedTemplate[] {
    if (toolType === 'all') {
        return templates;
    }
    return templates.filter(t => t.toolType === toolType);
}
