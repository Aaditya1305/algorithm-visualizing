import { describe, expect, it } from "vitest";
import { clampPan, pinchViewport, type PinchStart } from "./zoom";

describe("clampPan", () => {
    it("locks the origin at 1x", () => {
        expect(clampPan(50, 50, 1, 800, 600)).toEqual({ x: 0, y: 0 });
    });

    it("keeps content covering the viewport when zoomed", () => {
        expect(clampPan(100, -100, 2, 800, 600)).toEqual({ x: 0, y: -100 });
        expect(clampPan(-2000, -2000, 2, 800, 600)).toEqual({ x: -800, y: -600 });
    });
});

describe("pinchViewport", () => {
    const start: PinchStart = { scale: 1, x: 0, y: 0, distance: 100, midX: 200, midY: 100 };

    it("keeps the pinch midpoint anchored while zooming", () => {
        const next = pinchViewport(start, 200, 100, 200, 800, 600);
        expect(next.scale).toBe(2);
        // The point under the fingers stays put: mid = x + mid * scale.
        expect(next.x + 200 * next.scale).toBeCloseTo(200);
        expect(next.y + 100 * next.scale).toBeCloseTo(100);
    });

    it("clamps to the supported scale range", () => {
        expect(pinchViewport(start, 0, 0, 10, 800, 600).scale).toBe(1);
        expect(pinchViewport(start, 0, 0, 10_000, 800, 600, 4).scale).toBe(4);
    });

    it("never exposes empty space past the content", () => {
        const next = pinchViewport(start, 790, 590, 300, 800, 600);
        expect(next.x).toBeLessThanOrEqual(0);
        expect(next.x).toBeGreaterThanOrEqual(800 * (1 - next.scale));
        expect(next.y).toBeLessThanOrEqual(0);
        expect(next.y).toBeGreaterThanOrEqual(600 * (1 - next.scale));
    });
});
