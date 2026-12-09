/** mm1-queue.test.ts - Conservation of customers, nonnegative waits, FIFO order, frames, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./mm1-queue";
import type { VisualFrame } from "@/types";

interface Input {
    lambda: number;
    mu: number;
    customers: number;
    seed: number;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const queueLength = Number(frame.meta["queueLength"]);
        expect(queueLength).toBeGreaterThanOrEqual(0);
        expect(Number(frame.meta["arrivals"])).toBeGreaterThanOrEqual(Number(frame.meta["departures"]));
    });
}

describe("M/M/1 Queue", () => {
    it("serves every requested customer with nonnegative times", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["departures"])).toBe(input.customers);
        const sojourn = final?.["sojourn"] as number[];
        expect(sojourn.length).toBe(input.customers);
        sojourn.forEach((value) => {
            expect(value).toBeGreaterThanOrEqual(0);
            expect(Number.isFinite(value)).toBe(true);
        });
        expect(Number(final?.["rho"])).toBeCloseTo(input.lambda / input.mu, 12);
    });

    it("keeps arrivals in FIFO order", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        for (const frame of frames) {
            const entities = frame.entities.filter((entity) => entity.metadata["arrival"] !== undefined);
            const arrivals = entities.map((entity) => Number(entity.metadata["arrival"]));
            const positions = entities.map((entity) => Number(entity.metadata["position"]));
            for (let i = 1; i < arrivals.length; i += 1) {
                expect(arrivals[i]).toBeGreaterThanOrEqual(arrivals[i - 1] ?? 0);
                expect(positions[i]).toBeGreaterThan(positions[i - 1] ?? 0);
            }
        }
    });

    it("is deterministic and terminates", () => {
        const input = mod.defaultInput as Input;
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
