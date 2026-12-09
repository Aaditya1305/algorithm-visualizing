/** relative-neighborhood-graph.test.ts - Brute-force edge set, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./relative-neighborhood-graph";

type Pt = [number, number];

/** Independent definition-based reference: keep p-q iff no r beats it. */
function bruteRng(points: Pt[]): Set<string> {
    const out = new Set<string>();
    for (let i = 0; i < points.length; i += 1) {
        for (let j = i + 1; j < points.length; j += 1) {
            const p = points[i] as Pt;
            const q = points[j] as Pt;
            const pq = Math.hypot(p[0] - q[0], p[1] - q[1]);
            let blocked = false;
            for (let k = 0; k < points.length; k += 1) {
                if (k === i || k === j) {
                    continue;
                }
                const r = points[k] as Pt;
                const pr = Math.hypot(p[0] - r[0], p[1] - r[1]);
                const qr = Math.hypot(q[0] - r[0], q[1] - r[1]);
                if (Math.max(pr, qr) < pq - 1e-12) {
                    blocked = true;
                    break;
                }
            }
            if (!blocked) {
                out.add(`${i},${j}`);
            }
        }
    }
    return out;
}

function makeRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function framesFor(input: unknown) {
    return [...mod.run(input)];
}

describe("RelativeNeighborhoodGraph", () => {
    it("matches the definition-based brute force on random point sets", () => {
        const rand = makeRandom(20261208);
        for (let trial = 0; trial < 15; trial += 1) {
            const n = 2 + Math.floor(rand() * 7);
            const points: Pt[] = Array.from({ length: n }, () => [
                Math.floor(rand() * 9),
                Math.floor(rand() * 9),
            ]);
            const frames = framesFor({ points });
            const last = frames[frames.length - 1]!;
            const actual = new Set(last.meta.rng as string[]);
            expect(actual).toEqual(bruteRng(points));
        }
    });

    it("is symmetric and contains no self loops", () => {
        const frames = framesFor(mod.defaultInput);
        const edges = frames[frames.length - 1]!.edges;
        for (const edge of edges) {
            expect(edge.sourceId).not.toBe(edge.targetId);
            const reverse = edges.find(
                (e) => e.sourceId === edge.targetId && e.targetId === edge.sourceId,
            );
            // The generator emits each unordered pair once, so a reverse edge must not exist.
            expect(reverse).toBeUndefined();
        }
    });

    it("emits well-formed frames and is deterministic", () => {
        const frames = framesFor(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(2);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect(JSON.stringify(framesFor(mod.defaultInput))).toBe(
            JSON.stringify(framesFor(mod.defaultInput)),
        );
    });

    it("handles an empty point set", () => {
        const frames = framesFor({ points: [] });
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[frames.length - 1]!.meta.edges).toBe(0);
    });
});
