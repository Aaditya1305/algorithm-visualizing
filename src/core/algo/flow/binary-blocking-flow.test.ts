/**
 * binary-blocking-flow.test.ts – Min-cut brute force, frame shape, termination,
 * determinism, and pseudocode coverage.
 */

import { describe, expect, it } from "vitest";
import mod from "./binary-blocking-flow";

type E = [string, string, number];

function lastFrame(input: unknown) {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]!;
}

/** Minimum s-t cut by enumerating every source-side vertex subset. */
function bruteMinCut(vertices: string[], edges: E[], source: string, sink: string): number {
    const index = new Map(vertices.map((v, i) => [v, i]));
    const s = index.get(source) as number;
    const t = index.get(sink) as number;
    let best = Infinity;
    for (let mask = 0; mask < 1 << vertices.length; mask += 1) {
        if (!(mask & (1 << s)) || mask & (1 << t)) continue;
        let cut = 0;
        for (const [u, v, c] of edges) {
            const iu = index.get(u) as number;
            const iv = index.get(v) as number;
            if (mask & (1 << iu) && !(mask & (1 << iv))) cut += c;
        }
        best = Math.min(best, cut);
    }
    return best;
}

function makeRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

describe("BinaryBlockingFlow", () => {
    it("matches the brute-force min cut on the default network", () => {
        const input = mod.defaultInput as { vertices: string[]; edges: E[]; source: string; sink: string };
        expect(Number(lastFrame(input).meta.flow)).toBe(
            bruteMinCut(input.vertices, input.edges, input.source, input.sink),
        );
    });

    it("matches the brute-force min cut on random small networks", () => {
        const rand = makeRandom(20261208);
        for (let trial = 0; trial < 10; trial += 1) {
            const n = 4 + Math.floor(rand() * 3);
            const vertices = Array.from({ length: n }, (_, i) => `V${i}`);
            const edges: E[] = [];
            for (let v = 1; v < n; v += 1) {
                edges.push([`V${Math.floor(rand() * v)}`, `V${v}`, 1 + Math.floor(rand() * 6)]);
            }
            const extra = 1 + Math.floor(rand() * (n + 2));
            for (let i = 0; i < extra; i += 1) {
                const u = Math.floor(rand() * n);
                let v = Math.floor(rand() * n);
                if (v === u) v = (v + 1) % n;
                edges.push([`V${u}`, `V${v}`, 1 + Math.floor(rand() * 6)]);
            }
            const flow = Number(lastFrame({ vertices, edges, source: "V0", sink: `V${n - 1}` }).meta.flow);
            expect(flow).toBe(bruteMinCut(vertices, edges, "V0", `V${n - 1}`));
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
            expect(frame.codeLineNumber).toBeDefined();
            expect(frame.codeLineNumber!).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber!);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, i) => i),
        );
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBeLessThan(10000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
