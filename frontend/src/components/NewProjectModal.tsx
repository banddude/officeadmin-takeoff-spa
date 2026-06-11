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
import { Label } from './ui/label';
import { FileSelectionView } from './FileSelectionView';
import { Spinner } from './ui/spinner';
import { pickPdfFiles, pickedKey, pickedToUpload, type PickedPdf } from '../platform/filePicker';
import { isBooksIntegrated } from '../platform/env';
import { listTemplates, createWorkspaceFromTemplate, type TakeoffTemplateSummary } from '../platform/takeoffTemplateService';

export const NewProjectModal: React.FC = () => {
    const showNewProjectWizard = useProjectStore(useCallback(s => s.showNewProjectWizard, []));
    const setShowNewProjectWizard = useProjectStore(useCallback(s => s.setShowNewProjectWizard, []));
    const createProject = useProjectStore(useCallback(s => s.createProject, []));
    const uploadPdfs = useProjectStore(useCallback(s => s.uploadPdfs, []));
    const saveProjectAs = useProjectStore(useCallback(s => s.saveProjectAs, []));
    const setShowWelcomeModal = useProjectStore(useCallback(s => s.setShowWelcomeModal, []));

    const [wizardStep, setWizardStep] = useState<'name' | 'template' | 'files'>('name');
    const [selectedFiles, setSelectedFiles] = useState<PickedPdf[]>([]);
    const [projectName, setProjectName] = useState('');
    const [isProcessing, setIsProcessing] = useState(false);

    // Template selection (Books-integrated mode only)
    const [templates, setTemplates] = useState<TakeoffTemplateSummary[]>([]);
    const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
    const [isLoadingTemplates, setIsLoadingTemplates] = useState(false);

    // Reset wizard when dialog opens
    useEffect(() => {
        if (showNewProjectWizard) {
            setWizardStep('name');
            setProjectName('');
            setSelectedFiles([]);
            setIsProcessing(false);
            setSelectedTemplateId(null);
            setTemplates([]);
        }
    }, [showNewProjectWizard]);

    // Load templates when advancing to the template step
    useEffect(() => {
        if (wizardStep === 'template' && isBooksIntegrated() && templates.length === 0) {
            setIsLoadingTemplates(true);
            listTemplates()
                .then(setTemplates)
                .catch(() => setTemplates([]))
                .finally(() => setIsLoadingTemplates(false));
        }
    }, [wizardStep, templates.length]);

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
            // If a template is selected in Books-integrated mode, create the
            // workspace server-side (pre-seeded) and then load it locally.
            if (selectedTemplateId && isBooksIntegrated()) {
                await createWorkspaceFromTemplate(projectName.trim(), selectedTemplateId);
                // Fall through: local project still gets created; the workspace
                // will sync on next open via the Books persistence layer.
            }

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
                    <DialogTitle>
                        {wizardStep === 'name' ? 'Create New Project' :
                         wizardStep === 'template' ? 'Start from Template' :
                         'Add Documents'}
                    </DialogTitle>
                    <DialogDescription>
                        {wizardStep === 'name'
                            ? 'Enter a name for your new takeoff project.'
                            : wizardStep === 'template'
                            ? 'Optionally seed this project from a saved template (zero-quantity items pre-loaded).'
                            : 'Select PDF drawings to include in this project.'}
                    </DialogDescription>
                </DialogHeader>

                <div className="py-4">
                    {wizardStep === 'name' && (
                        <Input
                            autoFocus
                            placeholder="e.g. Residential Complex B"
                            value={projectName}
                            onChange={(e) => setProjectName(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    isBooksIntegrated()
                                        ? setWizardStep('template')
                                        : setWizardStep('files');
                                }
                            }}
                        />
                    )}

                    {wizardStep === 'template' && (
                        <div className="space-y-3">
                            {isLoadingTemplates ? (
                                <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
                                    <Spinner className="size-4" />
                                    Loading templates...
                                </div>
                            ) : templates.length === 0 ? (
                                <p className="text-sm text-muted-foreground py-2">
                                    No templates saved yet. You can save any takeoff as a template from the estimates panel.
                                </p>
                            ) : (
                                <div className="space-y-2">
                                    <Label className="text-xs text-muted-foreground">Select a template (optional)</Label>
                                    {templates.map((t) => (
                                        <button
                                            key={t.id}
                                            onClick={() => setSelectedTemplateId(prev => prev === t.id ? null : t.id)}
                                            className={`w-full text-left p-3 rounded-lg border text-sm transition-colors ${
                                                selectedTemplateId === t.id
                                                    ? 'border-primary bg-primary/5'
                                                    : 'border-border hover:bg-muted/50'
                                            }`}
                                        >
                                            <div className="font-medium">{t.name}</div>
                                            {t.description && (
                                                <div className="text-xs text-muted-foreground mt-0.5">{t.description}</div>
                                            )}
                                            <div className="text-xs text-muted-foreground mt-0.5">
                                                {t.sectionCount} section{t.sectionCount !== 1 ? 's' : ''}
                                                {t.isDefault ? ' · Default' : ''}
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {wizardStep === 'files' && (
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
                        <Button variant="ghost" onClick={() => setWizardStep(isBooksIntegrated() ? 'template' : 'name')}>Back</Button>
                    ) : wizardStep === 'template' ? (
                        <Button variant="ghost" onClick={() => setWizardStep('name')}>Back</Button>
                    ) : (
                        <Button variant="ghost" onClick={() => setShowNewProjectWizard(false)}>Cancel</Button>
                    )}

                    {/* Next / Create */}
                    {wizardStep === 'name' ? (
                        <Button
                            onClick={() => isBooksIntegrated() ? setWizardStep('template') : setWizardStep('files')}
                            disabled={!projectName.trim()}
                        >
                            Next
                            <ChevronRight size={16} className="ml-1" />
                        </Button>
                    ) : wizardStep === 'template' ? (
                        <Button onClick={() => setWizardStep('files')}>
                            {selectedTemplateId ? 'Use Template' : 'Skip'}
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
