import { describe, expect, it } from "vitest";
import mod from "./dice-coefficient";
import type { VisualFrame } from "@/types";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function bigrams(text: string): string[] {
    if (text.length === 0) return [];
    if (text.length === 1) return [text];
    const out: string[] = [];
    for (let i = 0; i + 1 < text.length; i += 1) out.push(text.slice(i, i + 2));
    return out;
}

/** Reference multiset intersection by sorting, independent of the module. */
function reference(a: string, b: string): number {
    const left = bigrams(a).sort();
    const right = bigrams(b).sort();
    let i = 0;
    let j = 0;
    let shared = 0;
    while (i < left.length && j < right.length) {
        if (left[i] === right[j]) {
            shared += 1;
            i += 1;
            j += 1;
        } else if ((left[i] ?? "") < (right[j] ?? "")) {
            i += 1;
        } else {
            j += 1;
        }
    }
    const total = left.length + right.length;
    return total === 0 ? 1 : (2 * shared) / total;
}

function coefficient(a: string, b: string): number {
    const list = frames({ a, b });
    return Number(list[list.length - 1]?.meta["coefficient"]);
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("text");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Sørensen-Dice Coefficient", () => {
    it("matches an independent multiset-intersection reference", () => {
        let seed = 12345;
        const next = (): number => {
            seed = (seed * 1103515245 + 12345) % 2147483648;
            return seed;
        };
        const pick = (): string => {
            const length = next() % 9;
            let text = "";
            for (let i = 0; i < length; i += 1) text += "abc".charAt(next() % 3);
            return text;
        };
        for (let trial = 0; trial < 120; trial += 1) {
            const a = pick();
            const b = pick();
            const actual = coefficient(a, b);
            expect(actual).toBeCloseTo(reference(a, b), 10);
        }
    });

    it("is symmetric and scores identical strings as 1", () => {
        for (const [a, b] of [
            ["night", "nacht"],
            ["kitten", "sitting"],
            ["ab", "ba"],
            ["", "x"],
        ]) {
            expect(coefficient(a, b)).toBeCloseTo(coefficient(b, a), 10);
        }
        for (const text of ["a", "ab", "hello", "banana"]) {
            expect(coefficient(text, text)).toBeCloseTo(1, 10);
        }
    });

    it("treats two empty strings as identical and one empty string as disjoint", () => {
        expect(coefficient("", "")).toBe(1);
        expect(coefficient("", "abc")).toBe(0);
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
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(
            JSON.stringify(frames(mod.defaultInput)),
        );
    });
});
