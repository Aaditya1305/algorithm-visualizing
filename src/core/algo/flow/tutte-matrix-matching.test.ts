/**
 * tutte-matrix-matching.test.ts – Brute-force maximum matching, validity,
 * frame shape, pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./tutte-matrix-matching";

type Input = {
    left: string[];
    right: string[];
    edges: Array<[string, string]>;
    seed?: number;
};

/** Independent maximum bipartite matching by exhaustive edge subsets. */
function bruteMaxMatching(left: string[], right: string[], edges: Array<[string, string]>): number {
    let best = 0;
    for (let mask = 0; mask < 1 << edges.length; mask += 1) {
        const usedL = new Set<string>();
        const usedR = new Set<string>();
        let size = 0;
        let ok = true;
        edges.forEach(([l, r], i) => {
            if (!(mask & (1 << i))) return;
            if (usedL.has(l) || usedR.has(r)) {
                ok = false;
                return;
            }
            usedL.add(l);
            usedR.add(r);
            size += 1;
        });
        if (ok) best = Math.max(best, size);
    }
    return best;
}

function runFrames(input: unknown) {
    return [...mod.run(input)];
}

describe("TutteMatrixMatching", () => {
    it("finds a maximum matching on the default graph", () => {
        const input = mod.defaultInput as Input;
        const last = runFrames(mod.defaultInput).at(-1)!;
        expect(last.meta.matching).toBe(bruteMaxMatching(input.left, input.right, input.edges));
    });

    it("finds a maximum matching on an asymmetric graph", () => {
        const input: Input = {
            left: ["A", "B", "C"],
            right: ["1", "2"],
            edges: [
                ["A", "1"],
                ["B", "1"],
                ["B", "2"],
                ["C", "2"],
            ],
            seed: 7,
        };
        const last = runFrames(input).at(-1)!;
        expect(last.meta.matching).toBe(bruteMaxMatching(input.left, input.right, input.edges));
    });

    it("returns only valid, disjoint matched edges", () => {
        const input = mod.defaultInput as Input;
        const last = runFrames(mod.defaultInput).at(-1)!;
        const matched = last.edges.filter((e) => e.state === "sorted");
        expect(matched.length).toBe(last.meta.matching);
        const used = new Set<string>();
        for (const edge of matched) {
            const pair = [edge.sourceId, edge.targetId];
            for (const id of pair) {
                expect(used.has(id)).toBe(false);
                used.add(id);
            }
            const left = pair[0]!.replace("node-L-", "");
            const right = pair[1]!.replace("node-R-", "");
            expect(input.edges).toContainEqual([left, right]);
        }
    });

    it("emits well-shaped frames and references every pseudocode line", () => {
        const frames = runFrames(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber!).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber!);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = runFrames(mod.defaultInput);
        const second = runFrames(mod.defaultInput);
        expect(first.length).toBeLessThan(2000);
        expect(first.map((f) => f.description)).toEqual(second.map((f) => f.description));
        expect(JSON.stringify(first.at(-1)!.meta)).toBe(JSON.stringify(second.at(-1)!.meta));
    });
});
