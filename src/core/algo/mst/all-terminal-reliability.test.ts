/**
 * all-terminal-reliability.test.ts – Brute-force and property checks.
 *
 * The default network has only five edges, so every surviving-edge subset can
 * be enumerated and the exact reliability summed directly.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./all-terminal-reliability";

interface ReliabilityTask {
    vertices: string[];
    edges: Array<[string, string]>;
    probability: number;
}

const input = mod.defaultInput as ReliabilityTask;

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function bruteForce(task: ReliabilityTask): number {
    const { vertices, edges, probability } = task;
    let total = 0;
    for (let mask = 0; mask < 1 << edges.length; mask += 1) {
        const parent = vertices.map((_, index) => index);
        const find = (value: number): number =>
            parent[value] === value ? value : find(parent[value] as number);
        let survivors = 0;
        edges.forEach((edge, index) => {
            if ((mask & (1 << index)) === 0) {
                return;
            }
            survivors += 1;
            const a = vertices.indexOf(edge[0]);
            const b = vertices.indexOf(edge[1]);
            const ra = find(a);
            const rb = find(b);
            if (ra !== rb) {
                parent[ra] = rb;
            }
        });
        const root = find(0);
        const connected = vertices.every((_, index) => find(index) === root);
        if (connected) {
            total += probability ** survivors * (1 - probability) ** (edges.length - survivors);
        }
    }
    return total;
}

describe("AllTerminalReliability", () => {
    it("matches exhaustive enumeration of surviving edges", () => {
        const last = drain().at(-1);
        expect(Number(last?.meta.reliability)).toBeCloseTo(bruteForce(input), 6);
    });

    it("is certain when every edge survives and zero when none can", () => {
        const certain = drain({ ...input, probability: 1 }).at(-1);
        expect(Number(certain?.meta.reliability)).toBeCloseTo(1, 6);
        const impossible = drain({ ...input, probability: 0 }).at(-1);
        expect(Number(impossible?.meta.reliability)).toBeCloseTo(0, 6);
    });

    it("stays a probability on random inputs", () => {
        for (const probability of [0.1, 0.35, 0.5, 0.95]) {
            const last = drain({ ...input, probability }).at(-1);
            const value = Number(last?.meta.reliability);
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThanOrEqual(1);
            expect(value).toBeCloseTo(bruteForce({ ...input, probability }), 6);
        }
    });

    it("emits well-formed frames with resolvable edges", () => {
        const frames = drain();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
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
        expect(drain().length).toBeLessThan(1000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
