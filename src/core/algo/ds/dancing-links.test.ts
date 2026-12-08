/**
 * dancing-links.test.ts – Property checks for Dancing Links.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./dancing-links";

const input = mod.defaultInput as { rows: number[][] };

function drain(): VisualFrame[] {
    return [...mod.run(mod.defaultInput)];
}

function normalize(covers: number[][]): number[][] {
    return covers
        .map((cover) => [...cover].sort((a, b) => a - b))
        .sort((a, b) => a.join(",").localeCompare(b.join(",")));
}

/** Brute force every subset of rows and keep the exact covers. */
function reference(rows: number[][]): number[][] {
    const columns = rows.reduce((max, row) => row.reduce((m, c) => Math.max(m, c + 1), max), 0);
    const covers: number[][] = [];
    for (let mask = 0; mask < 1 << rows.length; mask += 1) {
        const counts = new Array<number>(columns).fill(0);
        const chosen: number[] = [];
        rows.forEach((row, index) => {
            if (mask & (1 << index)) {
                chosen.push(index);
                for (const column of row) {
                    counts[column] = (counts[column] ?? 0) + 1;
                }
            }
        });
        if (counts.every((count) => count === 1)) {
            covers.push(chosen);
        }
    }
    return covers;
}

describe("DancingLinks", () => {
    it("finds exactly the exact covers of the matrix", () => {
        const final = drain().at(-1);
        const got = final?.meta.solutions as number[][];
        expect(normalize(got)).toEqual(normalize(reference(input.rows)));
    });

    it("emits well-formed frames", () => {
        const frames = drain();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBe(input.rows.length * 7);
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
            for (const entity of frame.entities) {
                expect(entity.metadata).toHaveProperty("row");
                expect(entity.metadata).toHaveProperty("col");
            }
        });
    });

    it("references every pseudocode line", () => {
        const used = new Set(drain().map((frame) => frame.codeLineNumber));
        mod.pseudocode?.forEach((_, index) => {
            expect(used.has(index)).toBe(true);
        });
    });

    it("terminates and is deterministic", () => {
        expect(drain().length).toBeLessThan(2000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
