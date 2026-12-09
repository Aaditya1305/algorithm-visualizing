/**
 * tree-independence-polynomial.test.ts - Brute-force coefficient check,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./tree-independence-polynomial";
import type { VisualFrame } from "@/types";

type ParentMap = Record<string, string | null>;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.meta).toBeDefined();
    });
}

function bruteCoefficients(parentMap: ParentMap, ids: string[]): number[] {
    const edges: Array<[string, string]> = [];
    for (const [child, parent] of Object.entries(parentMap)) {
        if (parent && ids.includes(child) && ids.includes(parent)) edges.push([child, parent]);
    }
    const coeff = new Array<number>(ids.length + 1).fill(0);
    for (let mask = 0; mask < 1 << ids.length; mask += 1) {
        const chosen = new Set(ids.filter((_v, i) => (mask & (1 << i)) !== 0));
        const independent = edges.every(([a, b]) => !(chosen.has(a) && chosen.has(b)));
        if (independent) coeff[chosen.size] += 1;
    }
    return coeff;
}

describe("Tree Independence Polynomial", () => {
    it("matches brute-force enumeration on small trees", () => {
        const inputs: Array<{ parentMap: ParentMap; ids: string[] }> = [
            mod.defaultInput as { parentMap: ParentMap; ids: string[] },
            { parentMap: { B: "A", C: "A" }, ids: ["A", "B", "C"] },
            { parentMap: { B: "A", C: "B", D: "C", E: "D" }, ids: ["A", "B", "C", "D", "E"] },
            { parentMap: { B: "A", C: "A", D: "A" }, ids: ["A", "B", "C", "D"] },
        ];
        for (const { parentMap, ids } of inputs) {
            const frames = [...mod.run({ parentMap, ids })];
            checkFrames(frames);
            const meta = frames[frames.length - 1]?.meta;
            const actual = String(meta?.["coefficients"] ?? "")
                .split(",")
                .filter(Boolean)
                .map(Number);
            const expected = bruteCoefficients(parentMap, ids);
            while (actual.length < expected.length) actual.push(0);
            expect(actual).toEqual(expected);
            expect(Number(meta?.["independentSets"])).toBe(expected.reduce((a, b) => a + b, 0));
            let degree = 0;
            expected.forEach((count, size) => {
                if (count > 0) degree = size;
            });
            expect(Number(meta?.["maxSetSize"])).toBe(degree);
        }
    });

    it("references every pseudocode line on the default input", () => {
        const lines = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect([...lines].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_v, i) => i),
        );
    });

    it("is deterministic for a fixed input", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("handles an empty tree", () => {
        const frames = [...mod.run({ parentMap: {}, ids: [] })];
        expect(frames.length).toBe(1);
        expect(frames[0]?.entities).toEqual([]);
        expect(frames[0]?.meta["coefficients"]).toBe("1");
    });
});
