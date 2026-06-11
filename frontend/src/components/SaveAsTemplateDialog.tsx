/**
 * "Save as Template" dialog.
 * Converts the current workspace's count markups into a takeoff_template row
 * via the Books API. Only rendered/active in Books-integrated mode.
 */

import React, { useState } from 'react';
import { Database } from 'lucide-react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { useProjectStore } from '../stores/useProjectStore';
import { isBooksIntegrated } from '../platform/env';
import { saveWorkspaceAsTemplate } from '../platform/takeoffTemplateService';
import { toast } from 'sonner';

interface SaveAsTemplateDialogProps {
    /** Books workspace ID to save. Falls back to currentProject.id if omitted. */
    workspaceId?: string;
}

export const SaveAsTemplateDialog: React.FC<SaveAsTemplateDialogProps> = ({ workspaceId }) => {
    const currentProject = useProjectStore((s) => s.currentProject);
    const [open, setOpen] = useState(false);
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    if (!isBooksIntegrated()) return null;

    const wsId = workspaceId ?? currentProject?.id;
    if (!wsId) return null;

    const handleSave = async () => {
        if (!name.trim() || isSaving) return;
        setIsSaving(true);
        try {
            const result = await saveWorkspaceAsTemplate(wsId, name.trim(), null, description.trim() || undefined);
            toast.success(`Template "${result.name}" saved`);
            setOpen(false);
            setName('');
            setDescription('');
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Failed to save template');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button variant="outline" size="sm" className="w-full gap-2 text-xs">
                    <Database size={14} />
                    Save as Template...
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[420px]">
                <DialogHeader>
                    <DialogTitle>Save as Template</DialogTitle>
                    <DialogDescription>
                        Save the current takeoff items as a reusable template. Zero-quantity
                        copies of all count items will be stored so you can seed future jobs.
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-2">
                    <div className="space-y-1.5">
                        <Label>Template Name</Label>
                        <Input
                            autoFocus
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="e.g. Brite Standard TI"
                            onKeyDown={(e) => e.key === 'Enter' && handleSave()}
                        />
                    </div>
                    <div className="space-y-1.5">
                        <Label className="text-muted-foreground text-xs">Description (optional)</Label>
                        <Input
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="Notes about when to use this template"
                        />
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
                    <Button onClick={handleSave} disabled={!name.trim() || isSaving}>
                        {isSaving ? <><Spinner className="size-4 mr-2" />Saving...</> : 'Save Template'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
