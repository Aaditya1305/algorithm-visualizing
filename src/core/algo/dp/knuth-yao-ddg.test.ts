/**
 * knuth-yao-ddg.test.ts - Exact leaf mass from the drawn tree, exhaustive bit
 * string walk, frame shape, pseudocode coverage, determinism, termination.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./knuth-yao-ddg";

interface Case {
    weights: number[];
    bits: number;
    seed: number;
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

/** Sum leaf mass per symbol directly from the final tree cells. */
function treeMass(fs: VisualFrame[], symbols: string[]): number[] {
    const last = fs[fs.length - 1];
    const mass = new Array<number>(symbols.length).fill(0);
    for (const cell of last?.entities ?? []) {
        if (cell.metadata["kind"] !== "leaf") continue;
        const level = Number(cell.metadata["row"]);
        const symbol = Number(cell.metadata["symbol"]);
        if (level >= 1 && symbol >= 0) mass[symbol] = (mass[symbol] ?? 0) + 2 ** -level;
    }
    return mass;
}

/** Walk every bit string through the drawn tree and tally the outputs. */
function exhaustiveWalk(fs: VisualFrame[], bits: number, symbols: string[]): number[] {
    const last = fs[fs.length - 1];
    const cells = last?.entities ?? [];
    const at = (level: number, index: number): (typeof cells)[number] | undefined =>
        cells.find((c) => Number(c.metadata["row"]) === level && Number(c.metadata["col"]) === index);
    const tally = new Array<number>(symbols.length).fill(0);
    for (let mask = 0; mask < 1 << bits; mask += 1) {
        let level = 1;
        let index = mask & 1;
        for (;;) {
            const cell = at(level, index);
            if (!cell) throw new Error(`missing node ${level},${index}`);
            if (cell.metadata["kind"] === "leaf") {
                tally[Number(cell.metadata["symbol"])] += 1;
                break;
            }
            const leaves = cells.filter(
                (c) => Number(c.metadata["row"]) === level && c.metadata["kind"] === "leaf",
            ).length;
            const expansion = index - leaves;
            const bit = (mask >> level) & 1;
            index = 2 * expansion + bit;
            level += 1;
        }
    }
    return tally;
}

const cases: Case[] = [
    { weights: [3, 1, 4], bits: 3, seed: 12345 },
    { weights: [1, 1], bits: 1, seed: 7 },
    { weights: [1, 2, 1, 4], bits: 3, seed: 99 },
    { weights: [5, 3, 8], bits: 4, seed: 2024 },
];

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThan(2);
    const used = new Set<number>();
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeGreaterThanOrEqual(0);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        used.add(f.codeLineNumber as number);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => Number.isFinite(e.x) && Number.isFinite(e.y))).toBe(true);
        expect(typeof f.entities[0]?.metadata["row"]).toBe("number");
    });
    expect([...used].sort((a, b) => a - b)).toEqual(pc.map((_, i) => i));
}

describe("Knuth-Yao DDG sampling", () => {
    it("gives every symbol its exact weight as leaf mass", () => {
        for (const c of cases) {
            const fs = frames(c);
            shapes(fs);
            const symbols = c.weights.map((_, i) => String.fromCharCode(65 + i));
            const mass = treeMass(fs, symbols);
            mass.forEach((value, i) => {
                expect(value).toBeCloseTo((c.weights[i] ?? 0) / 2 ** c.bits, 12);
            });
        }
    });

    it("matches the weights when every bit string is walked", () => {
        for (const c of cases) {
            const fs = frames(c);
            const symbols = c.weights.map((_, i) => String.fromCharCode(65 + i));
            const tally = exhaustiveWalk(fs, c.bits, symbols);
            tally.forEach((count, i) => {
                expect(count).toBe(c.weights[i]);
            });
        }
    });

    it("reports the symbol reached by the seeded walk", () => {
        const c = cases[0] as Case;
        const fs = frames(c);
        const last = fs[fs.length - 1];
        expect(typeof last?.meta["sampled"]).toBe("string");
        expect((last?.meta["path"] as number[]).length).toBeGreaterThan(0);
    });

    it("is deterministic for a fixed seed and terminates", () => {
        const first = JSON.stringify(frames({ weights: [3, 1, 4], bits: 3, seed: 42 }));
        const second = JSON.stringify(frames({ weights: [3, 1, 4], bits: 3, seed: 42 }));
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _f of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
