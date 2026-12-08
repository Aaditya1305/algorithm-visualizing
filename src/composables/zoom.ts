/**
 * zoom.ts – Pure math for pinch-to-zoom and panning on the canvas.
 *
 * The canvas keeps its logical size and is magnified with a CSS transform, so
 * these helpers only deal with numbers: clamp a pan offset to the content
 * bounds, and compute the next viewport from a pinch gesture while keeping the
 * midpoint under the user's fingers fixed.
 */

export interface Viewport {
    scale: number;
    x: number;
    y: number;
}

export interface PinchStart extends Viewport {
    distance: number;
    midX: number;
    midY: number;
}

/** Keep a pan offset inside the visible content for a given scale. */
export function clampPan(
    x: number,
    y: number,
    scale: number,
    width: number,
    height: number,
): { x: number; y: number } {
    return {
        x: Math.min(0, Math.max(width * (1 - scale), x)),
        y: Math.min(0, Math.max(height * (1 - scale), y)),
    };
}

/**
 * Advance a pinch gesture.
 *
 * @param start The viewport and finger geometry captured on touchstart.
 * @param midX Current midpoint of the two touches.
 * @param midY Current midpoint of the two touches.
 * @param distance Current distance between the two touches.
 * @param width Canvas width in CSS pixels.
 * @param height Canvas height in CSS pixels.
 * @param maxScale Upper zoom bound.
 * @returns The clamped next viewport.
 */
export function pinchViewport(
    start: PinchStart,
    midX: number,
    midY: number,
    distance: number,
    width: number,
    height: number,
    maxScale = 4,
): Viewport {
    const scale = Math.min(
        maxScale,
        Math.max(1, (start.scale * distance) / Math.max(1, start.distance)),
    );
    const ratio = scale / start.scale;
    const pan = clampPan(
        midX - (start.midX - start.x) * ratio,
        midY - (start.midY - start.y) * ratio,
        scale,
        width,
        height,
    );
    return { scale, ...pan };
}
