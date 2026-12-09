/**
 * dubins-path.test.ts - Candidate optimality, endpoint and length checks,
 * frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./dubins-path";

interface Pose {
    x: number;
    y: number;
    theta: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Dubins Path", () => {
    it("chooses the shortest valid word", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        const lengths = last?.meta.lengths as number[];
        const valid = lengths.filter((l) => l >= 0);
        expect(valid.length).toBeGreaterThan(0);
        expect(last?.meta.total).toBeCloseTo(Math.min(...valid), 9);
        expect(last?.meta.minimum).toBeCloseTo(Math.min(...valid), 9);
    });

    it("starts and ends at the requested poses and is never shorter than the chord", () => {
        const start: Pose = { x: 80, y: 260, theta: 0.3 };
        const goal: Pose = { x: 380, y: 90, theta: -1.1 };
        const frames = collect({ start, goal, radius: 55 });
        const last = frames[frames.length - 1];
        const [sx, sy] = last?.meta.startPoint as [number, number];
        const [gx, gy] = last?.meta.endPoint as [number, number];
        expect(sx).toBeCloseTo(start.x, 6);
        expect(sy).toBeCloseTo(start.y, 6);
        expect(gx).toBeCloseTo(goal.x, 6);
        expect(gy).toBeCloseTo(goal.y, 6);
        const chord = Math.hypot(goal.x - start.x, goal.y - start.y);
        expect(last?.meta.total as number).toBeGreaterThanOrEqual(chord - 1e-9);
    });

    it("samples a polyline whose length matches the reported total", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        if (!last) throw new Error("no frames");
        const path = last.entities.filter((e) => e.id.startsWith("p-"));
        let sampled = 0;
        for (let i = 0; i + 1 < path.length; i += 1) {
            const a = path[i]!;
            const b = path[i + 1]!;
            sampled += Math.hypot(b.x - a.x, b.y - a.y);
        }
        expect(sampled).toBeLessThanOrEqual((last.meta.total as number) + 1e-6);
        expect(sampled).toBeGreaterThan((last.meta.total as number) * 0.98);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
