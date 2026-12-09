/** spiking-neural-network.test.ts - Reference LIF loop, invariants, frames, determinism. */

import { describe, expect, it } from "vitest";
import mod, { lifSimulate } from "./spiking-neural-network";
import type { VisualFrame } from "@/types";

interface Input {
    currents: number[][];
    beta: number;
    threshold: number;
}

function checkFrames(frames: VisualFrame[], neurons: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(neurons);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Leaky Integrate-and-Fire", () => {
    it("matches an independent reference simulation", () => {
        const input = mod.defaultInput as Input;
        const trace = lifSimulate(input.currents, input.beta, input.threshold);
        const v = input.currents[0]?.map(() => 0) ?? [];
        const counts = input.currents[0]?.map(() => 0) ?? [];
        input.currents.forEach((row, t) => {
            row.forEach((current, j) => {
                let potential = input.beta * (v[j] ?? 0) + current;
                if (potential >= input.threshold) {
                    potential -= input.threshold;
                    counts[j] = (counts[j] ?? 0) + 1;
                    expect(trace.spikes[t]?.[j]).toBe(1);
                } else {
                    expect(trace.spikes[t]?.[j]).toBe(0);
                }
                v[j] = potential;
                expect(trace.potentials[t]?.[j]).toBeCloseTo(potential, 12);
            });
        });
        counts.forEach((count, j) => expect(trace.counts[j]).toBe(count));
    });

    it("produces spikes and keeps counters consistent", () => {
        const input = mod.defaultInput as Input;
        const trace = lifSimulate(input.currents, input.beta, input.threshold);
        expect(trace.counts.reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
        trace.counts.forEach((count, j) => {
            const summed = trace.spikes.reduce((total, row) => total + (row[j] ?? 0), 0);
            expect(count).toBe(summed);
        });
        trace.spikes.forEach((row, t) => {
            row.forEach((spike, j) => {
                if (spike === 0) {
                    expect(trace.potentials[t]?.[j]).toBeLessThan(input.threshold);
                }
            });
        });
    });

    it("is deterministic and terminates", () => {
        const input = mod.defaultInput as Input;
        checkFrames([...mod.run(input)], input.currents[0]?.length ?? 0);
        const first = [...mod.run(input)].map((frame) => JSON.stringify(frame.meta));
        const second = [...mod.run(input)].map((frame) => JSON.stringify(frame.meta));
        expect(first).toEqual(second);
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
