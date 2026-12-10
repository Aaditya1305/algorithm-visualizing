/** Base58 round-trip through an independent decoder, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./base58-encoding";
import type { VisualFrame } from "@/types";

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function decode58(text: string): number[] {
    let value = 0n;
    for (const char of text) {
        const digit = ALPHABET.indexOf(char);
        expect(digit).toBeGreaterThanOrEqual(0);
        value = value * 58n + BigInt(digit);
    }
    let zeros = 0;
    while (zeros < text.length && text[zeros] === "1") zeros += 1;
    const bytes: number[] = [];
    while (value > 0n) {
        bytes.push(Number(value % 256n));
        value /= 256n;
    }
    bytes.reverse();
    return [...new Array(zeros).fill(0), ...bytes];
}

function checkFrames(frames: VisualFrame[], coverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        const ids = new Set<string>();
        frame.entities.forEach((entity) => {
            expect(entity.id).toBeTruthy();
            expect(ids.has(entity.id)).toBe(false);
            ids.add(entity.id);
        });
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function encode(input: unknown): string {
    const frames = [...mod.run(input)];
    return String(frames[frames.length - 1]?.meta["result"] ?? "");
}

describe("Base58 Encoding", () => {
    const cases = ["Hello World", "", "a", "\u0000", "\u0000\u0000abc", "The quick brown fox", "\u00e9\u00e8\u00ea"];

    for (const text of cases) {
        it(`round-trips ${JSON.stringify(text)}`, () => {
            const encoded = encode({ text });
            expect(decode58(encoded)).toEqual(Array.from(new TextEncoder().encode(text)));
        });
    }

    it("maps leading zero bytes to leading ones", () => {
        expect(encode({ text: "\u0000" })).toBe("1");
        expect(encode({ text: "\u0000\u0000" })).toBe("11");
        expect(encode({ text: "" })).toBe("");
        const encoded = encode({ text: "\u0000abc" });
        expect(encoded.startsWith("11")).toBe(false);
        expect(encoded.startsWith("1")).toBe(true);
    });

    it("uses only alphabet characters", () => {
        const encoded = encode(mod.defaultInput);
        for (const char of encoded) expect(ALPHABET.includes(char)).toBe(true);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)], true);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });
});
