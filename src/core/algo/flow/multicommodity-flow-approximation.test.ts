/**
 * multicommodity-flow-approximation.test.ts – Feasibility and load-accounting
 * properties, frame shape, pseudocode coverage, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./multicommodity-flow-approximation";

type Edge = [string, string, number];

function runFrames(input: unknown) {
    return [...mod.run(input)];
}

describe("MulticommodityFlow", () => {
    it("returns a capacity-feasible flow", () => {
        const input = mod.defaultInput as { edges: Edge[] };
        const last = runFrames(mod.defaultInput).at(-1)!;
        const loads = last.meta.loads as Record<string, number>;
        for (const [u, v, capacity] of input.edges) {
            expect(loads[`${u}→${v}`] ?? 0).toBeLessThanOrEqual(capacity + 1e-9);
        }
    });

    it("accounts for every unit of scaled path flow in the loads", () => {
        const last = runFrames(mod.defaultInput).at(-1)!;
        const loads = last.meta.loads as Record<string, number>;
        const paths = String(last.meta.paths)
            .split(";")
            .filter(Boolean)
            .map((record) => {
                const [commodity, rest] = record.split(":");
                const [path, flow] = rest!.split("@");
                return { commodity: Number(commodity), path: path!.split(">"), flow: Number(flow) };
            });
        expect(paths.length).toBeGreaterThan(0);
        const fromPaths: Record<string, number> = {};
        for (const record of paths) {
            expect(record.flow).toBeGreaterThan(0);
            for (let i = 0; i + 1 < record.path.length; i += 1) {
                const key = `${record.path[i]}→${record.path[i + 1]}`;
                fromPaths[key] = (fromPaths[key] ?? 0) + record.flow;
            }
        }
        for (const [key, value] of Object.entries(fromPaths)) {
            expect(loads[key] ?? 0).toBeCloseTo(value, 6);
        }
        const total = paths.reduce((sum, record) => sum + record.flow, 0);
        expect(last.meta.value as number).toBeCloseTo(total, 6);
        const commodities = new Set(paths.map((record) => record.commodity));
        expect(commodities.size).toBe(2);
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
