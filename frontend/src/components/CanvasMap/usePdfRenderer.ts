import { useEffect, useState } from 'react';
import * as PIXI from 'pixi.js';
import { useProjectStore } from '../../stores/useProjectStore';
import type { CanvasHookProps } from './types';
import { RENDER_ZOOM } from '../../utils/scales';
import { buildProtocolUrl } from '../../utils/platformUrl';
import { IS_TAURI } from '../../platform/env';
import * as pdfEngine from '../../platform/pdfEngine';

interface UsePdfRendererProps extends CanvasHookProps {
    isAppReady: boolean;
}

export const usePdfRenderer = ({ refs, fitToScreen, isAppReady }: UsePdfRendererProps) => {
    const { appRef, pdfLayerRef, themeRef, colorMatrixFilterRef } = refs;
    const { currentProject, currentPageId } = useProjectStore();
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        const loadPdf = async () => {
            const app = appRef.current;
            const pdfLayer = pdfLayerRef.current;

            if (!app || !pdfLayer) return;



            if (!currentProject || !currentPageId) {

                pdfLayer.removeChildren();
                return;
            }

            // Standard format: "pdfId:pageIndex" (0-based)
            const parts = currentPageId.split(':');
            if (parts.length < 2) {
                console.warn('[usePdfRenderer] Invalid pageId format:', currentPageId);
                pdfLayer.removeChildren();
                return;
            }

            const pdfId = parts[0];
            const pageIndex = parseInt(parts[1], 10);



            if (isNaN(pageIndex)) {
                console.warn('[usePdfRenderer] Invalid page index:', parts[1], 'fullId:', currentPageId);
                return;
            }

            const zoom = RENDER_ZOOM;
            setIsLoading(true);

            try {
                let sprite: PIXI.Sprite;

                if (IS_TAURI) {
                    // Desktop: rasterized by the Rust backend via custom protocol
                    const url = buildProtocolUrl(`/page/${pdfId}/${pageIndex}.png?zoom=${zoom}`);
                    console.log(`[usePdfRenderer] Loading PDF Page: ${url} (Id: ${pdfId}, Page: ${pageIndex})`);
                    const texture = await PIXI.Assets.load({
                        src: url,
                        data: { crossOrigin: 'anonymous' }
                    });
                    if (!pdfLayerRef.current) {
                        console.warn('[usePdfRenderer] Component unmounted during load');
                        return;
                    }
                    sprite = new PIXI.Sprite(texture);
                } else {
                    // Web: rasterize with pdf.js, hand the canvas to Pixi
                    const { canvas, logicalWidth, logicalHeight } =
                        await pdfEngine.renderPageForDisplay(pdfId, pageIndex, zoom);
                    if (!pdfLayerRef.current) {
                        console.warn('[usePdfRenderer] Component unmounted during load');
                        return;
                    }
                    const texture = PIXI.Texture.from(canvas);
                    sprite = new PIXI.Sprite(texture);
                    // Keep world coordinates identical to desktop even if the
                    // raster was capped for mobile canvas limits.
                    sprite.width = logicalWidth;
                    sprite.height = logicalHeight;
                }

                // Free the previous page's texture (important on iPhone memory budgets)
                for (const child of [...pdfLayer.children]) {
                    if (child instanceof PIXI.Sprite && !IS_TAURI) {
                        child.texture.destroy(true);
                    }
                }
                pdfLayer.removeChildren();

                pdfLayer.addChild(sprite);

                // Dark Mode Filter
                if (themeRef.current === 'dark') {

                    const filter = new PIXI.ColorMatrixFilter();
                    // Invert: 
                    // R' = 1 - R
                    // G' = 1 - G
                    // B' = 1 - B
                    filter.matrix = [
                        -1, 0, 0, 0, 1,
                        0, -1, 0, 0, 1,
                        0, 0, -1, 0, 1,
                        0, 0, 0, 1, 0
                    ];
                    sprite.filters = [filter];
                    colorMatrixFilterRef.current = filter;
                } else {
                    sprite.filters = [];
                    colorMatrixFilterRef.current = null;
                }

                setIsLoading(false);

                if (fitToScreen) {
                    fitToScreen();
                }

            } catch (err) {
                console.error(`[usePdfRenderer] Failed to load PDF page texture (Id: ${pdfId}, Page: ${pageIndex})`, err);
                setIsLoading(false);
            }
        };

        loadPdf();

        return () => {
            // Cleanup current page resources if needed
            // Ideally we'd track the last loaded URL and unload it.
        };
    }, [currentPageId, currentProject?.id, appRef, pdfLayerRef, themeRef, fitToScreen, isAppReady]);

    return { isLoading };
};
