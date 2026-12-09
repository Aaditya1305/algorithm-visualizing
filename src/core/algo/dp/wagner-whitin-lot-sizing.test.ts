/**
 * wagner-whitin-lot-sizing.test.ts - Property and shape tests for Wagner-Whitin.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./wagner-whitin-lot-sizing";

function collect(): VisualFrame[] {
    return [...mod.run(mod.defaultInput)];
}

function bruteForce(demand: number[], setup: number, hold: number): number {
    const periods = demand.length;
    if (periods === 0) return 0;
    let best = Number.POSITIVE_INFINITY;
    const masks = 1 << (periods - 1);
    for (let mask = 0; mask < masks; mask += 1) {
        const orders = [0];
        for (let i = 1; i < periods; i += 1) {
            if ((mask & (1 << (i - 1))) !== 0) orders.push(i);
        }
        orders.push(periods);
        let cost = 0;
        for (let s = 0; s < orders.length - 1; s += 1) {
            const start = orders[s] ?? 0;
            const end = orders[s + 1] ?? periods;
            cost += setup;
            for (let i = start; i < end; i += 1) {
                cost += hold * (i - start) * (demand[i] ?? 0);
            }
        }
        best = Math.min(best, cost);
    }
    return best;
}

describe("WagnerWhitinLotSizing", () => {
    it("matches brute force over every order subset", () => {
        const input = mod.defaultInput as {
            demand: number[];
            setupCost: number;
            holdingCost: number;
        };
        const expected = bruteForce(input.demand, input.setupCost, input.holdingCost);
        const frames = collect();
        const last = frames[frames.length - 1];
        expect(last?.meta.total).toBe(expected);
    });

    it("reported order periods reproduce the total cost", () => {
        const input = mod.defaultInput as {
            demand: number[];
            setupCost: number;
            holdingCost: number;
        };
        const frames = collect();
        const last = frames[frames.length - 1];
        const orders = last?.meta.orders as number[];
        expect(orders.length).toBeGreaterThan(0);
        expect(orders[0]).toBe(1);
        let cost = 0;
        const bounds = [...orders, input.demand.length + 1];
        for (let s = 0; s < bounds.length - 1; s += 1) {
            const start = (bounds[s] ?? 1) - 1;
            const end = (bounds[s + 1] ?? input.demand.length + 1) - 1;
            cost += input.setupCost;
            for (let i = start; i < end; i += 1) {
                cost += input.holdingCost * (i - start) * (input.demand[i] ?? 0);
            }
        }
        expect(cost).toBe(last?.meta.total);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
