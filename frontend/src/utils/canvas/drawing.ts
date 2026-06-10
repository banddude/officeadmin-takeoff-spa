/**
 * Canvas Drawing Utilities
 * Pure utility functions for drawing shapes on PIXI Graphics
 */
import * as PIXI from 'pixi.js';

export interface Point {
    x: number;
    y: number;
}

/**
 * Draws a shape (circle, square, or triangle) at the specified position
 */
export const drawShape = (
    g: PIXI.Graphics,
    x: number,
    y: number,
    shape: string,
    size: number,
    color: string | number,
    isSelected: boolean
): void => {
    // Safety check
    if (!g || g.destroyed) return;

    const fillAlpha = 1;
    const colorValue = typeof color === 'string'
        ? PIXI.Color.shared.setValue(color).toNumber()
        : color;

    if (drawElectricalPlanSymbol(g, x, y, shape, size, colorValue, isSelected)) {
        return;
    }

    // PixiJS v8: Draw shape first, then chain fill/stroke
    if (shape === 'square') {
        g.rect(x - size, y - size, size * 2, size * 2);
    } else if (shape === 'triangle') {
        const h = size * Math.sqrt(3);
        g.poly([
            x, y - h / 1.5,
            x - size, y + h / 2,
            x + size, y + h / 2
        ]);
    } else {
        g.circle(x, y, size);
    }

    // Apply fill and stroke after drawing shape
    g.fill({ color: colorValue, alpha: fillAlpha });
    if (isSelected) {
        g.stroke({ width: 0.5, color: 0x2563eb });
    }
};

const strokeSymbol = (g: PIXI.Graphics, width: number, color: number): void => {
    g.stroke({ width, color, alpha: 1, cap: 'round', join: 'round' });
};

const drawElectricalPlanSymbol = (
    g: PIXI.Graphics,
    x: number,
    y: number,
    shape: string,
    size: number,
    color: number,
    isSelected: boolean
): boolean => {
    const r = size * 1.05;
    const w = Math.max(1.1, size * 0.14);
    const selectedWidth = isSelected ? w * 1.8 : w;

    switch (shape) {
        case 'receptacle':
            // US plan duplex receptacle: circle with two parallel lines
            // passing through and extending beyond the circle
            g.circle(x, y, r * 0.85).fill({ color: 0xffffff, alpha: 0.92 }).stroke({ width: selectedWidth, color });
            [-0.3, 0.3].forEach(offset => {
                g.moveTo(x - r * 1.25, y + r * offset).lineTo(x + r * 1.25, y + r * offset);
                strokeSymbol(g, w, color);
            });
            return true;
        case 'quad':
            // Fourplex: circle with a # through it (two horizontal, two vertical lines)
            g.circle(x, y, r * 0.85).fill({ color: 0xffffff, alpha: 0.92 }).stroke({ width: selectedWidth, color });
            [-0.35, 0.35].forEach(offset => {
                g.moveTo(x - r * 1.25, y + r * offset).lineTo(x + r * 1.25, y + r * offset);
                strokeSymbol(g, w, color);
                g.moveTo(x + r * offset, y - r * 1.25).lineTo(x + r * offset, y + r * 1.25);
                strokeSymbol(g, w, color);
            });
            return true;
        case 'switch':
            g.circle(x, y, r * 0.78).fill({ color: 0xffffff, alpha: 0.92 }).stroke({ width: selectedWidth, color });
            g.moveTo(x - r * 0.6, y + r * 0.45).lineTo(x + r * 0.55, y - r * 0.45);
            strokeSymbol(g, w, color);
            return true;
        case 'light':
            g.circle(x, y, r).fill({ color: 0xffffff, alpha: 0.92 }).stroke({ width: selectedWidth, color });
            g.moveTo(x - r * 0.6, y - r * 0.6).lineTo(x + r * 0.6, y + r * 0.6);
            strokeSymbol(g, w, color);
            g.moveTo(x + r * 0.6, y - r * 0.6).lineTo(x - r * 0.6, y + r * 0.6);
            strokeSymbol(g, w, color);
            return true;
        case 'panel':
            g.rect(x - r * 0.75, y - r, r * 1.5, r * 2).fill({ color: 0xffffff, alpha: 0.92 }).stroke({ width: selectedWidth, color });
            [-0.35, 0, 0.35].forEach(offset => {
                g.moveTo(x + r * offset, y - r * 0.65).lineTo(x + r * offset, y + r * 0.65);
                strokeSymbol(g, w, color);
            });
            return true;
        case 'junction':
            g.rect(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6).fill({ color: 0xffffff, alpha: 0.92 }).stroke({ width: selectedWidth, color });
            g.moveTo(x - r * 0.45, y - r * 0.45).lineTo(x + r * 0.45, y + r * 0.45);
            strokeSymbol(g, w, color);
            g.moveTo(x + r * 0.45, y - r * 0.45).lineTo(x - r * 0.45, y + r * 0.45);
            strokeSymbol(g, w, color);
            return true;
        case 'data':
            // US plan data/comm outlet: triangle with left half filled
            g.poly([x, y - r, x + r * 0.95, y + r * 0.7, x - r * 0.95, y + r * 0.7]).fill({ color: 0xffffff, alpha: 0.92 }).stroke({ width: selectedWidth, color });
            g.poly([x, y - r, x, y + r * 0.7, x - r * 0.95, y + r * 0.7]).fill({ color, alpha: 1 });
            return true;
        case 'fan':
            g.circle(x, y, r).fill({ color: 0xffffff, alpha: 0.92 }).stroke({ width: selectedWidth, color });
            for (let i = 0; i < 3; i += 1) {
                const angle = (Math.PI * 2 * i) / 3 - Math.PI / 2;
                g.moveTo(x, y).lineTo(x + Math.cos(angle) * r * 0.75, y + Math.sin(angle) * r * 0.75);
                strokeSymbol(g, w, color);
            }
            return true;
        case 'floorbox':
            g.rect(x - r, y - r, r * 2, r * 2).fill({ color: 0xffffff, alpha: 0.92 }).stroke({ width: selectedWidth, color });
            g.circle(x, y, r * 0.45).stroke({ width: w, color });
            return true;
        default:
            return false;
    }
};

/**
 * Draws a dashed line between two points
 * Fixes texture stretching issues by drawing individual segments
 */
export const drawDashedLine = (
    g: PIXI.Graphics,
    p1: Point,
    p2: Point,
    color: string | number,
    width: number = 1,
    dashLen: number = 5,
    gapLen: number = 5
): void => {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    const count = Math.floor(len / (dashLen + gapLen));
    const colorValue = typeof color === 'string'
        ? PIXI.Color.shared.setValue(color).toNumber()
        : color;

    // Draw segments
    for (let i = 0; i < count; i++) {
        const t1 = i * (dashLen + gapLen) / len;
        const t2 = (i * (dashLen + gapLen) + dashLen) / len;

        g.moveTo(p1.x + dx * t1, p1.y + dy * t1);
        g.lineTo(p1.x + dx * t2, p1.y + dy * t2);
        g.stroke({ width: width, color: colorValue });
    }

    // Final segment if space remains
    const lastT = count * (dashLen + gapLen) / len;
    if (lastT < 1) {
        const tEnd = Math.min(1, lastT + (dashLen / len));
        g.moveTo(p1.x + dx * lastT, p1.y + dy * lastT);
        g.lineTo(p1.x + dx * tEnd, p1.y + dy * tEnd);
        g.stroke({ width: width, color: colorValue });
    }
};
