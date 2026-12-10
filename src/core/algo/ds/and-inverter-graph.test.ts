/**
 * and-inverter-graph.test.ts - Independent recursive Boolean evaluation,
 * frame shape checks, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./and-inverter-graph";
import type { VisualFrame } from "@/types";

type Gate = [number, number];

function rawValue(literal: number, assign: number[], gates: Gate[], inputs: number): boolean {
    if (literal === 0) return false;
    const id = Math.abs(literal);
    let base: boolean;
    if (id <= inputs) {
        base = assign[id - 1] === 1;
    } else {
        const gate = gates[id - inputs - 1] ?? [0, 0];
        base = rawValue(gate[0], assign, gates, inputs) && rawValue(gate[1], assign, gates, inputs);
    }
    return literal < 0 ? !base : base;
}

function referenceTruthTable(inputs: number, gates: Gate[], outputs: number[]): string[] {
    const rows: string[] = [];
    for (let mask = 0; mask < 2 ** inputs; mask += 1) {
        const assign = Array.from({ length: inputs }, (_, k) => (mask >> (inputs - 1 - k)) & 1);
        const values = outputs.map((o) => (rawValue(o, assign, gates, inputs) ? 1 : 0)).join("");
        rows.push(`${assign.join("")} -> ${values}`);
    }
    return rows;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((e) => e.id));
        for (const edge of frame.edges) {
            expect(edge.directed).toBe(true);
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("And-Inverter Graph", () => {
    it("matches a recursive Boolean reference on the default input", () => {
        const input = mod.defaultInput as { inputs: number; gates: Gate[]; outputs: number[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const last = frames[frames.length - 1]?.meta;
        expect(last?.["truthTable"]).toEqual(referenceTruthTable(input.inputs, input.gates, input.outputs));
    });

    it("handles other circuit shapes", () => {
        const cases: Array<{ inputs: number; gates: Gate[]; outputs: number[] }> = [
            { inputs: 1, gates: [[1, 1]], outputs: [2] },
            { inputs: 3, gates: [[1, 2], [3, -1], [4, 2], [5, 5]], outputs: [4, -5, 6] },
            { inputs: 2, gates: [[1, -2], [-1, 2], [3, 4]], outputs: [5] },
        ];
        for (const c of cases) {
            const frames = [...mod.run(c)];
            checkFrames(frames);
            const last = frames[frames.length - 1]?.meta;
            expect(last?.["truthTable"]).toEqual(referenceTruthTable(c.inputs, c.gates, c.outputs));
        }
    });

    it("is deterministic and terminates", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
