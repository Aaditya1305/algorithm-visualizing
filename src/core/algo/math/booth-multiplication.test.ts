/** Correctness against a * b, recoding property, frame shape, termination, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./booth-multiplication";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
    });
}

function finalProduct(frames: VisualFrame[]): number {
    return Number(frames[frames.length - 1]!.meta["product"]);
}

describe("Booth Multiplication", () => {
    const pairs: Array<[number, number]> = [
        [13, 11],
        [0, 0],
        [0, 7],
        [9, 0],
        [1, 1],
        [7, 6],
        [255, 255],
        [31, 17],
        [8, 5],
        [100, 37],
    ];

    for (const [a, b] of pairs) {
        it(`computes ${a} * ${b}`, () => {
            const frames = [...mod.run({ a, b })];
            checkFrames(frames);
            expect(finalProduct(frames)).toBe(a * b);
        });
    }

    it("uses one signed digit per bit transition of the multiplier", () => {
        for (const b of [0, 1, 2, 3, 11, 16, 31, 255]) {
            const frames = [...mod.run({ a: 5, b })];
            const digits = frames
                .filter((frame) => frame.codeLineNumber === 2)
                .map((frame) => Number(frame.meta["digit"]));
            const transitions = digits.filter((digit) => digit !== 0).length;
            const bitLength = b === 0 ? 0 : Math.floor(Math.log2(b)) + 1;
            let expected = 0;
            let previous = 0;
            for (let i = 0; i <= bitLength; i += 1) {
                const bit = i < bitLength ? (b >> i) & 1 : 0;
                if (bit !== previous) expected += 1;
                previous = bit;
            }
            expect(transitions).toBe(expected);
            expect(digits.every((digit) => digit >= -1 && digit <= 1)).toBe(true);
        }
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });
});
