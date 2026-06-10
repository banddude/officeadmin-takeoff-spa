/**
 * CountPointActionSheet - split a single count marker into its own item.
 *
 * When a user taps a count point on the select tool (especially on mobile),
 * this dialog lets them split that marker off into a brand new count item
 * with its own name, group, and color. Or move it to an existing item.
 *
 * The name/group/color fields apply to the NEW item being created,
 * NOT the source item. This way a single tap + rename splits the marker.
 */

import React, { useState, useMemo } from 'react';
import { ArrowRight, Scissors } from 'lucide-react';
import { useProjectStore } from '../stores/useProjectStore';
import { isCountMarkup } from '../types/store';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { ColorPicker } from './properties/ColorPicker';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from './ui/dialog';

interface CountPointActionSheetProps {
    open: boolean;
    onClose: () => void;
}

export const CountPointActionSheet: React.FC<CountPointActionSheetProps> = ({
    open,
    onClose,
}) => {
    const currentProject = useProjectStore(s => s.currentProject);
    const currentPageId = useProjectStore(s => s.currentPageId);
    const selectedMarkupIds = useProjectStore(s => s.selectedMarkupIds);
    const selectedPointIndices = useProjectStore(s => s.selectedPointIndices);
    const moveCountPoints = useProjectStore(s => s.moveCountPoints);

    const pageId = currentPageId || 'default';
    const pageMarkups = currentProject?.markups[pageId] || [];

    // The selected count markup and which point indices are selected
    const { sourceMarkup, pointIdxs } = useMemo(() => {
        const markupId = selectedMarkupIds[0];
        if (!markupId) return { sourceMarkup: null, pointIdxs: [] };
        const markup = pageMarkups.find(m => m.id === markupId);
        const indices = selectedPointIndices[markupId] || [];
        return { sourceMarkup: markup ?? null, pointIdxs: indices };
    }, [selectedMarkupIds, selectedPointIndices, pageMarkups]);

    // Other count items on this page (not the selected one)
    const otherCountItems = useMemo(
        () => pageMarkups.filter(m => isCountMarkup(m) && m.id !== sourceMarkup?.id),
        [pageMarkups, sourceMarkup?.id]
    );

    // Properties for the NEW item the point will be split into
    const [newName, setNewName] = useState('');
    const [newGroup, setNewGroup] = useState('');
    const [newColor, setNewColor] = useState('#3b82f6');

    // Pre-fill from source when source changes
    React.useEffect(() => {
        if (sourceMarkup?.type === 'count') {
            const p = sourceMarkup.properties as { name?: string; group?: string; color?: string };
            setNewName('');
            setNewGroup(p.group || '');
            setNewColor(p.color || '#3b82f6');
        }
    }, [sourceMarkup?.id]);

    if (!sourceMarkup || sourceMarkup.type !== 'count') return null;

    const sourceProps = sourceMarkup.properties as {
        name?: string;
        group?: string;
        color?: string;
        count?: number;
    };

    const totalPoints = sourceMarkup.paths[0]?.length ?? 0;
    const pointLabel = pointIdxs.length > 0
        ? pointIdxs.map(i => i + 1).join(', ')
        : '?';

    const handleSplitToNew = () => {
        moveCountPoints(sourceMarkup.id, pointIdxs, null, {
            name: newName,
            group: newGroup,
            color: newColor,
        });
        onClose();
    };

    const handleMoveToExisting = (targetId: string) => {
        moveCountPoints(sourceMarkup.id, pointIdxs, targetId);
        onClose();
    };

    return (
        <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
            <DialogContent className="max-w-sm max-h-[80vh] sm:max-w-md">
                <DialogHeader className="pb-2">
                    <DialogTitle className="flex items-center gap-2 text-base">
                        <Scissors className="size-4 text-muted-foreground" />
                        Split from {sourceProps.name || 'Unnamed'}
                        <span className="text-sm font-normal text-muted-foreground">
                            (point {pointLabel} of {totalPoints})
                        </span>
                    </DialogTitle>
                    <DialogDescription>
                        Set the name and group for the new item, then split.
                    </DialogDescription>
                </DialogHeader>

                <div className="overflow-y-auto space-y-4">
                    {/* Fields for the NEW item */}
                    <div className="space-y-1.5">
                        <Label className="text-xs">New item name</Label>
                        <Input
                            value={newName}
                            onChange={(e) => setNewName(e.target.value)}
                            className="h-8 text-sm"
                            placeholder="e.g. Data Drop"
                            autoFocus
                        />
                    </div>

                    <div className="space-y-1.5">
                        <Label className="text-xs">Group</Label>
                        <Input
                            value={newGroup}
                            onChange={(e) => setNewGroup(e.target.value)}
                            className="h-8 text-sm"
                            placeholder="Ungrouped"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <Label className="text-xs">Color</Label>
                        <ColorPicker
                            value={newColor}
                            onChange={setNewColor}
                        />
                    </div>

                    {/* Split button - primary action */}
                    <Button
                        className="w-full gap-2"
                        onClick={handleSplitToNew}
                    >
                        <Scissors className="size-4" />
                        Split to new item
                    </Button>

                    {/* Or move to existing */}
                    {otherCountItems.length > 0 && (
                        <div className="pt-2 border-t">
                            <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                Or move to existing item
                            </Label>

                            <div className="mt-2 space-y-1">
                                {otherCountItems.map(item => {
                                    const itemProps = item.properties as {
                                        name?: string;
                                        group?: string;
                                        color?: string;
                                    };
                                    const qty = item.paths[0]?.length ?? 0;
                                    return (
                                        <Button
                                            key={item.id}
                                            variant="outline"
                                            className="w-full justify-start gap-2 h-10"
                                            onClick={() => handleMoveToExisting(item.id)}
                                        >
                                            <span
                                                className="size-2.5 shrink-0 rounded-full"
                                                style={{ backgroundColor: itemProps.color || '#888' }}
                                            />
                                            <span className="truncate flex-1 text-left">
                                                {itemProps.name || 'Unnamed'}
                                                {itemProps.group ? (
                                                    <span className="text-muted-foreground"> · {itemProps.group}</span>
                                                ) : null}
                                            </span>
                                            <span className="font-mono text-xs tabular-nums text-muted-foreground">
                                                {qty}
                                            </span>
                                            <ArrowRight className="size-3.5 text-muted-foreground" />
                                        </Button>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
};
