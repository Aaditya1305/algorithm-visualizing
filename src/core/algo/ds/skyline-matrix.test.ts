/**
 * skyline-matrix.test.ts - Independent dense-mirror reference for skyline
 * storage, frame shape checks, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./skyline-matrix";
import type { VisualFrame } from "@/types";

type Entry = [number, number, number];

function dense(size: number, entries: Entry[]): number[][] {
    const m = Array.from({ length: size }, () => Array.from({ length: size }, () => 0));
    for (const [i, j, v] of entries) {
        const r = Math.max(0, Math.min(size - 1, i));
        const c = Math.max(0, Math.min(size - 1, j));
        m[r]![c] = v;
        m[c]![r] = v;
    }
    return m;
}

function profileStorage(size: number, entries: Entry[]): number {
    const start = Array.from({ length: size }, (_, i) => i);
    for (const [i, j] of entries) {
        const r = Math.max(0, Math.min(size - 1, i));
        const c = Math.max(0, Math.min(size - 1, j));
        start[Math.max(r, c)] = Math.min(start[Math.max(r, c)]!, Math.min(r, c));
    }
    return start.reduce((sum, s, i) => sum + (i - s + 1), 0);
}

function checkFrames(frames: VisualFrame[], size: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(size * size);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Skyline Matrix", () => {
    it("matches a dense symmetric mirror on the default input", () => {
        const input = mod.defaultInput as { size: number; entries: Entry[] };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.size);
        const last = frames[frames.length - 1]?.meta;
        expect(last?.["matrix"]).toEqual(dense(input.size, input.entries));
        expect(last?.["storage"]).toBe(profileStorage(input.size, input.entries));
    });

    it("matches the reference on smaller and edge-shaped inputs", () => {
        const cases: Array<{ size: number; entries: Entry[] }> = [
            { size: 1, entries: [[0, 0, 5]] },
            { size: 3, entries: [[2, 0, 4], [2, 2, 1]] },
            { size: 4, entries: [[0, 0, 2], [1, 1, 3], [2, 2, 4], [3, 3, 5]] },
        ];
        for (const c of cases) {
            const frames = [...mod.run(c)];
            checkFrames(frames, c.size);
            const last = frames[frames.length - 1]?.meta;
            expect(last?.["matrix"]).toEqual(dense(c.size, c.entries));
            expect(last?.["storage"]).toBe(profileStorage(c.size, c.entries));
        }
    });

    it("answers in-envelope and out-of-envelope queries correctly", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const queries = frames
            .filter((f) => typeof f.meta["queryValue"] === "number")
            .map((f) => ({
                row: f.meta["queryRow"] as number,
                col: f.meta["queryCol"] as number,
                value: f.meta["queryValue"] as number,
            }));
        expect(queries.length).toBeGreaterThan(0);
        const m = dense(5, (mod.defaultInput as { size: number; entries: Entry[] }).entries);
        for (const q of queries) expect(q.value).toBe(m[q.row]?.[q.col]);
    });

    it("is deterministic and terminates", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
