import React, { useCallback, useState, useMemo } from 'react';
import { Sidebar } from './Sidebar';
import Toolbar from './Toolbar';
import MarkupListPanel from './MarkupListPanel';
import CanvasMap from './CanvasMap';
import EstimatesView from './EstimatesView';
import { WelcomeModal } from './WelcomeModal';
import { useProjectStore } from '../stores/useProjectStore';
import { HotkeysManager } from './HotkeysManager';
import { TemplatesView } from './TemplatesView';
import { LoadingOverlay } from './LoadingOverlay';
import { HelpGuideModal } from './HelpGuideModal';
import { NewProjectModal } from './NewProjectModal';
import { AboutModal } from './AboutModal';
// LicenseStatusModal removed for offline authless build
import { useMenuEvents } from '../utils/useMenuEvents';
import { persistenceManager } from '../utils/PersistenceManager';
import { toast } from 'sonner';
import {
    AlertDialog,
    AlertDialogContent,
    AlertDialogHeader,
    AlertDialogFooter,
    AlertDialogTitle,
    AlertDialogDescription,
    AlertDialogAction,
    AlertDialogCancel,
} from '@/components/ui/alert-dialog';
import { Ruler } from 'lucide-react';
import { isSmallScreen, useIsSmallScreen, isBooksIntegrated, IS_TOUCH_DEVICE } from '../platform/env';
import { MobileTakeoffBar } from './MobileTakeoffBar';
import { MobilePropertiesSheet } from './MobilePropertiesSheet';
import { MobileToolStrip } from './MobileToolStrip';
import { MobileToolsButton, MobileSidebarSheet, MobileMarkupBar } from './MobileChrome';

export const AppLayout: React.FC = () => {
    // Reactive small-screen flag: phones get floating chrome (tools button +
    // bottom sheets) instead of the docked sidebar and markup table, so the
    // canvas owns the whole viewport. Desktop layout is unchanged.
    const isSmall = useIsSmallScreen();
    const currentProject = useProjectStore(useCallback(state => state.currentProject, []));
    const sidebarView = useProjectStore(useCallback(state => state.sidebarView, []));
    const activeTool = useProjectStore(useCallback(state => state.activeTool, []));
    const showWelcomeModal = useProjectStore(useCallback(state => state.showWelcomeModal, []));
    const isLoadingProject = useProjectStore(useCallback(state => state.isLoadingProject, []));
    const isUploadingPdfs = useProjectStore(useCallback(state => state.isUploadingPdfs, []));
    const isSaving = useProjectStore(useCallback(state => state.isSaving, []));
    const setShowWelcomeModal = useProjectStore(useCallback(state => state.setShowWelcomeModal, []));
    const setShowNewProjectWizard = useProjectStore(useCallback(state => state.setShowNewProjectWizard, []));
    const openProjectFile = useProjectStore(useCallback(state => state.openProjectFile, []));
    const saveProjectToFile = useProjectStore(useCallback(state => state.saveProjectToFile, []));
    const saveProjectAs = useProjectStore(useCallback(state => state.saveProjectAs, []));
    const undo = useProjectStore(useCallback(state => state.undo, []));
    const redo = useProjectStore(useCallback(state => state.redo, []));
    // showLicenseModal / setShowLicenseModal removed for offline authless build

    // Scale Required Warning Dialog
    const showScaleRequiredWarning = useProjectStore(useCallback(state => state.showScaleRequiredWarning, []));
    const dismissScaleRequiredWarning = useProjectStore(useCallback(state => state.dismissScaleRequiredWarning, []));
    const setHighlightScaleSelector = useProjectStore(useCallback(state => state.setHighlightScaleSelector, []));

    // Help & About Modal State
    const [showHelpGuide, setShowHelpGuide] = useState(false);
    const [showAboutModal, setShowAboutModal] = useState(false);

    // Handler to highlight scale selector
    const handleHighlightScaleSelector = useCallback(() => {
        dismissScaleRequiredWarning();
        setHighlightScaleSelector(true);
        toast.info('Please select a scale from the dropdown or use custom calibration.');
    }, [dismissScaleRequiredWarning, setHighlightScaleSelector]);

    // Menu event handlers - memoized to prevent unnecessary re-renders
    const menuHandlers = useMemo(() => ({
        onNewProject: () => {
            setShowNewProjectWizard(true);
        },
        onOpen: async () => {
            await openProjectFile();
        },
        onSave: async () => {
            const saved = await saveProjectToFile();
            if (saved) {
                toast.success('Project saved!');
            }
        },
        onSaveAs: async () => {
            const saved = await saveProjectAs();
            if (saved) {
                toast.success('Project saved!');
            }
        },
        onUndo: () => {
            undo();
            toast.info('Undo');
        },
        onRedo: () => {
            redo();
            toast.info('Redo');
        },
        onShowHelp: () => setShowHelpGuide(true),
        onLicenseStatus: () => { /* disabled in offline authless build */ },
        onAbout: () => setShowAboutModal(true),
    }), [setShowWelcomeModal, openProjectFile, saveProjectToFile, saveProjectAs, undo, redo]);

    // Listen for native menu events
    useMenuEvents(menuHandlers);

    // Resizing State for Bottom Panel
    const [markupHeight, setMarkupHeight] = React.useState(250);
    // Phones start with the markup list collapsed so the plan fills the screen
    const [isMarkupCollapsed, setIsMarkupCollapsed] = React.useState(() => isSmallScreen());
    const [isResizingMarkup, setIsResizingMarkup] = React.useState(false);
    const minMarkupHeight = 100;
    const collapsedHeight = 44; // Height of toolbar only

    React.useEffect(() => {
        const initStorage = async () => {
            await persistenceManager.init();
        };
        initStorage();
    }, []);

    // Correct sidebar collapsed state after first paint in case the iframe
    // viewport was narrow during module load (embedded Books iframe).
    React.useEffect(() => {
        const store = useProjectStore.getState();
        const shouldBeCollapsed = isSmallScreen();
        if (store.sidebarCollapsed !== shouldBeCollapsed) {
            useProjectStore.setState({ sidebarCollapsed: shouldBeCollapsed });
        }
    }, []); // run once after mount

    // Books-integrated boot: skip the welcome modal and go straight into a
    // workspace. ?workspace=<id> opens that takeoff, ?new=1 starts a fresh
    // one, otherwise the most recently updated workspace (or a fresh one).
    const booksBootRan = React.useRef(false);
    React.useEffect(() => {
        if (!isBooksIntegrated() || booksBootRan.current) return;
        booksBootRan.current = true;

        const boot = async () => {
            const store = useProjectStore.getState();
            const params = new URLSearchParams(window.location.search);
            const workspaceId = params.get('workspace');

            if (workspaceId) {
                store.loadProject(workspaceId);
                return;
            }
            if (params.get('new') === '1') {
                const name = params.get('name')?.trim()
                    || `Takeoff ${new Date().toLocaleDateString()}`;
                store.createProject(name);
                return;
            }
            const index = await persistenceManager.loadAll();
            if (index.length > 0) {
                store.loadProject(index[0].id);
            } else {
                store.createProject(params.get('name')?.trim() || 'Takeoff');
            }
        };
        boot();
    }, []);

    // Pointer events instead of mouse events so the docked panel can also be
    // resized by touch (iPad and other >768px touch devices) — P1-14. Phones
    // don't dock this panel at all anymore (MobileMarkupBar bottom sheet).
    React.useEffect(() => {
        const handlePointerMove = (e: PointerEvent) => {
            if (!isResizingMarkup) return;
            // If we start resizing, auto-expand
            if (isMarkupCollapsed) setIsMarkupCollapsed(false);

            const newHeight = window.innerHeight - e.clientY;
            // Limit max height to 60% of screen to prevent blocking everything
            const maxHeight = window.innerHeight * 0.6;
            setMarkupHeight(Math.max(minMarkupHeight, Math.min(newHeight, maxHeight)));
        };

        const handlePointerUp = () => {
            setIsResizingMarkup(false);
        };

        if (isResizingMarkup) {
            document.addEventListener('pointermove', handlePointerMove);
            document.addEventListener('pointerup', handlePointerUp);
            document.addEventListener('pointercancel', handlePointerUp);
            document.body.style.cursor = 'row-resize';
            document.body.style.userSelect = 'none';
        }

        return () => {
            document.removeEventListener('pointermove', handlePointerMove);
            document.removeEventListener('pointerup', handlePointerUp);
            document.removeEventListener('pointercancel', handlePointerUp);
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
        };
    }, [isResizingMarkup]);

    return (
        <div className="relative w-screen h-screen bg-muted/20 overflow-hidden text-foreground">
            <NewProjectModal />
            {/* Books mode boots straight into a workspace; the Takeoff tab in
                Books is the project picker, so no welcome modal there. */}
            {!isBooksIntegrated() && (currentProject === null || showWelcomeModal) && <WelcomeModal />}
            <AboutModal open={showAboutModal} onOpenChange={setShowAboutModal} />
            <HotkeysManager /> {/* Global Hotkeys Listener */}
            <HelpGuideModal open={showHelpGuide} onOpenChange={setShowHelpGuide} />
            {/* LicenseStatusModal removed for offline authless build */}

            {/* Scale Required Warning Dialog */}
            <AlertDialog open={showScaleRequiredWarning} onOpenChange={(open) => !open && dismissScaleRequiredWarning()}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2">
                            <Ruler className="h-5 w-5 text-primary" />
                            Page Scale Required
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            You need to set a scale for this page before using measurement tools.
                            Select a preset scale or use custom calibration from the scale dropdown.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel onClick={dismissScaleRequiredWarning}>
                            Cancel
                        </AlertDialogCancel>
                        <AlertDialogAction onClick={handleHighlightScaleSelector}>
                            Set Scale
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Loading Overlay */}
            <LoadingOverlay
                isVisible={isLoadingProject}
                message="Loading project..."
            />
            <LoadingOverlay
                isVisible={isUploadingPdfs}
                message="Processing PDFs..."
            />
            <LoadingOverlay
                isVisible={isSaving}
                message="Saving project..."
            />

            {/* LAYER 0: Full Screen Canvas (Fixed Background) */}
            <div className="absolute inset-0 z-0">
                {currentProject ? (
                    <CanvasMap />
                ) : (
                    <div className="w-full h-full bg-muted/20" />
                )}
            </div>

            {/* LAYER 10: UI Overlay (Pass-through clicks to canvas) */}
            <div className="absolute inset-0 z-10 pointer-events-none flex">

                {/* Sidebar - Interactive. Phones replace the rail + panel with
                    the floating MobileToolsButton so the canvas gets the full
                    width. */}
                {!isSmall && (
                    <div className="flex-none pointer-events-auto border-r border-border bg-sidebar">
                        <Sidebar />
                    </div>
                )}

                {/* Main Content Column */}
                <div className="flex flex-1 flex-col overflow-hidden min-w-0">
                    {/* Toolbar - Interactive */}
                    <div className="flex-none pointer-events-auto border-b border-border bg-background">
                        <Toolbar />
                    </div>

                    {/* Middle Spacer (Allows clicks to pass through to Canvas) */}
                    <div className="flex-1 relative min-h-0">
                        {/* Floating tools/views button — replaces the left rail on
                            phones. Stays mounted above the Estimates/Templates
                            overlays (z-30 > z-20) so they can always be exited. */}
                        {isSmall && <MobileToolsButton />}
                        {/* Touch-first counting controls — only shown during count or select tool */}
                        {(IS_TOUCH_DEVICE || isSmallScreen()) &&
                            sidebarView !== 'estimates' && sidebarView !== 'templates' &&
                            (activeTool === 'count' || activeTool === 'select') && (
                                <MobileTakeoffBar />
                            )}
                        {/* Minimal tool strip for non-count tools on mobile */}
                        {(IS_TOUCH_DEVICE || isSmallScreen()) &&
                            sidebarView !== 'estimates' && sidebarView !== 'templates' &&
                            activeTool !== 'count' && activeTool !== 'select' && (
                                <MobileToolStrip />
                            )}
                        {/* If specific views are active, cover the canvas opacity */}
                        {sidebarView === 'estimates' && (
                            <div className="absolute inset-0 z-20 pointer-events-auto bg-background">
                                <EstimatesView />
                            </div>
                        )}
                        {sidebarView === 'templates' && (
                            <div className="absolute inset-0 z-20 pointer-events-auto bg-background">
                                <TemplatesView />
                            </div>
                        )}
                        {/* If normal canvas mode, this div is empty and transparent, letting events pass to Layer 0 */}
                    </div>

                    {/* Bottom Panel (Markup List) - Interactive. Docked on
                        desktop/tablet; phones get the MobileMarkupBar chip +
                        bottom sheet instead so the canvas is never occluded. */}
                    {!isSmall && sidebarView !== 'estimates' && sidebarView !== 'templates' && (
                        <div className="flex-none pointer-events-auto bg-background relative">
                            {/* Resize Handle (pointer events: mouse + touch, P1-14) */}
                            <div
                                className="absolute top-0 left-0 w-full h-1 cursor-row-resize touch-none hover:bg-primary/30 active:bg-primary/50 z-30"
                                onPointerDown={(e) => {
                                    e.preventDefault();
                                    setIsResizingMarkup(true);
                                }}
                            />
                            <div className="border-t border-border">
                                <MarkupListPanel
                                    height={isMarkupCollapsed ? collapsedHeight : markupHeight}
                                    isCollapsed={isMarkupCollapsed}
                                    onToggleCollapse={() => setIsMarkupCollapsed(prev => !prev)}
                                />
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Mobile chrome — phones only, all desktop no-ops */}
            {isSmall && sidebarView !== 'estimates' && sidebarView !== 'templates' && (
                <MobileMarkupBar />
            )}
            <MobileSidebarSheet />

            {/* Mobile properties bottom sheet — rendered above all overlays, desktop no-op */}
            <MobilePropertiesSheet />
        </div>
    );
};

export default AppLayout;
