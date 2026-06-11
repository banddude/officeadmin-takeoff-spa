/**
 * MobilePropertiesSheet — bottom sheet that replaces the left sidebar properties
 * panel on small screens (phones in portrait).
 *
 * Rendered from AppLayout alongside MobileTakeoffBar. Controlled by the store's
 * sidebarView === 'properties' state. Dismisses by tapping the backdrop,
 * dragging down, or tapping the X button.
 *
 * Desktop: never rendered (gated by isSmallScreen()).
 */

import React, { useCallback, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useProjectStore } from '../stores/useProjectStore';
import { PropertiesPanel } from './PropertiesPanel';
import { isSmallScreen } from '../platform/env';

export const MobilePropertiesSheet: React.FC = () => {
    const sidebarView = useProjectStore(s => s.sidebarView);
    const setSidebarView = useProjectStore(s => s.setSidebarView);

    const isOpen = isSmallScreen() && sidebarView === 'properties';

    // Drag-to-dismiss state
    const sheetRef = useRef<HTMLDivElement>(null);
    const dragStartY = useRef<number | null>(null);
    const [dragOffset, setDragOffset] = useState(0);

    const dismiss = useCallback(() => {
        setSidebarView(null);
        setDragOffset(0);
    }, [setSidebarView]);

    const onDragStart = (e: React.PointerEvent) => {
        // Only start drag on the handle bar
        dragStartY.current = e.clientY;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    };

    const onDragMove = (e: React.PointerEvent) => {
        if (dragStartY.current === null) return;
        const delta = e.clientY - dragStartY.current;
        if (delta > 0) setDragOffset(delta);
    };

    const onDragEnd = () => {
        if (dragOffset > 80) {
            dismiss();
        } else {
            setDragOffset(0);
        }
        dragStartY.current = null;
    };

    if (!isOpen) return null;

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
                ref={sheetRef}
                className="pointer-events-auto fixed bottom-0 left-0 right-0 z-50 flex flex-col rounded-t-2xl border-t border-border bg-background shadow-2xl"
                style={{
                    maxHeight: '70vh',
                    transform: `translateY(${dragOffset}px)`,
                    transition: dragOffset === 0 ? 'transform 0.2s ease' : 'none',
                }}
                role="dialog"
                aria-modal="true"
                aria-label="Item properties"
            >
                {/* Drag Handle */}
                <div
                    className="flex flex-none touch-none select-none flex-col items-center py-2"
                    onPointerDown={onDragStart}
                    onPointerMove={onDragMove}
                    onPointerUp={onDragEnd}
                    onPointerCancel={onDragEnd}
                >
                    <div className="h-1 w-10 rounded-full bg-muted-foreground/30" />
                </div>

                {/* Header row */}
                <div className="flex flex-none items-center justify-between border-b border-border px-4 pb-2">
                    <span className="text-sm font-semibold">Item Properties</span>
                    <button
                        type="button"
                        onClick={dismiss}
                        className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted active:bg-muted/70"
                        aria-label="Close properties"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Scrollable content — PropertiesPanel fills the rest */}
                <div className="min-h-0 flex-1 overflow-y-auto">
                    <PropertiesPanel />
                </div>
            </div>
        </>
    );
};

export default MobilePropertiesSheet;
