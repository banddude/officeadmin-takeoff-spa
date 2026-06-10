import React, { useState } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter
} from './ui/dialog';
import { Button } from './ui/button';
import { FileSelectionView } from './FileSelectionView';
import { Spinner } from './ui/spinner';
import { pickPdfFiles, pickedKey, pickedToUpload, type PickedPdf } from '../platform/filePicker';

interface AddPagesModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onUpload: (files: any[]) => Promise<void>;
}

export const AddPagesModal: React.FC<AddPagesModalProps> = ({
    open,
    onOpenChange,
    onUpload
}) => {
    const [selectedFiles, setSelectedFiles] = useState<PickedPdf[]>([]);
    const [isProcessing, setIsProcessing] = useState(false);

    const handleAddFiles = async () => {
        try {
            const picked = await pickPdfFiles();
            if (picked.length > 0) {
                setSelectedFiles(prev => {
                    const existing = new Set(prev.map(pickedKey));
                    return [...prev, ...picked.filter(p => !existing.has(pickedKey(p)))];
                });
            }
        } catch (err) {
            console.error('File selection error:', err);
        }
    };

    const handleRemoveFile = (keyToRemove: string) => {
        setSelectedFiles(prev => prev.filter(p => pickedKey(p) !== keyToRemove));
    };

    const handleUpload = async () => {
        if (selectedFiles.length === 0) return;
        setIsProcessing(true);
        try {
            await onUpload(selectedFiles.map(pickedToUpload));
            setSelectedFiles([]);
            onOpenChange(false);
        } catch (error) {
            console.error("Failed to upload pages:", error);
        } finally {
            setIsProcessing(false);
        }
    };

    const handleClose = (isOpen: boolean) => {
        if (!isOpen) {
            setSelectedFiles([]);
            setIsProcessing(false);
        }
        onOpenChange(isOpen);
    };

    return (
        <Dialog open={open} onOpenChange={handleClose}>
            <DialogContent className="sm:max-w-[500px]">
                <DialogHeader>
                    <DialogTitle>Add Pages</DialogTitle>
                    <DialogDescription>
                        Select PDF drawings to add to this project.
                    </DialogDescription>
                </DialogHeader>

                <div className="py-4">
                    <FileSelectionView
                        selectedPaths={selectedFiles.map(pickedKey)}
                        onAddFiles={handleAddFiles}
                        onRemoveFile={handleRemoveFile}
                    />
                </div>

                <DialogFooter>
                    <Button variant="ghost" onClick={() => handleClose(false)} disabled={isProcessing}>Cancel</Button>
                    <Button onClick={handleUpload} disabled={isProcessing || selectedFiles.length === 0}>
                        {isProcessing ? (
                            <>
                                <Spinner className="size-4 mr-2" />
                                Adding...
                            </>
                        ) : (
                            `Add ${selectedFiles.length > 0 ? selectedFiles.length : ''} Files`
                        )}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
