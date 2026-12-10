/**
 * unit-commitment-dp.test.ts - Exhaustive configuration-sequence search,
 * frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./unit-commitment-dp";

interface GeneratorUnit {
    capacity: number;
    cost: number;
    startup: number;
}

interface CommitmentInput {
    demand: number[];
    generators: GeneratorUnit[];
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent dispatch: fill the cheapest on units until demand is met. */
function dispatch(mask: number, demand: number, units: GeneratorUnit[]): number {
    const available: number[] = [];
    let capacity = 0;
    units.forEach((unit, index) => {
        if (((mask >> index) & 1) === 1) {
            available.push(index);
            capacity += unit.capacity;
        }
    });
    if (capacity < demand) return Number.POSITIVE_INFINITY;
    available.sort((a, b) => {
        const ua = units[a] as GeneratorUnit;
        const ub = units[b] as GeneratorUnit;
        return ua.cost - ub.cost || a - b;
    });
    let left = demand;
    let total = 0;
    for (const index of available) {
        const unit = units[index] as GeneratorUnit;
        const amount = Math.min(left, unit.capacity);
        total += amount * unit.cost;
        left -= amount;
        if (left === 0) break;
    }
    return total;
}

function startup(prev: number, mask: number, units: GeneratorUnit[]): number {
    let cost = 0;
    units.forEach((unit, index) => {
        const turnedOn = ((mask >> index) & 1) === 1 && ((prev >> index) & 1) === 0;
        if (turnedOn) cost += unit.startup;
    });
    return cost;
}

/** Enumerate every sequence of on/off masks for the whole horizon. */
function bruteForce(input: CommitmentInput): number {
    const { demand, generators } = input;
    const count = generators.length;
    const masks = 1 << count;
    const sequences = masks ** demand.length;
    let best = Number.POSITIVE_INFINITY;
    for (let code = 0; code < sequences; code += 1) {
        let rest = code;
        let prev = 0;
        let cost = 0;
        let feasible = true;
        for (const need of demand) {
            const mask = rest % masks;
            rest = Math.floor(rest / masks);
            const generation = dispatch(mask, need, generators);
            if (!Number.isFinite(generation)) {
                feasible = false;
                break;
            }
            cost += startup(prev, mask, generators) + generation;
            prev = mask;
        }
        if (feasible) best = Math.min(best, cost);
    }
    return best;
}

describe("Unit Commitment", () => {
    it("matches exhaustive search on the default input", () => {
        const last = collect().at(-1);
        expect(last?.meta.answer).toBe(bruteForce(mod.defaultInput as CommitmentInput));
    });

    it("matches exhaustive search on a second input", () => {
        const custom: CommitmentInput = {
            demand: [5, 9, 7],
            generators: [
                { capacity: 4, cost: 2, startup: 1 },
                { capacity: 6, cost: 4, startup: 5 },
            ],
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
