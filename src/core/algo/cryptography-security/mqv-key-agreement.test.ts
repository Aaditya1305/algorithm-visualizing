/** mqv-key-agreement.test.ts - Agreement property, bounds, determinism, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod, { mqvShared } from "./mqv-key-agreement";
import type { VisualFrame } from "@/types";

const Q = 1008;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(7);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["p"]).toBe(1009);
        expect(frame.meta["q"]).toBe(Q);
    });
}

describe("MQV Key Agreement", () => {
    it("both parties always derive the same secret", () => {
        let state = 123456789;
        const next = (): number => {
            state = (Math.imul(1103515245, state) + 12345) >>> 0;
            return 1 + (state % (Q - 1));
        };
        for (let trial = 0; trial < 60; trial += 1) {
            const a = next();
            const b = next();
            const rA = next();
            const rB = next();
            const result = mqvShared(a, b, rA, rB);
            expect(result.agreed).toBe(true);
            expect(result.kA).toBe(result.kB);
            expect(result.kA).toBeGreaterThan(0);
            expect(result.kA).toBeLessThan(1009);
            expect(result.sA).toBe(((rA + (((result.RA % 32) + 32) * a)) % Q + Q) % Q);
        }
    });

    it("is symmetric when the parties swap roles", () => {
        const forward = mqvShared(3, 5, 7, 11);
        const swapped = mqvShared(5, 3, 11, 7);
        expect(forward.kA).toBe(swapped.kA);
    });

    it("changes the shared secret when an ephemeral key changes", () => {
        const base = mqvShared(137, 211, 73, 91);
        const changed = mqvShared(137, 211, 74, 91);
        expect(changed.kA).not.toBe(base.kA);
    });

    it("emits well-formed frames, is deterministic, and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        expect(frames[frames.length - 1]?.meta["agreed"]).toBe(true);
        expect([...mod.run(mod.defaultInput)]).toEqual(frames);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
    });
});
