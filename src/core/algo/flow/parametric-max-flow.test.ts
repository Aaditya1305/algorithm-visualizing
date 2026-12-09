/**
 * parametric-max-flow.test.ts – Brute-force minimum cut check, frame shape,
 * pseudocode coverage, termination, determinism, and curve consistency.
 */

import { describe, expect, it } from "vitest";
import mod, { minCutAt } from "./parametric-max-flow";

type ParamEdge = [string, string, number, number];

const vertices = ["S", "A", "B", "T"];
const edges: ParamEdge[] = [
    ["S", "A", 2, 2],
    ["S", "B", 3, 0],
    ["A", "B", 1, 0],
    ["A", "T", 4, 0],
    ["B", "T", 5, 0],
];

/** Independent minimum s-t cut by enumerating every source-side subset. */
function bruteMinCut(vs: string[], es: ParamEdge[], s: string, t: string, lambda: number): number {
    const others = vs.filter((v) => v !== s && v !== t);
    let best = Infinity;
    for (let mask = 0; mask < 1 << others.length; mask += 1) {
        const side = new Set<string>([s]);
        others.forEach((v, i) => {
            if (mask & (1 << i)) side.add(v);
        });
        let value = 0;
        for (const [u, v, a, b] of es) {
            if (side.has(u) && !side.has(v)) value += Math.max(0, a + b * lambda);
        }
        best = Math.min(best, value);
    }
    return best;
}

describe("ParametricMaxFlow", () => {
    it("matches brute force at many λ values", () => {
        for (const lambda of [0, 0.5, 1, 1.5, 2, 3, 4, 7.25]) {
            expect(minCutAt(vertices, edges, "S", "T", lambda)).toBeCloseTo(
                bruteMinCut(vertices, edges, "S", "T", lambda),
                9,
            );
        }
    });

    it("matches brute force on a second network", () => {
        const vs = ["s", "x", "y", "z", "t"];
        const es: ParamEdge[] = [
            ["s", "x", 4, 1],
            ["s", "y", 2, 0],
            ["x", "y", 3, 0],
            ["x", "z", 1, 0],
            ["y", "z", 2, 0],
            ["z", "t", 3, 0],
            ["y", "t", 6, 0],
        ];
        for (const lambda of [0, 1, 2.5, 5]) {
            expect(minCutAt(vs, es, "s", "t", lambda)).toBeCloseTo(
                bruteMinCut(vs, es, "s", "t", lambda),
                9,
            );
        }
    });

    it("emits well-shaped frames and references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(5);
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

    it("reports a curve whose values are real min-cut values", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1]!;
        const curve = String(last.meta.curve);
        const pieces = curve.split(" ").filter(Boolean);
        expect(pieces.length).toBeGreaterThan(0);
        for (const piece of pieces) {
            const [lambdaText, valueText] = piece.split(":");
            const lambda = Number(lambdaText);
            const value = Number(valueText);
            expect(value).toBeCloseTo(minCutAt(vertices, edges, "S", "T", lambda), 4);
        }
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBeLessThan(2000);
        expect(first.map((f) => f.description)).toEqual(second.map((f) => f.description));
        expect(JSON.stringify(first[first.length - 1]!.meta)).toBe(
            JSON.stringify(second[second.length - 1]!.meta),
        );
    });
});
