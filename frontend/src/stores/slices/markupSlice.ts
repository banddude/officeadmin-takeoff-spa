
import { type StateCreator } from 'zustand';
import { toast } from 'sonner';
import { type ProjectState, type Markup, type BaseProperties, type Project } from '../../types/store';
import { markupManager } from '../../utils/MarkupManager';
import { persistenceManager } from '../../utils/PersistenceManager';
import { calculateMarkupProperties } from '../../utils/measurement';
import { pointInPolygon } from '../../utils/geometry';
import { HistoryManager } from '../../utils/HistoryManager';

// markupSlice owns its own history stack so it never interleaves with
// projectSlice's project-level undo entries (P0-1 fix).
const historyManager = new HistoryManager<Project>(100);

const COLOR_PALETTE = [
    '#ef4444', '#f97316', '#f59e0b', '#eab308', '#84cc16',
    '#22c55e', '#10b981', '#14b8a6', '#06b6d4', '#0ea5e9',
    '#3b82f6', '#6366f1', '#8b5cf6', '#a855f7', '#d946ef',
    '#ec4899', '#f43f5e', '#a3e635',
];

export interface MarkupSlice {
    // State
    selectedMarkupIds: string[];
    selectedPointIndices: Record<string, number[]>;
    selectedShapeIndices: Record<string, number[]>;
    clipboard: Markup[] | null;
    isCutoutMode: boolean;
    cutoutParentId: string | null;
    isCuttingOut: boolean;
    recordingMarkupId: string | null;

    // Actions
    addMarkup: (markup: Markup) => void;
    updateMarkup: (id: string, updates: Partial<Markup> | Partial<Markup['properties']>) => void;
    deleteMarkup: (id: string) => void;
    toggleMarkupVisibility: (id: string) => void;

    setSelectedMarkupIds: (ids: string[]) => void;
    setSelection: (ids: string[], indices?: Record<string, number[]>, shapeIndices?: Record<string, number[]>) => void;
    deleteSelection: () => void;
    moveSelection: (delta: { x: number; y: number }) => void;
    moveVertex: (markupId: string, pathIdx: number, pointIdx: number, delta: { x: number; y: number }) => void;

    copySelection: () => void;
    paste: () => void;

    toggleCutoutMode: () => void;
    startCutout: (areaId: string) => void;
    cancelCutout: () => void;
    continueRecording: (markupId: string) => void;
    setRecordingMarkupId: (id: string | null) => void;
    moveCountPoints: (sourceId: string, pointIndices: number[], targetId: string | null, targetProperties?: Record<string, unknown>) => void;
    renameGroup: (oldGroup: string, newGroup: string) => void;
    // Batch helpers for count sessions: call startCountBatch before the first tap,
    // endCountBatch after the session ends, so the whole burst is one undo step (P1 fix).
    startCountBatch: () => void;
    endCountBatch: () => void;
}

export const createMarkupSlice: StateCreator<
    ProjectState,
    [],
    [],
    MarkupSlice
> = (set, _get) => ({
    selectedMarkupIds: [],
    selectedPointIndices: {},
    selectedShapeIndices: {},
    clipboard: null,
    isCutoutMode: false,
    cutoutParentId: null,
    isCuttingOut: false,
    recordingMarkupId: null,

    setRecordingMarkupId: (id) => set({ recordingMarkupId: id }),

    addMarkup: (markup) => set((state) => {
        if (!state.currentProject) return {};
        const pageId = markup.pageId || 'default';
        const pageMarkups = state.currentProject.markups[pageId] || [];

        const newMarkupsMap = {
            ...state.currentProject.markups,
            [pageId]: [...pageMarkups, markup]
        };

        const newProject: Project = {
            ...state.currentProject,
            updatedAt: new Date().toISOString(),
            markups: newMarkupsMap
        };

        markupManager.markAdded(markup.id);
        historyManager.push(state.currentProject, newProject, 'addMarkup');
        persistenceManager.queueSave(newProject);

        // Pick a smart color for the NEXT item of this type
        let newToolDefaults = state.toolDefaults;
        if (markup.type !== 'select' && 'color' in markup.properties) {
            const currentColor = (markup.properties as BaseProperties).color;
            const markupGroup = (markup.properties as any).group || '';

            // Collect all colors in use across the whole project
            const allMarkups = Object.values(newProject.markups).flat();
            const usedColors = new Set(
                allMarkups
                    .filter(m => m.id !== markup.id && 'color' in (m.properties || {}))
                    .map(m => (m.properties as BaseProperties).color)
            );

            // If this item has a group, also track group-specific colors
            const groupColors = markupGroup
                ? new Set(
                    allMarkups
                        .filter(m => m.id !== markup.id && (m.properties as any).group === markupGroup && 'color' in (m.properties || {}))
                        .map(m => (m.properties as BaseProperties).color)
                  )
                : new Set();

            // Prefer: not used in group > not used globally > least used globally
            let candidates = COLOR_PALETTE.filter(c => c !== currentColor);

            // First try: colors not used in the group AND not used globally
            let best = candidates.filter(c => !groupColors.has(c) && !usedColors.has(c));

            // Second try: colors not used in the group (even if used globally)
            if (best.length === 0) {
                best = candidates.filter(c => !groupColors.has(c));
            }

            // Third try: colors not used globally
            if (best.length === 0) {
                best = candidates.filter(c => !usedColors.has(c));
            }

            // Fallback: just avoid the current color
            if (best.length === 0) {
                best = candidates;
            }

            const nextColor = best[Math.floor(Math.random() * best.length)] || currentColor;

            newToolDefaults = {
                ...state.toolDefaults,
                [markup.type]: {
                    ...state.toolDefaults[markup.type],
                    color: nextColor
                }
            };
        }

        return { currentProject: newProject, toolDefaults: newToolDefaults };
    }),

    updateMarkup: (id, updates) => set((state) => {
        if (!state.currentProject) return {};

        const pageId = state.currentPageId || 'default';
        let pageMarkups = state.currentProject.markups[pageId];
        let foundPageId = pageId;

        if (!pageMarkups?.find(m => m.id === id)) {
            foundPageId = Object.keys(state.currentProject.markups).find(pid =>
                state.currentProject!.markups[pid].some(m => m.id === id)
            ) || pageId;
            pageMarkups = state.currentProject.markups[foundPageId];
        }

        if (!pageMarkups) return {};

        const index = pageMarkups.findIndex(m => m.id === id);
        if (index === -1) return {};

        const currentMarkup = pageMarkups[index];
        let newMarkup: Markup;

        const isMarkupUpdate = 'paths' in updates || 'type' in updates || 'pageId' in updates || 'properties' in updates;

        if (isMarkupUpdate) {
            const markupUpdates = updates as Partial<Markup>;
            newMarkup = {
                ...currentMarkup,
                ...markupUpdates,
                properties: markupUpdates.properties
                    ? { ...currentMarkup.properties, ...markupUpdates.properties }
                    : currentMarkup.properties
            };
        } else {
            newMarkup = {
                ...currentMarkup,
                properties: { ...currentMarkup.properties, ...(updates as any) }
            };
        }

        const newPageMarkups = [...pageMarkups];
        newPageMarkups[index] = newMarkup;

        const newProject: Project = {
            ...state.currentProject,
            updatedAt: new Date().toISOString(),
            markups: {
                ...state.currentProject.markups,
                [foundPageId]: newPageMarkups
            }
        };

        markupManager.markDirty(id);
        // Skip individual history entry while a batch is open; endCountBatch records the whole burst.
        if (!historyManager.isBatchOpen) {
            historyManager.push(state.currentProject, newProject, 'updateMarkup');
        }
        persistenceManager.queueSave(newProject);

        return { currentProject: newProject };
    }),

    deleteMarkup: (id) => set((state) => {
        if (!state.currentProject) return {};

        const pageId = state.currentPageId || 'default';
        let foundPageId = pageId;

        const markups = state.currentProject.markups;
        let targetList = markups[pageId];

        if (!targetList?.some(m => m.id === id)) {
            foundPageId = Object.keys(markups).find(pid => markups[pid].some(m => m.id === id)) || pageId;
            targetList = markups[foundPageId];
        }

        if (!targetList) return {};

        const newPageMarkups = targetList.filter(m => m.id !== id);
        const newProject = {
            ...state.currentProject,
            updatedAt: new Date().toISOString(),
            markups: {
                ...markups,
                [foundPageId]: newPageMarkups
            }
        };

        markupManager.markDeleted(id);
        historyManager.push(state.currentProject, newProject, 'deleteMarkup');
        persistenceManager.queueSave(newProject);

        return { currentProject: newProject };
    }),

    toggleMarkupVisibility: (id) => set((state) => {
        if (!state.currentProject) return {};
        const pageId = state.currentPageId || 'default';
        let foundPageId = pageId;
        const markups = state.currentProject.markups;
        let targetList = markups[pageId];

        if (!targetList?.some(m => m.id === id)) {
            foundPageId = Object.keys(markups).find(pid => markups[pid].some(m => m.id === id)) || pageId;
            targetList = markups[foundPageId];
        }

        if (!targetList) return {};
        const index = targetList.findIndex(m => m.id === id);
        if (index === -1) return {};

        const current = targetList[index];
        const hidden = !(current.properties as BaseProperties).hidden;

        const newMarkup = { ...current, properties: { ...current.properties, hidden } };
        const newPageMarkups = [...targetList];
        newPageMarkups[index] = newMarkup;

        const newProject = {
            ...state.currentProject,
            updatedAt: new Date().toISOString(),
            markups: { ...markups, [foundPageId]: newPageMarkups }
        };

        markupManager.markDirty(id);
        persistenceManager.queueSave(newProject);

        return { currentProject: newProject };
    }),

    setSelectedMarkupIds: (ids) => set({
        selectedMarkupIds: ids,
        selectedPointIndices: {},
        selectedShapeIndices: {}
    }),

    setSelection: (ids, indices = {}, shapeIndices = {}) => set({
        selectedMarkupIds: ids,
        selectedPointIndices: indices,
        selectedShapeIndices: shapeIndices
    }),

    deleteSelection: () => set((state) => {
        if (!state.currentProject || state.selectedMarkupIds.length === 0) return {};
        const pageId = state.currentPageId || 'default';
        const allPages = state.currentProject.markups;

        // A selection can outlive a page switch, so each selected id is
        // resolved to the page it actually lives on instead of only searching
        // currentPageId, which silently failed to delete cross-page items
        // (P2-8). Mirrors the cross-page search in updateMarkup/deleteMarkup.
        // Pages are copied lazily, only when one of their markups is touched.
        const touchedPages: Record<string, Markup[]> = {};
        const idsToRemove: string[] = [];
        const idsDirty: string[] = [];

        const resolvePageFor = (id: string): string | null => {
            if (allPages[pageId]?.some(m => m.id === id)) return pageId;
            return Object.keys(allPages).find(pid => allPages[pid].some(m => m.id === id)) ?? null;
        };

        state.selectedMarkupIds.forEach(id => {
            const ptIndices = state.selectedPointIndices[id];
            const shIndices = state.selectedShapeIndices[id];

            const markupPageId = resolvePageFor(id);
            if (!markupPageId) return;
            if (!touchedPages[markupPageId]) touchedPages[markupPageId] = [...allPages[markupPageId]];
            const newPageMarkups = touchedPages[markupPageId];
            const mIndex = newPageMarkups.findIndex(m => m.id === id);

            if (mIndex === -1) return;
            const m = newPageMarkups[mIndex];

            const hasPointSel = ptIndices && ptIndices.length > 0;
            const hasShapeSel = shIndices && shIndices.length > 0;

            if (!hasPointSel && !hasShapeSel) {
                idsToRemove.push(id);
                return;
            }

            // Logic for partial deletes (points/shapes)
            let modified = false;
            let newPaths = m.paths;

            if (m.type === 'count' && hasPointSel) {
                if (m.paths.length > 0) {
                    const newPoints = m.paths[0].filter((_, i) => !ptIndices.includes(i));
                    if (newPoints.length === 0) idsToRemove.push(id);
                    else {
                        newPaths = [newPoints, ...m.paths.slice(1)];
                        modified = true;
                    }
                }
            } else if (hasShapeSel) {
                newPaths = m.paths.filter((_, i) => !shIndices.includes(i));
                if (newPaths.length === 0) idsToRemove.push(id);
                else modified = true;
            } else if (hasPointSel) {
                // For 'note' type, any vertex deletion should remove the entire markup
                // as the text and line are intrinsically linked.
                if (m.type === 'note') {
                    idsToRemove.push(id);
                } else {
                    newPaths = m.paths.map(path =>
                        path.filter((_, i) => !ptIndices.includes(i))
                    ).filter(p => p.length >= (m.type === 'area' ? 3 : 2)); // Min points verification

                    if (newPaths.length === 0) idsToRemove.push(id);
                    else modified = true;
                }
            }

            if (modified && !idsToRemove.includes(id)) {
                newPageMarkups[mIndex] = {
                    ...m,
                    paths: newPaths,
                    properties: calculateMarkupProperties(newPaths, m.type, m.properties)
                };
                idsDirty.push(id);
            }
        });

        if (idsToRemove.length === 0 && idsDirty.length === 0) {
            // Nothing in the selection still exists; just clear it.
            return {
                selectedMarkupIds: [],
                selectedPointIndices: {},
                selectedShapeIndices: {}
            };
        }

        const newMarkupsMap = { ...allPages };
        Object.keys(touchedPages).forEach(pid => {
            newMarkupsMap[pid] = touchedPages[pid].filter(m => !idsToRemove.includes(m.id));
        });

        const newProject = {
            ...state.currentProject,
            updatedAt: new Date().toISOString(),
            markups: newMarkupsMap
        };

        idsToRemove.forEach(id => markupManager.markDeleted(id));
        idsDirty.forEach(id => markupManager.markDirty(id));
        historyManager.push(state.currentProject, newProject, 'deleteSelection');
        persistenceManager.queueSave(newProject);

        return {
            currentProject: newProject,
            selectedMarkupIds: [],
            selectedPointIndices: {},
            selectedShapeIndices: {}
        };
    }),

    moveSelection: (delta) => set((state) => {
        if (!state.currentProject || state.selectedMarkupIds.length === 0) return {};
        const pageId = state.currentPageId || 'default';
        const pageMarkups = state.currentProject.markups[pageId] || [];

        const newPageMarkups = pageMarkups.map(m => {
            if (state.selectedMarkupIds.includes(m.id)) {
                // Check if specific shapes are selected
                const specificShapes = state.selectedShapeIndices[m.id];
                const holeIndices = (m.properties as any).holeIndices || [];

                // Identify which additive shapes are being moved
                const movingAdditiveIndices = new Set<number>();
                m.paths.forEach((_, idx) => {
                    // Default: if no specific selection -> All move.
                    // If specific selection -> Check inclusion.
                    // Also ensure it is NOT a hole (additive only for parenting check)
                    const explicitlySelected = !specificShapes || specificShapes.length === 0 || specificShapes.includes(idx);
                    if (explicitlySelected && !holeIndices.includes(idx)) {
                        movingAdditiveIndices.add(idx);
                    }
                });

                const newPaths = m.paths.map((path, idx) => {
                    // Holes should NOT move independently - only with their parent
                    // Skip if this is a hole and it's explicitly selected (not auto-moved with parent)
                    if (holeIndices.includes(idx)) {
                        // Only move if parent is moving (auto-move logic handles this case)
                        if (specificShapes && specificShapes.includes(idx)) {
                            // Hole is explicitly selected - don't allow independent whole-shape movement
                            return path;
                        }
                        // Check if should auto-move with parent
                        if (path.length > 0) {
                            const samplePoint = path[0];
                            for (const parentIdx of movingAdditiveIndices) {
                                if (m.paths[parentIdx].length >= 3 && pointInPolygon(samplePoint, m.paths[parentIdx])) {
                                    return path.map(pt => ({ x: pt.x + delta.x, y: pt.y + delta.y }));
                                }
                            }
                        }
                        return path;
                    }

                    // Non-hole paths: move if selected
                    const shouldMove = !specificShapes || specificShapes.length === 0 || specificShapes.includes(idx);
                    if (shouldMove) {
                        const selectedPoints = state.selectedPointIndices[m.id];
                        if (selectedPoints && selectedPoints.length > 0) {
                            return path.map((pt, pIdx) => {
                                if (selectedPoints.includes(pIdx)) {
                                    return { x: pt.x + delta.x, y: pt.y + delta.y };
                                }
                                return pt;
                            });
                        }
                        return path.map(pt => ({ x: pt.x + delta.x, y: pt.y + delta.y }));
                    }
                    return path;
                });

                markupManager.markDirty(m.id);
                return { ...m, paths: newPaths };
            }
            return m;
        });

        const newProject = {
            ...state.currentProject,
            markups: { ...state.currentProject.markups, [pageId]: newPageMarkups }
        };

        historyManager.push(state.currentProject, newProject, 'moveSelection');
        persistenceManager.queueSave(newProject);

        return { currentProject: newProject };
    }),

    moveVertex: (markupId, pathIdx, pointIdx, delta) => set((state) => {
        if (!state.currentProject) return {};
        const pageId = state.currentPageId || 'default';
        const pageMarkups = state.currentProject.markups[pageId] || [];

        const index = pageMarkups.findIndex(m => m.id === markupId);
        if (index === -1) return {};

        const m = pageMarkups[index];
        const newPaths = [...m.paths];
        if (!newPaths[pathIdx]) return {};

        newPaths[pathIdx] = [...newPaths[pathIdx]];
        const pt = newPaths[pathIdx][pointIdx];
        let newX = pt.x + delta.x;
        let newY = pt.y + delta.y;

        // If this is a hole, clamp the new position to stay inside the parent shape
        const holeIndices = (m.properties as any).holeIndices || [];
        if (holeIndices.includes(pathIdx)) {
            // Find parent shape (first additive path that contains this point)
            for (let i = 0; i < m.paths.length; i++) {
                if (i === pathIdx || holeIndices.includes(i)) continue;
                if (m.paths[i].length >= 3 && pointInPolygon(pt, m.paths[i])) {
                    // Check if new position would be outside parent
                    if (!pointInPolygon({ x: newX, y: newY }, m.paths[i])) {
                        // Cancel the move - keep original position
                        return {};
                    }
                    break;
                }
            }
        }

        newPaths[pathIdx][pointIdx] = { x: newX, y: newY };

        const newMarkup = {
            ...m,
            paths: newPaths,
            properties: calculateMarkupProperties(newPaths, m.type, m.properties)
        };
        markupManager.markDirty(markupId);

        const newPageMarkups = [...pageMarkups];
        newPageMarkups[index] = newMarkup;

        const newProject = {
            ...state.currentProject,
            markups: { ...state.currentProject.markups, [pageId]: newPageMarkups }
        };

        historyManager.push(state.currentProject, newProject, 'moveVertex');
        persistenceManager.queueSave(newProject);

        return {
            currentProject: newProject
        };
    }),

    copySelection: () => set((state) => {
        if (!state.currentProject || state.selectedMarkupIds.length === 0) return { clipboard: null };
        const pageId = state.currentPageId || 'default';
        const markups = state.currentProject.markups[pageId] || [];
        const selected = markups.filter(m => state.selectedMarkupIds.includes(m.id));
        return { clipboard: selected };
    }),

    paste: () => set((state) => {
        if (!state.currentProject || !state.clipboard) return {};
        const pageId = state.currentPageId || 'default';
        const pageMarkups = state.currentProject.markups[pageId] || [];

        // Offset pasted items
        const newMarkups = state.clipboard.map(m => ({
            ...m,
            id: crypto.randomUUID(),
            pageId: pageId,
            paths: m.paths.map(path => path.map(pt => ({ x: pt.x + 20, y: pt.y + 20 })))
        }));

        const newProject = {
            ...state.currentProject,
            updatedAt: new Date().toISOString(),
            markups: {
                ...state.currentProject.markups,
                [pageId]: [...pageMarkups, ...newMarkups]
            }
        };

        newMarkups.forEach(m => markupManager.markAdded(m.id));
        historyManager.push(state.currentProject, newProject, 'paste');
        persistenceManager.queueSave(newProject);

        return {
            currentProject: newProject,
            selectedMarkupIds: newMarkups.map(m => m.id),
            selectedPointIndices: {},
            selectedShapeIndices: {}
        };
    }),

    toggleCutoutMode: () => set((state) => ({
        isCutoutMode: state.activeTool === 'area' ? !state.isCutoutMode : false
    })),

    startCutout: (areaId) => set({
        cutoutParentId: areaId,
        isCuttingOut: true,
        activeTool: 'area',
        selectedMarkupIds: [areaId]
    }),

    cancelCutout: () => set({
        cutoutParentId: null,
        isCuttingOut: false
    }),

    continueRecording: (markupId) => set((state) => {
        if (!state.currentProject) return {};
        const pageId = state.currentPageId || 'default';
        const allPages = state.currentProject.markups;
        let foundPageId = pageId;
        let markup = (allPages[pageId] || []).find(m => m.id === markupId);

        if (!markup) {
            // The resumed item may live on another page (e.g. resuming from the
            // markup table after switching pages). Mirror the cross-page search
            // used by updateMarkup/deleteMarkup instead of silently returning,
            // which left the canvas recording target pointing at an item the
            // user could not see and appended invisible points to it (P1-16).
            foundPageId = Object.keys(allPages).find(pid =>
                allPages[pid].some(m => m.id === markupId)
            ) || pageId;
            markup = allPages[foundPageId]?.find(m => m.id === markupId);
        }

        if (!markup) {
            // Unknown id: clear any stale recording target so the next canvas
            // tap cannot record into a phantom item.
            toast.error('That item no longer exists.');
            return { recordingMarkupId: null };
        }

        const isPageSwitch = foundPageId !== pageId;
        if (isPageSwitch) {
            const props = markup.properties as { name?: string };
            toast.info(`Jumped to "${props.name || markup.type}" on its page to continue recording.`);
        }

        return {
            ...(isPageSwitch ? { currentPageId: foundPageId } : {}),
            activeTool: markup.type,
            recordingMarkupId: markupId,
            toolSessionId: state.toolSessionId + 1,
            lastActiveTool: state.activeTool !== 'select' ? state.activeTool : state.lastActiveTool,
        };
    }),

    moveCountPoints: (sourceId, pointIndices, targetId, targetProperties) => set((state) => {
        if (!state.currentProject) return {};

        const pageId = state.currentPageId || 'default';
        const pageMarkups = [...(state.currentProject.markups[pageId] || [])];

        const sourceIdx = pageMarkups.findIndex(m => m.id === sourceId);
        if (sourceIdx === -1) return {};
        const source = pageMarkups[sourceIdx];
        if (source.type !== 'count') return {};

        // Validate and deduplicate indices up front (P0-2 fix).
        const maxIdx = (source.paths[0]?.length ?? 0) - 1;
        const validIndices = [...new Set(pointIndices)].filter(i => i >= 0 && i <= maxIdx);
        if (validIndices.length === 0) return {};

        // Extract points in ascending index order so their visual order is preserved
        // when appended to the target (P0-2 fix: descending sort was reversing them).
        const pointsToMove = validIndices
            .sort((a, b) => a - b)
            .map(i => source.paths[0][i]);

        // Remove points from source using the validated set (P0-2 fix: use validIndices).
        const validSet = new Set(validIndices);
        const newSourcePoints = source.paths[0].filter((_, i) => !validSet.has(i));
        const sourceIsEmpty = newSourcePoints.length === 0;

        let target: Markup;
        let targetIdx: number;

        if (targetId) {
            // Move to existing item
            targetIdx = pageMarkups.findIndex(m => m.id === targetId);
            if (targetIdx === -1) return {};
            target = pageMarkups[targetIdx];
        } else {
            // Create new item
            const defaults = state.toolDefaults.count;
            const newProps = {
                ...defaults,
                ...targetProperties,
                count: 0,
            };
            target = {
                id: crypto.randomUUID(),
                type: 'count',
                paths: [[]],
                properties: newProps,
                pageId,
            };
            pageMarkups.push(target);
            targetIdx = pageMarkups.length - 1;
        }

        // Append points to target
        const newTargetPoints = [...(target.paths[0] || []), ...pointsToMove];
        pageMarkups[targetIdx] = {
            ...target,
            paths: [newTargetPoints],
            properties: calculateMarkupProperties([newTargetPoints], 'count', target.properties),
        };
        markupManager.markDirty(pageMarkups[targetIdx].id);

        // Update or remove source
        if (sourceIsEmpty) {
            pageMarkups.splice(sourceIdx, 1);
            markupManager.markDeleted(sourceId);
            // Adjust targetIdx if it was after source
            if (targetIdx > sourceIdx) targetIdx--;
        } else {
            pageMarkups[sourceIdx] = {
                ...source,
                paths: [newSourcePoints],
                properties: calculateMarkupProperties([newSourcePoints], 'count', source.properties),
            };
            markupManager.markDirty(sourceId);
        }

        const newProject = {
            ...state.currentProject,
            updatedAt: new Date().toISOString(),
            markups: {
                ...state.currentProject.markups,
                [pageId]: pageMarkups,
            },
        };

        historyManager.push(state.currentProject, newProject, 'moveCountPoints');
        persistenceManager.queueSave(newProject);

        return {
            currentProject: newProject,
            selectedMarkupIds: [pageMarkups[targetIdx].id],
            selectedPointIndices: {},
            selectedShapeIndices: {},
            recordingMarkupId: pageMarkups[targetIdx].id,
        };
    }),

    // Batch helpers — expose the internal historyManager batch API so the count
    // tool can group all taps in one session into a single undo step (P1 fix).
    startCountBatch: () => {
        const { currentProject } = _get();
        if (currentProject) historyManager.startBatch(currentProject);
    },

    endCountBatch: () => {
        const { currentProject } = _get();
        if (currentProject) historyManager.endBatch(currentProject, 'countBatch');
    },

    // Rename a group across every markup on the current page that carries it.
    // Bulk operation so the user can retag "Lighting" -> "Lighting - Level 2"
    // from the table without touching each item.
    renameGroup: (oldGroup, newGroup) => set((state) => {
        if (!state.currentProject) return {};
        const trimmed = newGroup.trim();
        if (trimmed === oldGroup) return {};

        const pageId = state.currentPageId || 'default';
        const pageMarkups = state.currentProject.markups[pageId] || [];

        let changed = false;
        const updated = pageMarkups.map((m): Markup => {
            const props = m.properties as BaseProperties & { group?: string };
            const currentGroup = props.group || 'Ungrouped';
            if (currentGroup !== oldGroup) return m;
            changed = true;
            markupManager.markDirty(m.id);
            // 'Ungrouped' is a display placeholder, not a stored value; setting a
            // real name promotes those items into the new named group.
            return { ...m, properties: { ...m.properties, group: trimmed } } as Markup;
        });

        if (!changed) return {};

        const newProject = {
            ...state.currentProject,
            updatedAt: new Date().toISOString(),
            markups: { ...state.currentProject.markups, [pageId]: updated },
        };

        historyManager.push(state.currentProject, newProject, 'renameGroup');
        persistenceManager.queueSave(newProject);
        return { currentProject: newProject };
    }),
});
