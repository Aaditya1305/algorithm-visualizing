import { describe, expect, it } from "vitest";
import mod from "./thue-morse-sequence";

function frames(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

function popcount(value: number): number {
    let bits = 0;
    let rest = value;
    while (rest > 0) {
        bits += rest & 1;
        rest >>= 1;
    }
    return bits;
}

describe("ThueMorseSequence", () => {
    it("produces well-formed frames in range", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => {
            expect(used.has(index)).toBe(true);
        });
    });

    it("terminates", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const frame of generator) {
            expect(frame).toBeDefined();
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("matches the parity construction", () => {
        const rounds = 5;
        const list = frames({ rounds });
        const final = list[list.length - 1];
        const expected = Array.from({ length: 1 << rounds }, (_, index) => (popcount(index) % 2 === 0 ? "0" : "1")).join("");
        expect(final?.meta.word).toBe(expected);

        for (const frame of list) {
            const length = frame.meta.length as number;
            expect(Number.isInteger(Math.log2(length))).toBe(true);
        }
    });
});
