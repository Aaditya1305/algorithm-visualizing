/**
 * optimal-decision-tree-dp.test.ts - Exhaustive tree enumeration, frame shape,
 * termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./optimal-decision-tree-dp";

interface Item {
    id: string;
    label: number;
    features: number[];
}

interface DecisionTreeInput {
    items: Item[];
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Enumerate every decision tree recursively with no memoization. */
function bruteForce({ items }: DecisionTreeInput): number {
    const n = items.length;
    const featureCount = items[0]?.features.length ?? 0;

    const list = (mask: number): number[] => {
        const result: number[] = [];
        for (let index = 0; index < n; index += 1) if (((mask >> index) & 1) === 1) result.push(index);
        return result;
    };

    const pure = (mask: number): boolean => {
        const first = items[list(mask)[0] ?? 0]?.label;
        return list(mask).every((index) => items[index]?.label === first);
    };

    const search = (mask: number): number => {
        if (pure(mask)) return 0;
        const count = list(mask).length;
        let best = Number.POSITIVE_INFINITY;
        for (let feature = 0; feature < featureCount; feature += 1) {
            let no = 0;
            let yes = 0;
            for (const index of list(mask)) {
                if ((items[index]?.features[feature] ?? 0) === 1) yes |= 1 << index;
                else no |= 1 << index;
            }
            if (no === 0 || yes === 0) continue;
            const costNo = search(no);
            const costYes = search(yes);
            if (!Number.isFinite(costNo) || !Number.isFinite(costYes)) continue;
            const candidate =
                1 + (list(no).length / count) * costNo + (list(yes).length / count) * costYes;
            best = Math.min(best, candidate);
        }
        return best;
    };

    return search((1 << n) - 1);
}

describe("Optimal Decision Tree", () => {
    it("matches exhaustive tree enumeration on the default input", () => {
        const last = collect().at(-1);
        expect(typeof last?.meta.answer).toBe("number");
        expect(last?.meta.answer as number).toBeCloseTo(bruteForce(mod.defaultInput as DecisionTreeInput), 10);
    });

    it("matches exhaustive tree enumeration on a second input", () => {
        const custom: DecisionTreeInput = {
            items: [
                { id: "a", label: 1, features: [1, 1] },
                { id: "b", label: 0, features: [1, 0] },
                { id: "c", label: 0, features: [0, 1] },
                { id: "d", label: 1, features: [0, 0] },
                { id: "e", label: 1, features: [0, 0] },
            ],
        };
        const last = collect(custom).at(-1);
        expect(last?.meta.answer as number).toBeCloseTo(bruteForce(custom), 10);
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
