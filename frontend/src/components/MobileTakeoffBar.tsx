/**
 * MobileTakeoffBar - touch-first counting controls.
 *
 * Desktop counting leans on the keyboard (n = new item, Cmd+Z = undo) and the
 * properties sidebar. None of that is reachable on a phone, so this floating
 * bar at the top of the canvas covers the whole counting loop:
 *
 *   undo / redo · active item chip (tap to switch or resume an item) ·
 *   edit item · new count item
 */

import React, { useMemo } from 'react';
import { Undo2, Redo2, Plus, ChevronDown, SlidersHorizontal, Hash } from 'lucide-react';
import { useProjectStore } from '../stores/useProjectStore';
import { isSmallScreen, useIsSmallScreen } from '../platform/env';
import { isCountMarkup, type Markup } from '../types/store';
import { Button } from './ui/button';
import { cn } from '@/lib/utils';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from './ui/dropdown-menu';

const countQuantity = (m: Markup): number => m.paths[0]?.length ?? 0;

export const MobileTakeoffBar: React.FC = () => {
    const currentProject = useProjectStore(s => s.currentProject);
    const currentPageId = useProjectStore(s => s.currentPageId);
    const activeTool = useProjectStore(s => s.activeTool);
    const recordingMarkupId = useProjectStore(s => s.recordingMarkupId);
    const selectedMarkupIds = useProjectStore(s => s.selectedMarkupIds);
    const undo = useProjectStore(s => s.undo);
    const redo = useProjectStore(s => s.redo);
    const continueRecording = useProjectStore(s => s.continueRecording);
    const setSelectedMarkupIds = useProjectStore(s => s.setSelectedMarkupIds);
    const setSidebarView = useProjectStore(s => s.setSidebarView);
    const sidebarCollapsed = useProjectStore(s => s.sidebarCollapsed);
    const toggleSidebar = useProjectStore(s => s.toggleSidebar);
    const setActiveTool = useProjectStore(s => s.setActiveTool);
    const updateToolDefault = useProjectStore(s => s.updateToolDefault);
    const setRecordingMarkupId = useProjectStore(s => s.setRecordingMarkupId);
    // Phones have the floating tools button at top-left; anchor next to it
    // instead of centering so the two never overlap.
    const isSmall = useIsSmallScreen();

    const pageId = currentPageId || 'default';
    const pageMarkups = currentProject?.markups[pageId];

    const countItems = useMemo(
        () => (pageMarkups || []).filter(isCountMarkup),
        [pageMarkups]
    );

    // The item taps currently add to: explicit recording target first, then
    // the selected count item while the count tool is live.
    const activeItem = useMemo(() => {
        const activeId = recordingMarkupId
            || (activeTool === 'count' ? selectedMarkupIds[0] : undefined);
        return countItems.find(m => m.id === activeId) ?? null;
    }, [countItems, recordingMarkupId, selectedMarkupIds, activeTool]);

    if (!currentProject || !currentPageId) return null;

    const handleNewItem = () => {
        const store = useProjectStore.getState();
        // End the current count session batch before starting a new item (P1 fix).
        store.endCountBatch();

        // Carry the group from whatever was active so F1 -> F2 stays in Lighting
        const carryGroup = (activeItem?.properties as { group?: string } | undefined)?.group || '';
        updateToolDefault('count', { name: '', group: carryGroup });

        if (store.activeTool !== 'count') {
            setActiveTool('count'); // clears selection + bumps the tool session
        } else {
            setSelectedMarkupIds([]);
            setRecordingMarkupId(null);
            useProjectStore.setState(s => ({ toolSessionId: s.toolSessionId + 1 }));
        }
    };

    const handleResumeItem = (id: string) => {
        continueRecording(id);
        setSelectedMarkupIds([id]);
    };

    const handleEditItem = () => {
        if (activeItem) setSelectedMarkupIds([activeItem.id]);
        setSidebarView('properties');
        // On mobile the bottom sheet handles this; only open the desktop sidebar when not on a small screen
        if (sidebarCollapsed && !isSmallScreen()) toggleSidebar();
    };

    const chipColor = (activeItem?.properties as { color?: string } | undefined)?.color;
    const chipName = (activeItem?.properties as { name?: string } | undefined)?.name;

    return (
        <div className={cn(
            "pointer-events-auto absolute top-2 z-30 flex items-center gap-0.5 rounded-full border border-border bg-background/95 px-1.5 py-1.5 shadow-lg backdrop-blur",
            isSmall
                ? "left-[3.5rem] max-w-[calc(100vw-4rem)]"
                : "left-1/2 max-w-[calc(100vw-0.75rem)] -translate-x-1/2"
        )}>
            <Button variant="ghost" size="icon" className="size-11 rounded-full" onClick={undo} aria-label="Undo">
                <Undo2 className="size-4" />
            </Button>
            <Button variant="ghost" size="icon" className="size-11 rounded-full" onClick={redo} aria-label="Redo">
                <Redo2 className="size-4" />
            </Button>

            <div className="mx-0.5 h-5 w-px bg-border" />

            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <button
                        type="button"
                        className="flex h-11 min-w-0 items-center gap-1.5 rounded-full px-2.5 text-sm hover:bg-accent"
                    >
                        {activeItem ? (
                            <>
                                <span
                                    className="size-2.5 shrink-0 rounded-full"
                                    style={{ backgroundColor: chipColor || '#888' }}
                                />
                                <span className="max-w-[28vw] truncate font-medium">
                                    {chipName || 'Unnamed'}
                                </span>
                                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                                    {countQuantity(activeItem)}
                                </span>
                            </>
                        ) : (
                            <>
                                <Hash className="size-4 text-muted-foreground" />
                                <span className="text-muted-foreground">
                                    {activeTool === 'count' ? 'Tap plan to count' : 'Counts'}
                                </span>
                            </>
                        )}
                        <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="center" className="max-h-[50vh] w-64 overflow-auto">
                    <DropdownMenuLabel>Count items on this page</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {countItems.length === 0 && (
                        <div className="px-2 py-3 text-center text-xs text-muted-foreground">
                            No counts yet. Tap New, then tap the plan.
                        </div>
                    )}
                    {countItems.map(item => {
                        const props = item.properties as { name?: string; color?: string; group?: string };
                        return (
                            <DropdownMenuItem key={item.id} onClick={() => handleResumeItem(item.id)}>
                                <span
                                    className="mr-2 size-2.5 shrink-0 rounded-full"
                                    style={{ backgroundColor: props.color || '#888' }}
                                />
                                <span className="min-w-0 flex-1 truncate">
                                    {props.name || 'Unnamed'}
                                    {props.group ? <span className="text-muted-foreground"> · {props.group}</span> : null}
                                </span>
                                <span className="ml-2 font-mono text-xs tabular-nums">{countQuantity(item)}</span>
                            </DropdownMenuItem>
                        );
                    })}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={handleNewItem}>
                        <Plus className="mr-2 size-4" />
                        New count item
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>

            <Button
                variant="ghost"
                size="icon"
                className="size-11 rounded-full"
                onClick={handleEditItem}
                aria-label="Edit item properties"
            >
                <SlidersHorizontal className="size-4" />
            </Button>

            <Button size="sm" className="h-11 gap-1 rounded-full px-3" onClick={handleNewItem}>
                <Plus className="size-4" />
                New
            </Button>
        </div>
    );
};
