/** Exhaustive permutation-coverage oracle, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./superpermutation";
import type { VisualFrame } from "@/types";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function permutations(symbols: string[]): string[] {
    if (symbols.length <= 1) return [symbols.join("")];
    const out: string[] = [];
    symbols.forEach((symbol, index) => {
        const rest = symbols.slice(0, index).concat(symbols.slice(index + 1));
        for (const tail of permutations(rest)) out.push(symbol + tail);
    });
    return out;
}

function result(input: unknown): string {
    const list = frames(input);
    return String(list[list.length - 1]?.meta["result"] ?? "");
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Superpermutation", () => {
    it("contains every permutation for n from 1 to 5", () => {
        for (let n = 1; n <= 5; n += 1) {
            const symbols = Array.from({ length: n }, (_, index) => String(index + 1));
            const text = result({ n });
            for (const permutation of permutations(symbols)) {
                expect(text.includes(permutation)).toBe(true);
            }
            expect(text.startsWith(symbols.join(""))).toBe(true);
        }
    });

    it("never exceeds the trivial upper bound of n · n!", () => {
        for (let n = 1; n <= 5; n += 1) {
            let factorial = 1;
            for (let k = 2; k <= n; k += 1) factorial *= k;
            expect(result({ n }).length).toBeLessThanOrEqual(n * factorial);
        }
    });

    it("clamps out-of-range requests", () => {
        expect(result({ n: 0 })).toBe(result({ n: 1 }));
        expect(result({ n: 99 })).toBe(result({ n: 5 }));
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});
