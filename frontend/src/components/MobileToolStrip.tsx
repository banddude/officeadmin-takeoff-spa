/**
 * MobileToolStrip — minimal floating strip shown during area/linear/draw tools
 * on mobile. Shows the active tool name, undo, and a Done button that returns
 * to the select tool.
 */
import React from 'react';
import { Undo2, Check } from 'lucide-react';
import { useProjectStore } from '../stores/useProjectStore';
import { Button } from './ui/button';

export const MobileToolStrip: React.FC = () => {
    const activeTool = useProjectStore(s => s.activeTool);
    const undo = useProjectStore(s => s.undo);
    const setActiveTool = useProjectStore(s => s.setActiveTool);

    const toolLabel: Record<string, string> = {
        segment: 'Segment',
        linear: 'Linear',
        area: 'Area',
        ruler: 'Ruler',
        note: 'Note',
        draw: 'Draw',
        highlight: 'Highlight',
    };

    return (
        <div className="pointer-events-auto absolute left-1/2 top-2 z-30 flex max-w-[calc(100vw-0.75rem)] -translate-x-1/2 items-center gap-0.5 rounded-full border border-border bg-background/95 px-1.5 py-1.5 shadow-lg backdrop-blur">
            <Button variant="ghost" size="icon" className="size-11 rounded-full" onClick={undo} aria-label="Undo">
                <Undo2 className="size-4" />
            </Button>
            <span className="px-2 text-sm font-medium text-muted-foreground">
                {toolLabel[activeTool] ?? activeTool}
            </span>
            <Button
                size="sm"
                className="h-11 gap-1 rounded-full px-3"
                onClick={() => setActiveTool('select')}
                aria-label="Done"
            >
                <Check className="size-4" />
                Done
            </Button>
        </div>
    );
};

export default MobileToolStrip;
