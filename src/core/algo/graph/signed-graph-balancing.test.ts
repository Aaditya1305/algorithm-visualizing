/**
 * signed-graph-balancing.test.ts - Brute-force switching check, frame shape,
 * pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./signed-graph-balancing";
import type { VisualFrame } from "@/types";

type SignedEdge = [string, string, number];

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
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

function bruteBalanced(edges: SignedEdge[]): boolean {
    const vertices = [...new Set(edges.flatMap(([a, b]) => [a, b]))].sort();
    const n = vertices.length;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        const label = new Map(vertices.map((v, i) => [v, (mask >> i) & 1 ? -1 : 1]));
        const ok = edges.every(([a, b, sign]) => {
            const product = (label.get(a) as number) * (label.get(b) as number);
            return (sign < 0 ? -1 : 1) === product;
        });
        if (ok) return true;
    }
    return false;
}

describe("Signed Graph Balancing", () => {
    it("matches a brute-force search over all switchings", () => {
        const cases: SignedEdge[][] = [
            (mod.defaultInput as { edges: SignedEdge[] }).edges,
            [
                ["A", "B", -1],
                ["B", "C", -1],
                ["C", "A", -1],
            ],
            [
                ["A", "B", -1],
                ["B", "C", 1],
                ["C", "A", -1],
            ],
            [
                ["A", "A", -1],
                ["A", "B", 1],
            ],
        ];
        for (const edges of cases) {
            const frames = [...mod.run({ edges })];
            checkFrames(frames);
            const meta = frames[frames.length - 1]?.meta;
            const expected = bruteBalanced(edges);
            expect(meta?.["balanced"]).toBe(expected);
            if (expected) {
                expect(Number(meta?.["negativeAfterSwitch"])).toBe(0);
                const switched = new Set(
                    String(meta?.["switchSet"] ?? "")
                        .split(",")
                        .filter(Boolean),
                );
                for (const [a, b, sign] of edges) {
                    const la = switched.has(a) ? -1 : 1;
                    const lb = switched.has(b) ? -1 : 1;
                    expect((sign < 0 ? -1 : 1) * la * lb).toBe(1);
                }
            }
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

    it("handles an empty signed graph", () => {
        const frames = [...mod.run({ edges: [] })];
        expect(frames.length).toBe(1);
        expect(frames[0]?.entities).toEqual([]);
    });
});
