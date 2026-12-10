import { describe, expect, it } from "vitest";
import mod from "./sylvester-sequence";

function frames(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

function gcdBig(a: bigint, b: bigint): bigint {
    while (b !== 0n) [a, b] = [b, a % b];
    return a;
}

describe("SylvesterSequence", () => {
    it("produces well-formed frames in range", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => {
            expect(used.has(index)).toBe(true);
        });
    });

    it("terminates", () => {
        let count = 0;
        for (const frame of mod.run(mod.defaultInput)) {
            expect(frame).toBeDefined();
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("matches the independent quadratic recurrence", () => {
        const list = frames({ count: 7 });
        const terms = (list[list.length - 1]?.meta.terms as string[]).map((value) => BigInt(value));
        const reference: bigint[] = [2n];
        for (let index = 1; index < terms.length; index += 1) {
            const previous = reference[index - 1] as bigint;
            reference.push(previous * previous - previous + 1n);
        }
        expect(terms).toEqual(reference);
    });

    it("keeps the product and reciprocal identities", () => {
        const list = frames({ count: 7 });
        const final = list[list.length - 1];
        const terms = (final?.meta.terms as string[]).map((value) => BigInt(value));
        const product = BigInt(final?.meta.product as string);
        expect(product).toBe(terms.reduce((accumulator, value) => accumulator * value, 1n));
        const reciprocalSum = terms.reduce((accumulator, value) => accumulator + product / value, 0n);
        expect(reciprocalSum).toBe(product - 1n);
        for (let i = 0; i < terms.length; i += 1) {
            for (let j = i + 1; j < terms.length; j += 1) {
                expect(gcdBig(terms[i] as bigint, terms[j] as bigint)).toBe(1n);
            }
        }
    });
});
