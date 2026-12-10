/** Platform collator comparison, level properties, frame shape, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./unicode-collation";
import type { VisualFrame } from "@/types";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function order(input: unknown): string[] {
    const list = frames(input);
    return (list[list.length - 1]?.meta["order"] as string[]) ?? [];
}

interface Key {
    primary: number[];
    secondary: number[];
    tertiary: number[];
}

function keys(input: unknown): Key[] {
    return frames(input)
        .filter((frame) => frame.codeLineNumber === 1)
        .map((frame) => frame.meta["key"] as unknown as Key);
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

describe("Unicode Collation", () => {
    it("orders the accented and cased example explicitly", () => {
        expect(order(mod.defaultInput)).toEqual(["cafe", "cafe", "Cafe", "café", "cafeteria"]);
    });

    it("agrees with Intl.Collator on lowercase ASCII words", () => {
        const words = ["banana", "apple", "app", "application", "apricot", "zebra", "aardvark", "a", "aa"];
        const collator = new Intl.Collator("en-US");
        expect(order({ strings: words })).toEqual([...words].sort((a, b) => collator.compare(a, b)));
    });

    it("weighs accents and case below the base letter", () => {
        const [plain, accented, capitalized] = keys({ strings: ["cafe", "café", "Cafe"] });
        expect((plain as Key).primary).toEqual((accented as Key).primary);
        expect((plain as Key).primary).toEqual((capitalized as Key).primary);
        expect((plain as Key).secondary).toEqual([]);
        expect((accented as Key).secondary).toEqual([1]);
        expect((plain as Key).tertiary).toEqual([]);
        expect((capitalized as Key).tertiary).toEqual([1]);
    });

    it("keeps the result a permutation of the input", () => {
        const input = ["delta", "alpha", "charlie", "bravo", "alpha"];
        expect([...order({ strings: input })].sort()).toEqual([...input].sort());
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
