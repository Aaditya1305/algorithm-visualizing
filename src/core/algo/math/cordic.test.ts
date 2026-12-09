/** Correctness, frame shape, determinism, and termination checks for CORDIC. */
import { describe, expect, it } from "vitest";
import mod from "./cordic";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("CORDIC Rotation", () => {
    const cases = [0, Math.PI / 6, Math.PI / 4, -Math.PI / 3, 2];
    for (const angle of cases) {
        it(`converges to cosine and sine for angle ${angle.toFixed(3)}`, () => {
            const frames = [...mod.run({ angle, iterations: 18 })];
            checkFrames(frames);
            const final = frames[frames.length - 1]?.meta;
            expect(final?.["cos"] as number).toBeCloseTo(Math.cos(angle), 3);
            expect(final?.["sin"] as number).toBeCloseTo(Math.sin(angle), 3);
        });
    }

    it("keeps the vector on the unit circle", () => {
        const frames = [...mod.run({ angle: 0.7, iterations: 16 })];
        const final = frames[frames.length - 1]?.meta;
        const x = final?.["x"] as number;
        const y = final?.["y"] as number;
        expect(Math.hypot(x, y)).toBeCloseTo(1, 3);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
