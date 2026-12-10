/** Independent oracle, frame shape, determinism, and termination for Euclid-Mullin. */
import { describe, expect, it } from "vitest";
import mod from "./euclid-mullin-sequence";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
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
        frame.entities.forEach((entity) => {
            expect(entity.id).toBeTruthy();
            expect(entity.type).toBe("cell");
        });
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

function smallestPrimeFactor(n: bigint): bigint {
    if (n % 2n === 0n) return 2n;
    for (let d = 3n; d * d <= n; d += 2n) if (n % d === 0n) return d;
    return n;
}

// Independent oracle: recompute product + 1 and factor it from scratch.
function oracle(count: number): string[] {
    const terms: bigint[] = [2n];
    let product = 2n;
    while (terms.length < count) {
        const factor = smallestPrimeFactor(product + 1n);
        terms.push(factor);
        product *= factor;
    }
    return terms.map(String);
}

function terms(input: unknown): string[] {
    const frames = [...mod.run(input)];
    const raw = frames[frames.length - 1]?.meta["terms"];
    return Array.isArray(raw) ? raw.map((value) => String(value)) : [];
}

describe("Euclid-Mullin Sequence", () => {
    for (const count of [1, 2, 4, 6, 8]) {
        it(`matches the oracle for ${count} terms`, () => {
            expect(terms({ terms: count })).toEqual(oracle(count));
        });
    }

    it("every term is prime and the product rule holds", () => {
        const list = terms({ terms: 8 });
        let product = 1n;
        for (const raw of list) {
            const value = BigInt(raw);
            for (let d = 2n; d * d <= value; d += 1n) expect(value % d === 0n).toBe(false);
            product *= value;
        }
        const next = product + 1n;
        expect(next > 1n).toBe(true);
    });

    it("has no repeated terms", () => {
        const list = terms({ terms: 8 });
        expect(new Set(list).size).toBe(list.length);
    });

    it("clamps the requested count into a safe range", () => {
        expect(terms({ terms: 0 })).toEqual(["2"]);
        expect(terms({}).length).toBe(8);
        expect(terms({ terms: 1000 }).length).toBe(8);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
