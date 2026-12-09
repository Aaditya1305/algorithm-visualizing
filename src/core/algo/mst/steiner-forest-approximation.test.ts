/**
 * steiner-forest-approximation.test.ts – 2-approximation bound against the
 * brute-force optimum, forest feasibility, frame shape, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./steiner-forest-approximation";

type WeightedEdge = [string, string, number];
interface Input {
    vertices: string[];
    edges: WeightedEdge[];
    demands: Array<[string, string]>;
}

const input = mod.defaultInput as Input;

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function lastFrame(data: unknown = mod.defaultInput): VisualFrame {
    const frames = drain(data);
    return frames[frames.length - 1] as VisualFrame;
}

function optimum(data: Input): number {
    let best = Infinity;
    for (let mask = 0; mask < 1 << data.edges.length; mask += 1) {
        const parent = new Map(data.vertices.map((v) => [v, v]));
        const find = (x: string): string => {
            let r = x;
            while (parent.get(r) !== r) {
                r = parent.get(r) as string;
            }
            return r;
        };
        let cost = 0;
        data.edges.forEach(([u, v, w], index) => {
            if ((mask >> index) & 1) {
                cost += w;
                const ru = find(u);
                const rv = find(v);
                if (ru !== rv) {
                    parent.set(ru, rv);
                }
            }
        });
        if (data.demands.every(([a, b]) => find(a) === find(b))) {
            best = Math.min(best, cost);
        }
    }
    return best;
}

function forestConnects(data: Input, kept: number[]): boolean {
    const parent = new Map(data.vertices.map((v) => [v, v]));
    const find = (x: string): string => {
        let r = x;
        while (parent.get(r) !== r) {
            r = parent.get(r) as string;
        }
        return r;
    };
    for (const index of kept) {
        const [u, v] = data.edges[index] as WeightedEdge;
        const ru = find(u);
        const rv = find(v);
        if (ru !== rv) {
            parent.set(ru, rv);
        }
    }
    return data.demands.every(([a, b]) => find(a) === find(b));
}

describe("SteinerForestApproximation", () => {
    it("stays within twice the optimum and never beats it wrongly", () => {
        const opt = optimum(input);
        const cost = Number(lastFrame().meta.forestCost);
        expect(cost).toBeGreaterThanOrEqual(opt);
        expect(cost).toBeLessThanOrEqual(2 * opt);
    });

    it("returns a forest that connects every demand pair", () => {
        const frame = lastFrame();
        const kept = String(frame.meta.keptEdges)
            .split(",")
            .filter(Boolean)
            .map(Number);
        expect(forestConnects(input, kept)).toBe(true);
        const cost = kept.reduce((sum, index) => sum + (input.edges[index]?.[2] ?? 0), 0);
        expect(cost).toBe(Number(frame.meta.forestCost));
    });

    it("handles a single demand", () => {
        const data: Input = {
            vertices: ["A", "B", "C"],
            edges: [
                ["A", "B", 2],
                ["B", "C", 3],
                ["A", "C", 10],
            ],
            demands: [["A", "C"]],
        };
        const frame = lastFrame(data);
        const cost = Number(frame.meta.forestCost);
        expect(cost).toBeGreaterThanOrEqual(optimum(data));
        expect(cost).toBeLessThanOrEqual(2 * optimum(data));
        const kept = String(frame.meta.keptEdges)
            .split(",")
            .filter(Boolean)
            .map(Number);
        expect(forestConnects(data, kept)).toBe(true);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            used.add(frame.codeLineNumber!);
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
            for (const edge of frame.edges) {
                expect(ids).toContain(edge.sourceId);
                expect(ids).toContain(edge.targetId);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        expect(drain().length).toBeLessThan(3000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
