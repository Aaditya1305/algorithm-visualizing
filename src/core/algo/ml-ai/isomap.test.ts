/**
 * isomap.test.ts - Geodesic metric properties, monotone embedding, distance
 * correlation, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./isomap";
import type { VisualFrame } from "@/types";

function framesOf(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function correlation(a: number[], b: number[]): number {
    const n = a.length;
    const meanA = a.reduce((sum, value) => sum + value, 0) / (n || 1);
    const meanB = b.reduce((sum, value) => sum + value, 0) / (n || 1);
    let cross = 0;
    let va = 0;
    let vb = 0;
    for (let i = 0; i < n; i += 1) {
        const da = (a[i] ?? 0) - meanA;
        const db = (b[i] ?? 0) - meanB;
        cross += da * db;
        va += da * da;
        vb += db * db;
    }
    return cross / Math.sqrt(va * vb || 1);
}

describe("Isomap", () => {
    it("covers every pseudocode line and emits valid frames", () => {
        const frames = framesOf(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBe(12);
            expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber ?? -1);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_line, index) => index));
    });

    it("produces a valid geodesic metric matrix", () => {
        const meta = framesOf(mod.defaultInput).at(-1)?.meta ?? {};
        const geodesic = meta["geodesic"] as number[][];
        const n = geodesic.length;
        expect(n).toBe(12);
        for (let i = 0; i < n; i += 1) {
            expect(geodesic[i]?.[i]).toBe(0);
            for (let j = 0; j < n; j += 1) {
                const dij = geodesic[i]?.[j] ?? Infinity;
                expect(Number.isFinite(dij)).toBe(true);
                expect(dij).toBeCloseTo(geodesic[j]?.[i] ?? -1, 9);
                expect(dij).toBeGreaterThanOrEqual(0);
                for (let k = 0; k < n; k += 1) {
                    expect(dij).toBeLessThanOrEqual((geodesic[i]?.[k] ?? 0) + (geodesic[k]?.[j] ?? 0) + 1e-9);
                }
            }
        }
    });

    it("unwraps the curve into a monotone, distance-preserving embedding", () => {
        const meta = framesOf(mod.defaultInput).at(-1)?.meta ?? {};
        const embedding = meta["embedding"] as number[];
        const geodesic = meta["geodesic"] as number[][];
        expect(embedding.length).toBe(12);
        const direction = Math.sign(embedding[1]! - embedding[0]!);
        expect(direction).not.toBe(0);
        for (let i = 0; i + 1 < embedding.length; i += 1) {
            expect(Math.sign(embedding[i + 1]! - embedding[i]!)).toBe(direction);
            expect(Math.abs(embedding[i + 1]! - embedding[i]!)).toBeGreaterThan(1e-6);
        }
        const embeddedDistances: number[] = [];
        const geodesicDistances: number[] = [];
        for (let i = 0; i < embedding.length; i += 1) {
            for (let j = i + 1; j < embedding.length; j += 1) {
                embeddedDistances.push(Math.abs(embedding[i]! - embedding[j]!));
                geodesicDistances.push(geodesic[i]?.[j] ?? 0);
            }
        }
        expect(correlation(embeddedDistances, geodesicDistances)).toBeGreaterThan(0.95);
        expect(Number(meta["stress"])).toBeLessThan(0.2);
        expect(Number(meta["eigenvalue"])).toBeGreaterThan(0);
    });

    it("is deterministic for a seed and changes with another seed", () => {
        const first = framesOf(mod.defaultInput);
        const second = framesOf(mod.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const other = framesOf({ ...(mod.defaultInput as object), seed: 77 });
        expect(JSON.stringify(other)).not.toBe(JSON.stringify(first));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
