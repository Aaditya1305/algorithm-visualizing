/**
 * echo-state-network.test.ts - Normal-equation residual, bounded dynamics,
 * predictive skill, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./echo-state-network";
import type { VisualFrame } from "@/types";

function framesOf(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[], units: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBe(units + 2);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("EchoStateNetwork", () => {
    it("covers every pseudocode line", () => {
        const frames = framesOf(mod.defaultInput);
        const lines = [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort((a, b) => a - b);
        expect(lines).toEqual((mod.pseudocode ?? []).map((_line, index) => index));
    });

    it("keeps activations bounded by one", () => {
        const input = mod.defaultInput as { units: number };
        const frames = framesOf(mod.defaultInput);
        checkFrames(frames, input.units);
        for (const frame of frames) {
            const state = frame.meta["state"] as number[];
            expect(state.length).toBe(input.units);
            for (const value of state) {
                expect(Math.abs(value)).toBeLessThanOrEqual(1 + 1e-12);
            }
        }
    });

    it("solves the ridge normal equations and beats the target variance", () => {
        const frames = framesOf(mod.defaultInput);
        const meta = frames.at(-1)?.meta ?? {};
        const states = meta["states"] as number[][];
        const targets = meta["targets"] as number[];
        const readout = meta["readout"] as number[];
        const ridge = Number(meta["ridge"]);
        const dim = readout.length;
        expect(states.length).toBe(targets.length);
        const xtx = Array.from({ length: dim }, () => new Array(dim).fill(0) as number[]);
        const xty = new Array(dim).fill(0) as number[];
        for (let s = 0; s < states.length; s += 1) {
            const row = states[s] ?? [];
            for (let i = 0; i < dim; i += 1) {
                xty[i]! += (row[i] ?? 0) * (targets[s] ?? 0);
                for (let j = 0; j < dim; j += 1) xtx[i]![j]! += (row[i] ?? 0) * (row[j] ?? 0);
            }
        }
        for (let i = 0; i < dim; i += 1) {
            const residual = xtx[i]!.reduce((sum, value, j) => sum + value * (readout[j] ?? 0), 0) + ridge * (readout[i] ?? 0) - xty[i]!;
            expect(Math.abs(residual)).toBeLessThan(1e-8);
        }
        const mean = targets.reduce((sum, value) => sum + value, 0) / (targets.length || 1);
        const variance = targets.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (targets.length || 1);
        expect(Number(meta["mse"])).toBeLessThan(0.5 * variance);
        expect(Number(meta["spectralRadius"])).toBeGreaterThan(0);
        expect(Number(meta["spectralRadius"])).toBeLessThan(1);
    });

    it("is deterministic for a seed and changes with another seed", () => {
        const first = framesOf(mod.defaultInput);
        const second = framesOf(mod.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const other = framesOf({ ...(mod.defaultInput as object), seed: 123 });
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
