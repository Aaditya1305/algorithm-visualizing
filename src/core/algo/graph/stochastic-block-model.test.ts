/**
 * stochastic-block-model.test.ts – Extreme-case properties, determinism, shape.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./stochastic-block-model";

const BASE = { n: 6, blocks: 2, seed: 3 };

function finalFrame(frames: VisualFrame[]): VisualFrame {
    return frames[frames.length - 1] as VisualFrame;
}

function edgeSet(frame: VisualFrame): Set<string> {
    return new Set(frame.edges.map((edge) => `${edge.sourceId}|${edge.targetId}`));
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Stochastic Block Model", () => {
    it("with p_in = 1 and p_out = 0 yields disjoint cliques", () => {
        const frames = [...mod.run({ ...BASE, pIn: 1, pOut: 0 })];
        checkFrames(frames);
        const frame = finalFrame(frames);
        const expected = new Set<string>();
        for (let i = 0; i < BASE.n; i += 1) {
            for (let j = i + 1; j < BASE.n; j += 1) {
                if (i % BASE.blocks === j % BASE.blocks) {
                    expected.add(`node-${i}|node-${j}`);
                }
            }
        }
        expect(edgeSet(frame)).toEqual(expected);
    });

    it("with p_in = 0 and p_out = 1 yields a complete multipartite graph", () => {
        const frames = [...mod.run({ ...BASE, pIn: 0, pOut: 1 })];
        const frame = finalFrame(frames);
        const expected = new Set<string>();
        for (let i = 0; i < BASE.n; i += 1) {
            for (let j = i + 1; j < BASE.n; j += 1) {
                if (i % BASE.blocks !== j % BASE.blocks) {
                    expected.add(`node-${i}|node-${j}`);
                }
            }
        }
        expect(edgeSet(frame)).toEqual(expected);
    });

    it("is deterministic for a fixed seed", () => {
        const first = JSON.stringify([...mod.run({ ...BASE, pIn: 0.5, pOut: 0.5 })]);
        const second = JSON.stringify([...mod.run({ ...BASE, pIn: 0.5, pOut: 0.5 })]);
        expect(first).toBe(second);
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
