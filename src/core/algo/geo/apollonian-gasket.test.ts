/**
 * apollonian-gasket.test.ts – Descartes identity, containment, frame shape,
 * termination and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./apollonian-gasket";
import type { VisualFrame } from "@/types";

interface Sample {
    k: number;
    x: number;
    y: number;
    r: number;
}

function readCircles(frames: VisualFrame[]): Sample[] {
    const last = frames[frames.length - 1];
    if (!last) return [];
    return last.entities.map((entity) => ({
        k: Number(entity.metadata["curvature"]),
        r: Number(entity.metadata["radius"]),
        x: (entity.x - 260) / 60,
        y: -(entity.y - 260) / 60,
    }));
}

function tangent(a: Sample, b: Sample): boolean {
    const expected = Math.abs(a.r + b.r);
    return Math.abs(Math.hypot(a.x - b.x, a.y - b.y) - expected) <= 1e-6 * Math.max(1, expected);
}

function checkFrames(frames: VisualFrame[]): void {
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        for (const edge of frame.edges) {
            expect(frame.entities.some((entity) => entity.id === edge.sourceId)).toBe(true);
            expect(frame.entities.some((entity) => entity.id === edge.targetId)).toBe(true);
        }
    });
}

describe("ApollonianGasket", () => {
    it("keeps every inner circle inside the enclosing circle", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const circles = readCircles(frames);
        const outer = circles.find((circle) => circle.k < 0);
        expect(outer).toBeDefined();
        const outerRadius = outer ? -outer.r : 0;
        for (const circle of circles) {
            if (circle.k < 0) continue;
            expect(circle.k).toBeGreaterThan(0);
            expect(Math.hypot(circle.x - (outer?.x ?? 0), circle.y - (outer?.y ?? 0)) + circle.r).toBeLessThanOrEqual(
                outerRadius + 1e-6,
            );
        }
    });

    it("satisfies Descartes' identity for every mutually tangent quadruple", () => {
        const circles = readCircles([...mod.run(mod.defaultInput)]);
        let quadruples = 0;
        for (let i = 0; i < circles.length; i += 1) {
            for (let j = i + 1; j < circles.length; j += 1) {
                for (let k = j + 1; k < circles.length; k += 1) {
                    const a = circles[i];
                    const b = circles[j];
                    const c = circles[k];
                    if (!a || !b || !c || !tangent(a, b) || !tangent(b, c) || !tangent(a, c)) continue;
                    for (let m = k + 1; m < circles.length; m += 1) {
                        const d = circles[m];
                        if (!d || !tangent(a, d) || !tangent(b, d) || !tangent(c, d)) continue;
                        const ks = [a.k, b.k, c.k, d.k];
                        const sum = ks.reduce((s, value) => s + value, 0);
                        const squares = ks.reduce((s, value) => s + value * value, 0);
                        expect(sum * sum).toBeCloseTo(2 * squares, 6);
                        quadruples += 1;
                    }
                }
            }
        }
        expect(quadruples).toBeGreaterThan(0);
    });

    it("terminates cleanly and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBeGreaterThan(0);
        expect(first[first.length - 1]?.meta["count"]).toBe(second[second.length - 1]?.meta["count"]);
        expect(first[first.length - 1]?.entities.map((entity) => entity.label)).toEqual(
            second[second.length - 1]?.entities.map((entity) => entity.label),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
