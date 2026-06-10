import React, { useState, useEffect, useCallback } from 'react';
import { ChevronRight } from 'lucide-react';
import { useProjectStore } from '../stores/useProjectStore';
import { Button } from './ui/button';
import { Input } from './ui/input';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter
} from './ui/dialog';
import { FileSelectionView } from './FileSelectionView';
import { Spinner } from './ui/spinner';
import { pickPdfFiles, pickedKey, pickedToUpload, type PickedPdf } from '../platform/filePicker';

export const NewProjectModal: React.FC = () => {
    const showNewProjectWizard = useProjectStore(useCallback(s => s.showNewProjectWizard, []));
    const setShowNewProjectWizard = useProjectStore(useCallback(s => s.setShowNewProjectWizard, []));
    const createProject = useProjectStore(useCallback(s => s.createProject, []));
    const uploadPdfs = useProjectStore(useCallback(s => s.uploadPdfs, []));
    const saveProjectAs = useProjectStore(useCallback(s => s.saveProjectAs, []));
    const setShowWelcomeModal = useProjectStore(useCallback(s => s.setShowWelcomeModal, []));

    const [wizardStep, setWizardStep] = useState<'name' | 'files'>('name');
    const [selectedFiles, setSelectedFiles] = useState<PickedPdf[]>([]);
    const [projectName, setProjectName] = useState('');
    const [isProcessing, setIsProcessing] = useState(false);

    // Reset wizard when dialog opens
    useEffect(() => {
        if (showNewProjectWizard) {
            setWizardStep('name');
            setProjectName('');
            setSelectedFiles([]);
            setIsProcessing(false);
        }
    }, [showNewProjectWizard]);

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

    const handleCreateProject = async () => {
        if (isProcessing) return;
        setIsProcessing(true);

        try {
            createProject(projectName.trim());

            if (selectedFiles.length > 0) {
                await uploadPdfs(selectedFiles.map(pickedToUpload));
            }

            // Enforce file association: Prompt to save immediately
            // This ensures every project is backed by a .ptf file
            await saveProjectAs();

            setShowNewProjectWizard(false);
            // Also close welcome modal if it was open
            setShowWelcomeModal(false);
        } catch (error) {
            console.error("Failed to create project:", error);
        } finally {
            setIsProcessing(false);
        }
    };

    return (
        <Dialog open={showNewProjectWizard} onOpenChange={setShowNewProjectWizard}>
            <DialogContent className="sm:max-w-[500px]">
                <DialogHeader>
                    <DialogTitle>{wizardStep === 'name' ? 'Create New Project' : 'Add Documents'}</DialogTitle>
                    <DialogDescription>
                        {wizardStep === 'name'
                            ? 'Enter a name for your new takeoff project.'
                            : 'Select PDF drawings to include in this project.'}
                    </DialogDescription>
                </DialogHeader>

                <div className="py-4">
                    {wizardStep === 'name' ? (
                        <Input
                            autoFocus
                            placeholder="e.g. Residential Complex B"
                            value={projectName}
                            onChange={(e) => setProjectName(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && setWizardStep('files')}
                        />
                    ) : (
                        <FileSelectionView
                            selectedPaths={selectedFiles.map(pickedKey)}
                            onAddFiles={handleAddFiles}
                            onRemoveFile={handleRemoveFile}
                        />
                    )}
                </div>

                <DialogFooter className="flex justify-between sm:justify-between">
                    {/* Back / Cancel */}
                    {wizardStep === 'files' ? (
                        <Button variant="ghost" onClick={() => setWizardStep('name')}>Back</Button>
                    ) : (
                        <Button variant="ghost" onClick={() => setShowNewProjectWizard(false)}>Cancel</Button>
                    )}

                    {/* Next / Create */}
                    {wizardStep === 'name' ? (
                        <Button onClick={() => setWizardStep('files')} disabled={!projectName.trim()}>
                            Next
                            <ChevronRight size={16} className="ml-1" />
                        </Button>
                    ) : (
                        <Button onClick={handleCreateProject} disabled={isProcessing}>
                            {isProcessing ? (
                                <>
                                    <Spinner className="size-4 mr-2" />
                                    Creating...
                                </>
                            ) : (
                                selectedFiles.length > 0 ? `Create with ${selectedFiles.length} Files` : 'Skip & Create'
                            )}
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
