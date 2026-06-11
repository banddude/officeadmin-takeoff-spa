/**
 * Client-side service for the Books takeoff-template API.
 * Only active when the app is running in Books-integrated mode
 * (isBooksIntegrated() === true). In standalone/offline mode all calls
 * resolve to empty arrays / no-ops so the UI degrades gracefully.
 */

import { getBooksProjectId, isBooksIntegrated } from './env';

// ------------------------------------------------------------------
// Types (mirrors Books API response shapes)
// ------------------------------------------------------------------

export interface TakeoffTemplateSummary {
    id: string;
    name: string;
    description: string | null;
    contactId: string | null;
    isDefault: boolean;
    sectionCount: number;
    createdAt: string;
    updatedAt: string;
}

export interface TemplateItem {
    id: string;
    name: string;
    qbItemName: string | null;
    group: string;
    shape: string;
    color: string;
    unit: string;
    unitCost: number;
    isAlternate: boolean;
    alternateName: string | null;
    alternateType: 'add' | 'deduct' | null;
    order: number;
}

export interface TemplateSection {
    id: string;
    name: string;
    order: number;
    items: TemplateItem[];
}

export interface TakeoffTemplateDetail extends TakeoffTemplateSummary {
    sections: TemplateSection[];
}

// ------------------------------------------------------------------
// API helpers
// ------------------------------------------------------------------

async function apiFetch(path: string, options?: RequestInit) {
    const res = await fetch(path, {
        credentials: 'same-origin',
        ...options,
        headers: {
            'Content-Type': 'application/json',
            ...(options?.headers ?? {}),
        },
    });
    if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as { error?: string }).error || `API error (${res.status})`);
    }
    return res.json();
}

// ------------------------------------------------------------------
// Public API
// ------------------------------------------------------------------

/**
 * List templates available for the current project.
 * Pass contactId to get contact-specific + org-wide templates.
 * Returns an empty array when not in Books-integrated mode.
 */
export async function listTemplates(contactId?: string): Promise<TakeoffTemplateSummary[]> {
    if (!isBooksIntegrated()) return [];
    const qs = contactId ? `?contactId=${encodeURIComponent(contactId)}` : '';
    const json = await apiFetch(`/api/v1/takeoff-templates${qs}`);
    return (json as { templates: TakeoffTemplateSummary[] }).templates ?? [];
}

/**
 * Fetch a single template with its full sections payload.
 */
export async function getTemplate(templateId: string): Promise<TakeoffTemplateDetail> {
    const json = await apiFetch(`/api/v1/takeoff-templates/${templateId}`);
    return (json as { template: TakeoffTemplateDetail }).template;
}

/**
 * Create a new workspace from a template.
 * Returns the new workspaceId so the caller can open it.
 */
export async function createWorkspaceFromTemplate(
    workspaceName: string,
    templateId: string,
    workspaceId?: string,
): Promise<{ id: string; name: string }> {
    const booksProjectId = getBooksProjectId();
    if (!booksProjectId) throw new Error('Not connected to a Books project');
    const json = await apiFetch(
        `/api/v1/projects/${booksProjectId}/takeoff`,
        {
            method: 'POST',
            body: JSON.stringify({ name: workspaceName, templateId, workspaceId }),
        }
    );
    return (json as { workspace: { id: string; name: string } }).workspace;
}

/**
 * Save the current workspace as a template.
 */
export async function saveWorkspaceAsTemplate(
    workspaceId: string,
    name: string,
    contactId?: string | null,
    description?: string,
): Promise<{ id: string; name: string }> {
    const booksProjectId = getBooksProjectId();
    if (!booksProjectId) throw new Error('Not connected to a Books project');
    const json = await apiFetch(
        `/api/v1/projects/${booksProjectId}/takeoff/${workspaceId}/save-as-template`,
        {
            method: 'POST',
            body: JSON.stringify({ name, contactId: contactId ?? null, description }),
        }
    );
    return (json as { template: { id: string; name: string } }).template;
}
