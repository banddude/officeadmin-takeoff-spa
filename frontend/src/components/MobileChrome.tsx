/**
 * MobileChrome — compact phone chrome for the takeoff canvas (small screens
 * only, <=768px; desktop renders none of this).
 *
 * Replaces the docked left rail + TOOLS panel and the docked bottom markup
 * table, which together ate most of a phone viewport:
 *
 * - MobileToolsButton: one floating button at the top-left of the canvas
 *   showing the active tool's icon. Opens MobileToolsSheet: a bottom sheet
 *   with the 9 tools, the sidebar rail's sections (Projects / Pages /
 *   Properties / Templates / Estimates), and the rail's settings (units,
 *   theme). Auto-closes on tool pick.
 * - MobileSidebarSheet: hosts the Pages and Projects views as a bottom sheet
 *   (Properties already has MobilePropertiesSheet; Templates/Estimates render
 *   their own full-screen views from AppLayout).
 * - MobileMarkupBar: the markup table collapses to a slim bottom chip
 *   (count + total value). Tapping it opens a half-screen bottom sheet with
 *   the full MarkupListPanel table inside. The canvas is never permanently
 *   occluded.
 *
 * Visual language matches the existing mobile pieces exactly
 * (MobileTakeoffBar / MobilePropertiesSheet): theme tokens only, rounded-full
 * floating pills with bg-background/95 + backdrop-blur, rounded-t-2xl sheets,
 * >=44px touch targets, safe-area aware.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    MousePointer,
    Spline as SegmentIcon,
    Waypoints as LinearIcon,
    VectorSquare as AreaIcon,
    Ruler,
    Hash,
    Type as NoteIcon,
    Pencil,
    Highlighter,
    FolderOpen,
    FileText,
    Sliders,
    Copy,
    BarChart3,
    Sun,
    Moon,
    Monitor,
    X,
    List,
    ChevronUp,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { useProjectStore } from '../stores/useProjectStore';
import type { ToolType } from '../stores/useProjectStore';
import { useIsSmallScreen } from '../platform/env';
import { summarizeTakeoff } from '../utils/markupSummary';
import MarkupListPanel from './MarkupListPanel';
// ProjectsView is self-contained (store-driven); reused as-is in the sheet.
import { ProjectsView } from './sidebar-components';
import { cn } from '@/lib/utils';

// Same 9 tools, same icons, same order as the desktop Toolbar.
const TOOLS: { id: ToolType; icon: React.ElementType; label: string }[] = [
    { id: 'select', icon: MousePointer, label: 'Select' },
    { id: 'segment', icon: SegmentIcon, label: 'Segment' },
    { id: 'linear', icon: LinearIcon, label: 'Linear' },
    { id: 'area', icon: AreaIcon, label: 'Area' },
    { id: 'ruler', icon: Ruler, label: 'Ruler' },
    { id: 'count', icon: Hash, label: 'Count' },
    { id: 'note', icon: NoteIcon, label: 'Note' },
    { id: 'draw', icon: Pencil, label: 'Draw' },
    { id: 'highlight', icon: Highlighter, label: 'Highlight' },
];

// The sidebar rail's sections, same icons as SidebarRail.
type SectionView = 'projects' | 'pages' | 'properties' | 'templates' | 'estimates';
const SECTIONS: { id: SectionView; icon: React.ElementType; label: string }[] = [
    { id: 'projects', icon: FolderOpen, label: 'Projects' },
    { id: 'pages', icon: FileText, label: 'Pages' },
    { id: 'properties', icon: Sliders, label: 'Properties' },
    { id: 'templates', icon: Copy, label: 'Templates' },
    { id: 'estimates', icon: BarChart3, label: 'Estimates' },
];

/* ------------------------------------------------------------------ */
/* Shared bottom-sheet shell (same pattern as MobilePropertiesSheet)  */
/* ------------------------------------------------------------------ */

interface MobileSheetShellProps {
    title: string;
    onClose: () => void;
    children: React.ReactNode;
    /** CSS max-height for the sheet body. */
    maxHeight?: string;
}

const MobileSheetShell: React.FC<MobileSheetShellProps> = ({ title, onClose, children, maxHeight = '70vh' }) => {
    const dragStartY = useRef<number | null>(null);
    const [dragOffset, setDragOffset] = useState(0);

    const dismiss = useCallback(() => {
        setDragOffset(0);
        onClose();
    }, [onClose]);

    const onDragStart = (e: React.PointerEvent) => {
        dragStartY.current = e.clientY;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    };
    const onDragMove = (e: React.PointerEvent) => {
        if (dragStartY.current === null) return;
        const delta = e.clientY - dragStartY.current;
        if (delta > 0) setDragOffset(delta);
    };
    const onDragEnd = () => {
        if (dragOffset > 80) dismiss();
        else setDragOffset(0);
        dragStartY.current = null;
    };

    return (
        <>
            {/* Backdrop — tap to dismiss */}
            <div
                className="pointer-events-auto fixed inset-0 z-40 bg-black/40"
                onClick={dismiss}
                aria-hidden="true"
            />

            {/* Sheet */}
            <div
                className="pointer-events-auto fixed bottom-0 left-0 right-0 z-50 flex flex-col rounded-t-2xl border-t border-border bg-background pb-[env(safe-area-inset-bottom)] shadow-2xl"
                style={{
                    maxHeight,
                    transform: `translateY(${dragOffset}px)`,
                    transition: dragOffset === 0 ? 'transform 0.2s ease' : 'none',
                }}
                role="dialog"
                aria-modal="true"
                aria-label={title}
            >
                {/* Drag handle */}
                <div
                    className="flex flex-none touch-none select-none flex-col items-center py-2"
                    onPointerDown={onDragStart}
                    onPointerMove={onDragMove}
                    onPointerUp={onDragEnd}
                    onPointerCancel={onDragEnd}
                >
                    <div className="h-1 w-10 rounded-full bg-muted-foreground/30" />
                </div>

                {/* Header */}
                <div className="flex flex-none items-center justify-between border-b border-border px-4 pb-2">
                    <span className="text-sm font-semibold">{title}</span>
                    <button
                        type="button"
                        onClick={dismiss}
                        className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted active:bg-muted/70"
                        aria-label={`Close ${title.toLowerCase()}`}
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Body */}
                <div className="min-h-0 flex-1 overflow-y-auto">
                    {children}
                </div>
            </div>
        </>
    );
};

/* ------------------------------------------------------------------ */
/* Floating tools button + tools/sections sheet                        */
/* ------------------------------------------------------------------ */

export const MobileToolsButton: React.FC = () => {
    const activeTool = useProjectStore(s => s.activeTool);
    const setActiveTool = useProjectStore(s => s.setActiveTool);
    const sidebarView = useProjectStore(s => s.sidebarView);
    const setSidebarView = useProjectStore(s => s.setSidebarView);
    const preferences = useProjectStore(s => s.preferences);
    const setMeasurementSystem = useProjectStore(s => s.setMeasurementSystem);
    const { theme, setTheme } = useTheme();
    const [open, setOpen] = useState(false);

    const ActiveIcon = TOOLS.find(t => t.id === activeTool)?.icon ?? MousePointer;

    const pickTool = (tool: ToolType) => {
        setActiveTool(tool);
        // Tools live on the canvas; leave any full-screen section view.
        if (sidebarView === 'estimates' || sidebarView === 'templates') setSidebarView(null);
        setOpen(false); // auto-close on pick
    };

    const pickSection = (view: SectionView) => {
        // Tapping the active section returns to the plan.
        setSidebarView(sidebarView === view ? null : view);
        setOpen(false);
    };

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className="pointer-events-auto absolute left-2 top-2 z-30 flex size-11 items-center justify-center rounded-full border border-border bg-background/95 text-foreground shadow-lg backdrop-blur"
                aria-label="Tools and views"
            >
                <ActiveIcon className="size-5" />
            </button>

            {open && (
                <MobileSheetShell title="Tools" onClose={() => setOpen(false)}>
                    {/* 9 tools */}
                    <div className="grid grid-cols-3 gap-1.5 p-3 pt-2">
                        {TOOLS.map(tool => (
                            <button
                                key={tool.id}
                                type="button"
                                onClick={() => pickTool(tool.id)}
                                className={cn(
                                    'flex h-14 flex-col items-center justify-center gap-1 rounded-lg text-xs',
                                    activeTool === tool.id
                                        ? 'bg-primary text-primary-foreground'
                                        : 'text-muted-foreground hover:bg-accent active:bg-accent'
                                )}
                            >
                                <tool.icon className="size-5" />
                                {tool.label}
                            </button>
                        ))}
                    </div>

                    {/* Rail sections */}
                    <div className="border-t border-border px-4 pb-1 pt-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Views
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 px-3 pb-3">
                        {SECTIONS.map(section => (
                            <button
                                key={section.id}
                                type="button"
                                onClick={() => pickSection(section.id)}
                                className={cn(
                                    'flex h-14 flex-col items-center justify-center gap-1 rounded-lg text-xs',
                                    sidebarView === section.id
                                        ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                                        : 'text-muted-foreground hover:bg-accent active:bg-accent'
                                )}
                            >
                                <section.icon className="size-5" />
                                {section.label}
                            </button>
                        ))}
                    </div>

                    {/* Rail settings: units + theme */}
                    <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2">
                        <button
                            type="button"
                            onClick={() => setMeasurementSystem(
                                (preferences?.measurementSystem || 'imperial') === 'imperial' ? 'metric' : 'imperial'
                            )}
                            className="flex h-11 items-center gap-2 rounded-full px-3 text-sm text-muted-foreground hover:bg-accent active:bg-accent"
                        >
                            <Ruler className="size-4" />
                            {(preferences?.measurementSystem || 'imperial') === 'metric' ? 'Metric' : 'Imperial'}
                        </button>
                        <div className="flex items-center gap-1">
                            {([
                                { id: 'light', icon: Sun },
                                { id: 'dark', icon: Moon },
                                { id: 'system', icon: Monitor },
                            ] as const).map(t => (
                                <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => setTheme(t.id)}
                                    className={cn(
                                        'flex size-11 items-center justify-center rounded-full',
                                        theme === t.id
                                            ? 'bg-accent text-accent-foreground'
                                            : 'text-muted-foreground hover:bg-accent/50'
                                    )}
                                    aria-label={`${t.id} theme`}
                                >
                                    <t.icon className="size-4" />
                                </button>
                            ))}
                        </div>
                    </div>
                </MobileSheetShell>
            )}
        </>
    );
};

/* ------------------------------------------------------------------ */
/* Pages / Projects bottom sheet                                       */
/* ------------------------------------------------------------------ */

const MobilePagesList: React.FC<{ onNavigate: () => void }> = ({ onNavigate }) => {
    const currentProject = useProjectStore(s => s.currentProject);
    const currentPageId = useProjectStore(s => s.currentPageId);
    const setCurrentPageId = useProjectStore(s => s.setCurrentPageId);

    if (!currentProject || currentProject.pdfs.length === 0) {
        return (
            <div className="px-4 py-8 text-center text-xs text-muted-foreground">
                No PDFs uploaded yet.
            </div>
        );
    }

    return (
        <div className="space-y-1 p-2">
            {currentProject.pdfs.map(pdf => (
                <React.Fragment key={pdf.id}>
                    <div className="flex items-center gap-2 px-2 pt-2 text-sm font-semibold">
                        <span className="min-w-0 flex-1 truncate" title={pdf.name}>{pdf.name}</span>
                        <span className="flex-none text-xs font-normal text-muted-foreground">{pdf.pageCount} pgs</span>
                    </div>
                    {Array.from({ length: pdf.pageCount || 1 }, (_, pageIndex) => {
                        const pageId = `${pdf.id}:${pageIndex}`;
                        const isActive = currentPageId === pageId;
                        const pageName = currentProject.pageMetadata?.[pageId]?.name || `Page ${pageIndex + 1}`;
                        const hasMarkups = (currentProject.markups[pageId]?.length || 0) > 0;
                        return (
                            <button
                                key={pageId}
                                type="button"
                                onClick={() => {
                                    setCurrentPageId(pageId);
                                    onNavigate();
                                }}
                                className={cn(
                                    'flex h-11 w-full items-center gap-2 rounded-md px-3 text-sm',
                                    isActive
                                        ? 'bg-accent text-accent-foreground'
                                        : 'text-muted-foreground hover:bg-muted active:bg-muted'
                                )}
                            >
                                <span className="min-w-0 flex-1 truncate text-left">{pageName}</span>
                                {hasMarkups && (
                                    <span
                                        className="size-2 flex-none rounded-full"
                                        style={{ backgroundColor: '#FF2B00' }}
                                        aria-label="Has takeoffs"
                                    />
                                )}
                            </button>
                        );
                    })}
                </React.Fragment>
            ))}
        </div>
    );
};

/**
 * Bottom sheet hosting the Pages and Projects sidebar sections on phones.
 * Properties is handled by MobilePropertiesSheet; Templates and Estimates
 * render their own full-screen views from AppLayout.
 */
export const MobileSidebarSheet: React.FC = () => {
    const isSmall = useIsSmallScreen();
    const sidebarView = useProjectStore(s => s.sidebarView);
    const setSidebarView = useProjectStore(s => s.setSidebarView);
    const currentProjectId = useProjectStore(s => s.currentProject?.id);

    const isOpen = isSmall && (sidebarView === 'pages' || sidebarView === 'projects');

    // Loading a different project from the sheet returns to the plan.
    const lastProjectId = useRef(currentProjectId);
    useEffect(() => {
        if (isOpen && sidebarView === 'projects' && currentProjectId !== lastProjectId.current) {
            setSidebarView(null);
        }
        lastProjectId.current = currentProjectId;
    }, [currentProjectId, isOpen, sidebarView, setSidebarView]);

    if (!isOpen) return null;

    const close = () => setSidebarView(null);

    return (
        <MobileSheetShell title={sidebarView === 'pages' ? 'Pages' : 'Projects'} onClose={close}>
            {sidebarView === 'pages' ? (
                <MobilePagesList onNavigate={close} />
            ) : (
                <ProjectsView />
            )}
        </MobileSheetShell>
    );
};

/* ------------------------------------------------------------------ */
/* Markup table: bottom chip + half-screen sheet                       */
/* ------------------------------------------------------------------ */

export const MobileMarkupBar: React.FC = () => {
    const currentProject = useProjectStore(s => s.currentProject);
    const currentPageId = useProjectStore(s => s.currentPageId);
    const pageMetadata = useProjectStore(s => s.currentProject?.pageMetadata);
    const sidebarView = useProjectStore(s => s.sidebarView);
    const [open, setOpen] = useState(false);

    const pageId = currentPageId || 'default';
    const pageMarkups = currentProject?.markups[pageId];
    const pixelsPerFoot = pageMetadata?.[pageId]?.scale?.pixelsPerFoot || 1;

    const summary = useMemo(
        () => summarizeTakeoff(pageMarkups || [], pixelsPerFoot),
        [pageMarkups, pixelsPerFoot]
    );

    // Editing an item from the table opens the properties sheet; yield to it
    // while it is up so the two sheets never stack, and come back to the
    // table when it closes (derived, not synced state).
    const sheetOpen = open && sidebarView !== 'properties';

    if (!currentProject || !currentPageId) return null;

    // Half-screen table, matching the sheet's max height.
    const tableHeight = Math.round(
        (typeof window !== 'undefined' ? window.innerHeight : 800) * 0.5
    );

    return (
        <>
            {!sheetOpen && (
                <button
                    type="button"
                    onClick={() => setOpen(true)}
                    className="pointer-events-auto fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 z-30 flex h-11 -translate-x-1/2 items-center gap-2 rounded-full border border-border bg-background/95 px-4 shadow-lg backdrop-blur"
                    aria-label="Open markup list"
                >
                    <List className="size-4 text-muted-foreground" />
                    <span className="text-sm font-medium">
                        {summary.count} {summary.count === 1 ? 'markup' : 'markups'}
                    </span>
                    {summary.totalCost > 0 && (
                        <span className="font-mono text-xs tabular-nums text-muted-foreground">
                            ${summary.totalCost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                    )}
                    <ChevronUp className="size-4 text-muted-foreground" />
                </button>
            )}

            {sheetOpen && (
                <MobileSheetShell
                    title={
                        summary.totalCost > 0
                            ? `Markups · $${summary.totalCost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                            : 'Markups'
                    }
                    onClose={() => setOpen(false)}
                    maxHeight="60vh"
                >
                    <MarkupListPanel
                        height={tableHeight}
                        isCollapsed={false}
                        onToggleCollapse={() => setOpen(false)}
                    />
                </MobileSheetShell>
            )}
        </>
    );
};
