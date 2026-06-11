import React, { useState } from 'react';
import {
    Spline as SegmentIcon, // Replacement for Ruler (which is now Ruler) or Segment
    Waypoints as LinearIcon, // Replacement for Activity
    VectorSquare as AreaIcon, // Replacement for Square
    Hash,
    Type as NoteIcon, // Replacement for StickyNote
    Pencil,
    Highlighter,
    Save,
    FolderOpen,
    FileText,
    List,
    MousePointer,
    Ruler,
    Search,
    Check,
    X,
} from 'lucide-react';


import { toast } from "sonner";
import { useProjectStore } from '../stores/useProjectStore';
import type { ToolType } from '../stores/useProjectStore';
import { ScaleSelector } from './ScaleSelector';
import { ExportDialog } from './ExportDialog';
import { SearchPanel } from './SearchPanel';
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"


import { Separator } from "@/components/ui/separator"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { isSmallScreen } from '../platform/env';

const tools: { id: ToolType; icon: React.ElementType; label: string }[] = [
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

export const Toolbar: React.FC = () => {
    const {
        currentProject,
        currentPageId,
        activeTool,
        setActiveTool,
        saveProjectAs,
        saveProjectToFile,
        renameProject,
        projectFilePath,
        toggleLegend,
        hasLegendForPage,
        setShowWelcomeModal,
    } = useProjectStore();

    const legendActive = currentPageId ? hasLegendForPage(currentPageId) : false;

    const [showExportModal, setShowExportModal] = useState(false); // Add Export Modal State
    const [showSearch, setShowSearch] = useState(false); // Search panel state
    const [isRenamingProject, setIsRenamingProject] = useState(false);
    const [projectNameDraft, setProjectNameDraft] = useState('');

    const handleOpenProjects = () => {
        setShowWelcomeModal(true);
    };

    const handleSaveProject = async () => {
        try {
            if (projectFilePath) {
                await saveProjectToFile();
                toast.success('Project saved!');
            } else {
                await saveProjectAs();
                toast.success('Project saved!');
            }
        } catch (error) {
            toast.error('Failed to save project');
        }
    };

    const beginProjectRename = () => {
        if (!currentProject) return;
        setProjectNameDraft(currentProject.name);
        setIsRenamingProject(true);
    };

    const commitProjectRename = () => {
        const nextName = projectNameDraft.trim();
        if (!currentProject || !nextName) {
            setProjectNameDraft(currentProject?.name || '');
            setIsRenamingProject(false);
            return;
        }

        if (nextName !== currentProject.name) {
            renameProject(nextName);
            toast.success('Project renamed');
        }
        setIsRenamingProject(false);
    };

    const cancelProjectRename = () => {
        setProjectNameDraft(currentProject?.name || '');
        setIsRenamingProject(false);
    };


    return (
        <TooltipProvider>
            <div className="relative">
            <div className="flex items-center h-12 px-2 sm:px-4 gap-2 bg-background border-b border-border overflow-x-auto overflow-y-hidden [&>*]:shrink-0 [scrollbar-width:none]">
                {/* Scale Selector - Top Left */}
                <ScaleSelector />

                <Separator orientation="vertical" className="h-6" />

                {/* Legend Toggle */}
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button
                            variant={legendActive ? "default" : "ghost"}
                            size="icon"
                            onClick={toggleLegend}
                            disabled={!currentProject}
                            className={cn("h-8 w-8", legendActive && "bg-primary text-primary-foreground")}
                        >
                            <List className="h-4 w-4" />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent>Toggle Legend</TooltipContent>
                </Tooltip>

                <Separator orientation="vertical" className="h-6" />


                {/* Export Button */}
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setShowExportModal(true)}
                            className="h-8 w-8"
                        >
                            <FileText className="h-4 w-4" />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent>Export PDF</TooltipContent>
                </Tooltip>

                <Separator orientation="vertical" className="h-6 mx-2" />

                {/* Project actions */}
                <div className="flex items-center gap-1">
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={handleSaveProject}
                                disabled={!currentProject}
                                className="h-8 w-8"
                            >
                                <Save size={16} />
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent>Save Project</TooltipContent>
                    </Tooltip>

                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Button variant="ghost" size="icon" onClick={handleOpenProjects} className="h-8 w-8">
                                <FolderOpen size={16} />
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent>Projects</TooltipContent>
                    </Tooltip>
                </div>

                {/* Project name — hidden on mobile to save toolbar space */}
                {currentProject && !isSmallScreen() && (
                    <div className="ml-2 flex min-w-[180px] max-w-[360px] flex-1 items-center gap-1">
                        {isRenamingProject ? (
                            <form
                                className="flex min-w-0 flex-1 items-center gap-1"
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    commitProjectRename();
                                }}
                            >
                                <Input
                                    value={projectNameDraft}
                                    onChange={(e) => setProjectNameDraft(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Escape') {
                                            e.preventDefault();
                                            cancelProjectRename();
                                        }
                                    }}
                                    onBlur={commitProjectRename}
                                    autoFocus
                                    className="h-8 min-w-0 flex-1 px-2 text-sm font-semibold"
                                    aria-label="Project name"
                                />
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <Button
                                            type="submit"
                                            variant="ghost"
                                            size="icon"
                                            className="h-8 w-8 flex-none"
                                            onMouseDown={(e) => e.preventDefault()}
                                        >
                                            <Check className="h-4 w-4" />
                                        </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>Save Name</TooltipContent>
                                </Tooltip>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            className="h-8 w-8 flex-none"
                                            onMouseDown={(e) => e.preventDefault()}
                                            onClick={cancelProjectRename}
                                        >
                                            <X className="h-4 w-4" />
                                        </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>Cancel</TooltipContent>
                                </Tooltip>
                            </form>
                        ) : (
                            <>
                                <button
                                    type="button"
                                    className="min-w-0 truncate rounded px-1 py-1 text-left text-sm font-semibold text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                    onDoubleClick={beginProjectRename}
                                    onClick={beginProjectRename}
                                    title={currentProject.name}
                                >
                                    {currentProject.name}
                                </button>
                            </>
                        )}
                    </div>
                )}

                {/* Tool selection — hidden on mobile (use sidebar ToolsGrid instead) */}
                {!isSmallScreen() && (
                    <>
                        <Separator orientation="vertical" className="h-6 mx-2" />
                        <div className="flex items-center gap-1">
                            {tools.map((tool) => (
                                <Tooltip key={tool.id}>
                                    <TooltipTrigger asChild>
                                        <Button
                                            variant={activeTool === tool.id ? "default" : "ghost"}
                                            size="icon"
                                            onClick={() => setActiveTool(tool.id)}
                                            className={cn(
                                                "h-8 w-8",
                                                activeTool === tool.id && "bg-primary text-primary-foreground"
                                            )}
                                        >
                                            <tool.icon size={18} />
                                        </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>{tool.label}</TooltipContent>
                                </Tooltip>
                            ))}
                        </div>
                        <Separator orientation="vertical" className="h-6" />
                    </>
                )}

                {/* Search */}
                {showSearch ? (
                    <SearchPanel isOpen={showSearch} onClose={() => setShowSearch(false)} />
                ) : (
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setShowSearch(true)}
                                disabled={!currentProject}
                                className="h-8 w-8"
                            >
                                <Search className="h-4 w-4" />
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent>Search (Ctrl+F)</TooltipContent>
                    </Tooltip>
                )}

                {/* Export Dialog */}
                <ExportDialog open={showExportModal} onOpenChange={setShowExportModal} />
            </div>
            {/* Mobile scroll affordance — fades right edge to hint scrollability */}
            {isSmallScreen() && (
                <div className="pointer-events-none absolute right-0 top-0 h-full w-8 bg-gradient-to-l from-background to-transparent" />
            )}
            </div>
        </TooltipProvider>
    );
};

export default Toolbar;
