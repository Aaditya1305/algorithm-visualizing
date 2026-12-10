/**
 * jump-flood-algorithm.test.ts – brute-force nearest-seed oracle, distance
 * validity, frame shape, termination and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./jump-flood-algorithm";
import type { VisualFrame } from "@/types";

type Cell = [number, number];

interface Assigned {
    r: number;
    c: number;
    seed: number;
    dist2: number;
}

function finalAssignment(frames: VisualFrame[]): Assigned[] {
    const last = frames[frames.length - 1];
    return (last?.entities ?? []).map((entity) => ({
        r: Number(entity.metadata["row"]),
        c: Number(entity.metadata["col"]),
        seed: Number(entity.metadata["seed"]),
        dist2: Number(entity.metadata["dist2"]),
    }));
}

function bruteNearest(rows: number, cols: number, seeds: Cell[]): number[][] {
    return Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) =>
            Math.min(...seeds.map(([sr, sc]) => (r - sr) ** 2 + (c - sc) ** 2)),
        ),
    );
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    expect(new Set(frames.map((frame) => frame.codeLineNumber)).size).toBe(mod.pseudocode?.length ?? 0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
    });
}

describe("JumpFloodAlgorithm", () => {
    it("never underestimates and matches the assigned seed's distance", () => {
        const input = mod.defaultInput as { rows: number; cols: number; seeds: Cell[] };
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const truth = bruteNearest(input.rows, input.cols, input.seeds);
        for (const cell of finalAssignment(frames)) {
            expect(cell.seed).toBeGreaterThanOrEqual(0);
            expect(cell.seed).toBeLessThan(input.seeds.length);
            const [sr, sc] = input.seeds[cell.seed] as Cell;
            expect(cell.dist2).toBe((cell.r - sr) ** 2 + (cell.c - sc) ** 2);
            expect(cell.dist2).toBeGreaterThanOrEqual(truth[cell.r]?.[cell.c] as number);
        }
    });

    it("resolves nearly every cell to the true nearest seed", () => {
        const input = mod.defaultInput as { rows: number; cols: number; seeds: Cell[] };
        const frames = [...mod.run(mod.defaultInput)];
        const truth = bruteNearest(input.rows, input.cols, input.seeds);
        const assigned = finalAssignment(frames);
        const exact = assigned.filter((cell) => cell.dist2 === truth[cell.r]?.[cell.c]).length;
        expect(exact / assigned.length).toBeGreaterThanOrEqual(0.9);
    });

    it("is exact with a single seed", () => {
        const frames = [...mod.run({ rows: 9, cols: 9, seeds: [[4, 4]] })];
        checkFrames(frames);
        const truth = bruteNearest(9, 9, [[4, 4]]);
        for (const cell of finalAssignment(frames)) {
            expect(cell.dist2).toBe(truth[cell.r]?.[cell.c]);
        }
    });

    it("terminates cleanly and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBe(second.length);
        expect(finalAssignment(first).map((cell) => cell.seed)).toEqual(
            finalAssignment(second).map((cell) => cell.seed),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
