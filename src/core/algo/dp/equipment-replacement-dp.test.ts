/**
 * equipment-replacement-dp.test.ts - Exhaustive schedule enumeration, frame
 * shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./equipment-replacement-dp";

interface ReplacementInput {
    years: number;
    price: number;
    operating: number[];
    salvage: number[];
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Try every keep/replace decision sequence and return the cheapest net cost. */
function bruteForce(task: ReplacementInput): number {
    const { years, price, operating, salvage } = task;
    let best = Number.POSITIVE_INFINITY;
    for (let mask = 0; mask < 1 << years; mask += 1) {
        let age = 0;
        let cost = price;
        for (let t = 0; t < years; t += 1) {
            if (((mask >> t) & 1) === 1) {
                cost += price - (salvage[age] ?? 0);
                age = 0;
            }
            cost += operating[age] ?? 0;
            age += 1;
        }
        cost -= salvage[age] ?? 0;
        best = Math.min(best, cost);
    }
    return best;
}

describe("Equipment Replacement", () => {
    it("matches exhaustive schedule enumeration on the default input", () => {
        const last = collect().at(-1);
        expect(last?.meta.answer).toBe(bruteForce(mod.defaultInput as ReplacementInput));
    });

    it("matches exhaustive schedule enumeration on a second input", () => {
        const custom: ReplacementInput = {
            years: 4,
            price: 15,
            operating: [3, 5, 9, 14, 20],
            salvage: [11, 7, 3, 1, 0],
        };
        const last = collect(custom).at(-1);
        expect(last?.meta.answer).toBe(bruteForce(custom));
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates quickly and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeGreaterThan(0);
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
