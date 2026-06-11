/**
 * useKeyboardHandlers - Keyboard event handling for the CanvasMap
 * 
 * Extracted from useEventHandlers.ts for better code organization.
 * Handles: Enter (finish), Escape/C (cancel), N (complete shape), 
 * Delete/Backspace (delete), F (fit to screen), Arrow keys (nudge)
 */

import { useEffect, type RefObject } from 'react';
import type { Point, ContextMenuState } from './types';
import { useProjectStore } from '../../stores/useProjectStore';
import * as PIXI from 'pixi.js';

interface KeyboardHandlerRefs {
    isDrawingRef: RefObject<boolean>;
    currentPointsRef: RefObject<Point[]>;
    activeMarkupIdRef: RefObject<string | null>;
    drawingLayerRef: RefObject<PIXI.Graphics | null>;
}

interface UseKeyboardHandlersProps {
    refs: KeyboardHandlerRefs;
    finishCurrentDrawing: () => void;
    fitToScreen: () => void;
    setContextMenu: (state: ContextMenuState | null) => void;
}

export const useKeyboardHandlers = ({
    refs,
    finishCurrentDrawing,
    fitToScreen,
    setContextMenu
}: UseKeyboardHandlersProps) => {
    const { isDrawingRef, currentPointsRef, activeMarkupIdRef, drawingLayerRef } = refs;

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.repeat) return;
            const store = useProjectStore.getState();

            // Handle completion with Enter
            if (e.key === 'Enter' && isDrawingRef.current) {
                finishCurrentDrawing();
                return;
            }

            // ESC: Cancel drawing / Deselect
            if (e.key === 'Escape' || e.key.toLowerCase() === 'c') {
                const tag = (e.target as HTMLElement).tagName;
                if (tag === 'INPUT' || tag === 'TEXTAREA') return;

                // Clear any active drawing session (persistent or active)
                store.setRecordingMarkupId(null);
                activeMarkupIdRef.current = null;

                if (isDrawingRef.current) {
                    isDrawingRef.current = false;
                    currentPointsRef.current = [];
                    drawingLayerRef.current?.clear();

                    if (store.isCuttingOut) {
                        store.cancelCutout();
                        return;
                    }
                }

                if (store.selectedMarkupIds.length > 0) {
                    store.setSelectedMarkupIds([]); // Deselect all
                } else if (store.activeTool !== 'select') {
                    store.setActiveTool('select');
                }
                setContextMenu(null);
            }

            // NEW ITEM (n) - finish current and start fresh
            if (e.key.toLowerCase() === 'n') {
                const tag = (e.target as HTMLElement).tagName;
                if (tag === 'INPUT' || tag === 'TEXTAREA') return;

                if (isDrawingRef.current) {
                    finishCurrentDrawing();
                }

                // End the count session batch so this burst becomes one undo step (P1 fix).
                if (store.activeTool === 'count') {
                    store.endCountBatch();
                }

                // Grab the current item's group to carry over to the next item
                const currentTool = store.activeTool;
                const pageId = store.currentPageId || 'default';
                const currentMarkups = store.currentProject?.markups[pageId] || [];
                let carryGroup = '';
                if (store.selectedMarkupIds.length > 0) {
                    const selected = currentMarkups.find(m => m.id === store.selectedMarkupIds[0]);
                    if (selected && (selected.properties as any).group) {
                        carryGroup = (selected.properties as any).group;
                    }
                }

                // Update tool defaults: empty name, carry group, color already rotated by addMarkup
                store.updateToolDefault(currentTool, { name: '', group: carryGroup });

                // Deselect so the properties panel shows the fresh defaults immediately
                store.setSelectedMarkupIds([]);

                // Force a new item on next click
                store.setRecordingMarkupId(null);
                activeMarkupIdRef.current = null;
                useProjectStore.setState(s => ({ toolSessionId: s.toolSessionId + 1 }));
            }

            // DELETE / BACKSPACE
            if ((e.key === 'Delete' || e.key === 'Backspace') && store.selectedMarkupIds.length > 0) {
                const tag = (e.target as HTMLElement).tagName;
                if (tag === 'INPUT' || tag === 'TEXTAREA') return;

                store.deleteSelection();
                store.setSelectedMarkupIds([]);
            }

            // AUTO-FIT (f)
            if (e.key.toLowerCase() === 'f') {
                const tag = (e.target as HTMLElement).tagName;
                if (tag === 'INPUT' || tag === 'TEXTAREA') return;
                fitToScreen();
            }

            // ARROW KEYS (Nudge)
            if (store.selectedMarkupIds.length > 0 && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
                const step = e.shiftKey ? 10 : 1;
                let dx = 0, dy = 0;
                if (e.key === 'ArrowUp') dy = -step;
                if (e.key === 'ArrowDown') dy = step;
                if (e.key === 'ArrowLeft') dx = -step;
                if (e.key === 'ArrowRight') dx = step;

                store.moveSelection({ x: dx, y: dy });
            }
        };

        document.addEventListener('keydown', handleKeyDown, true);
        return () => document.removeEventListener('keydown', handleKeyDown, true);

    }, [finishCurrentDrawing, fitToScreen, setContextMenu, isDrawingRef, currentPointsRef, activeMarkupIdRef, drawingLayerRef]);
};
