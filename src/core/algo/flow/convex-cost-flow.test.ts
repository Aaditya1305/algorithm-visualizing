/**
 * convex-cost-flow.test.ts – Brute-force and property checks.
 *
 * A tiny network is small enough to enumerate every integer flow, so the
 * module's cost is compared against the true optimum rather than a bound.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./convex-cost-flow";

type Edge = [string, string, number, number];

interface FlowTask {
    edges: Edge[];
    source: string;
    sink: string;
    amount: number;
}

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

/** Enumerate every integer flow and return the best value and cost. */
function bruteForce(task: FlowTask): { value: number; cost: number } {
    const { edges, source, sink } = task;
    const vertices = [...new Set([source, sink, ...edges.flatMap(([u, v]) => [u, v])])];
    const probe = edges.map(() => 0);
    let bestValue = 0;
    let bestCost = 0;

    const visit = (index: number): void => {
        if (index === edges.length) {
            const net = new Map<string, number>(vertices.map((vertex) => [vertex, 0]));
            edges.forEach(([u, v], edgeIndex) => {
                const units = probe[edgeIndex] ?? 0;
                net.set(u, (net.get(u) ?? 0) - units);
                net.set(v, (net.get(v) ?? 0) + units);
            });
            for (const vertex of vertices) {
                if (vertex !== source && vertex !== sink && (net.get(vertex) ?? 0) !== 0) {
                    return;
                }
            }
            const value = net.get(sink) ?? 0;
            if (value !== -(net.get(source) ?? 0)) {
                return;
            }
            const cost = edges.reduce(
                (sum, [, , , base], edgeIndex) => sum + base * (probe[edgeIndex] ?? 0) ** 2,
                0,
            );
            if (value > bestValue || (value === bestValue && cost < bestCost)) {
                bestValue = value;
                bestCost = cost;
            }
            return;
        }
        const capacity = edges[index]?.[2] ?? 0;
        for (let units = 0; units <= capacity; units += 1) {
            probe[index] = units;
            visit(index + 1);
        }
    };
    visit(0);

    const target = Math.min(task.amount, bestValue);
    let optimum = Infinity;
    const flow = edges.map(() => 0);
    const check = (index: number): void => {
        if (index === edges.length) {
            const net = new Map<string, number>(vertices.map((vertex) => [vertex, 0]));
            edges.forEach(([u, v], edgeIndex) => {
                const units = flow[edgeIndex] ?? 0;
                net.set(u, (net.get(u) ?? 0) - units);
                net.set(v, (net.get(v) ?? 0) + units);
            });
            for (const vertex of vertices) {
                if (vertex !== source && vertex !== sink && (net.get(vertex) ?? 0) !== 0) {
                    return;
                }
            }
            if ((net.get(sink) ?? 0) !== target) {
                return;
            }
            const cost = edges.reduce(
                (sum, [, , , base], edgeIndex) => sum + base * (flow[edgeIndex] ?? 0) ** 2,
                0,
            );
            optimum = Math.min(optimum, cost);
            return;
        }
        const capacity = edges[index]?.[2] ?? 0;
        for (let units = 0; units <= capacity; units += 1) {
            flow[index] = units;
            check(index + 1);
        }
    };
    check(0);

    return { value: target, cost: optimum };
}

const tiny: FlowTask = {
    edges: [
        ["S", "A", 2, 1],
        ["A", "T", 2, 1],
        ["S", "T", 1, 3],
    ],
    source: "S",
    sink: "T",
    amount: 3,
};

describe("ConvexCostFlow", () => {
    it("matches exhaustive enumeration for several requested amounts", () => {
        for (const amount of [1, 2, 3, 5]) {
            const task = { ...tiny, amount };
            const expected = bruteForce(task);
            const last = drain(task).at(-1);
            expect(Number(last?.meta.sent)).toBe(expected.value);
            expect(Number(last?.meta.totalCost)).toBe(expected.cost);
        }
    });

    it("keeps conservation and reports the cost of the shown flows", () => {
        const last = drain().at(-1);
        const flows = (last?.meta.flows as number[]) ?? [];
        const meta = mod.defaultInput as FlowTask;
        const net = new Map<string, number>();
        meta.edges.forEach(([u, v], index) => {
            const units = flows[index] ?? 0;
            expect(units).toBeGreaterThanOrEqual(0);
            expect(units).toBeLessThanOrEqual(meta.edges[index]?.[2] ?? 0);
            net.set(u, (net.get(u) ?? 0) - units);
            net.set(v, (net.get(v) ?? 0) + units);
        });
        for (const [vertex, balance] of net) {
            if (vertex !== meta.source && vertex !== meta.sink) {
                expect(balance).toBe(0);
            }
        }
        const cost = meta.edges.reduce(
            (sum, [, , , base], index) => sum + base * (flows[index] ?? 0) ** 2,
            0,
        );
        expect(Number(last?.meta.totalCost)).toBe(cost);
    });

    it("emits well-formed frames", () => {
        const frames = drain();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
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
        expect(drain().length).toBeLessThan(500);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
