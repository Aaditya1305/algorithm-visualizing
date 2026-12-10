/**
 * binomial-option-pricing.test.ts - Path enumeration cross-check, frame shape,
 * every pseudocode line exercised, determinism, and termination.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./binomial-option-pricing";

interface Params {
    spot: number;
    strike: number;
    rate: number;
    volatility: number;
    maturity: number;
    steps: number;
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

/** Price by summing over every up/down path, with no lattice reuse. */
function pathPrice(p: Params): number {
    const dt = p.maturity / p.steps;
    const up = Math.exp(p.volatility * Math.sqrt(dt));
    const down = 1 / up;
    const growth = Math.exp(p.rate * dt);
    const q = (growth - down) / (up - down);
    const discount = Math.exp(-p.rate * dt);
    let total = 0;
    for (let mask = 0; mask < 1 << p.steps; mask += 1) {
        let ups = 0;
        let probability = 1;
        for (let i = 0; i < p.steps; i += 1) {
            if ((mask >> i) & 1) {
                ups += 1;
                probability *= q;
            } else {
                probability *= 1 - q;
            }
        }
        const terminal = p.spot * up ** ups * down ** (p.steps - ups);
        total += probability * Math.max(terminal - p.strike, 0);
    }
    return total * discount ** p.steps;
}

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
        expect(f.codeLineNumber).toBeDefined();
        expect(f.codeLineNumber ?? 0).toBeGreaterThanOrEqual(0);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        used.add(f.codeLineNumber as number);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => e.type === "cell")).toBe(true);
        expect(f.entities.every((e) => Number.isFinite(e.x) && Number.isFinite(e.y))).toBe(true);
        expect(f.meta).toBeDefined();
    });
    expect([...used].sort((a, b) => a - b)).toEqual(pc.map((_, i) => i));
}

const cases: Params[] = [
    { spot: 100, strike: 100, rate: 0.05, volatility: 0.2, maturity: 1, steps: 4 },
    { spot: 80, strike: 90, rate: 0.01, volatility: 0.3, maturity: 1, steps: 5 },
    { spot: 120, strike: 100, rate: 0.08, volatility: 0.15, maturity: 0.5, steps: 3 },
    { spot: 50, strike: 60, rate: 0, volatility: 0.4, maturity: 2, steps: 4 },
];

describe("Binomial option pricing", () => {
    it("matches path enumeration for European calls", () => {
        for (const p of cases) {
            const fs = frames(p);
            shapes(fs);
            const last = fs[fs.length - 1];
            expect(Number(last?.meta["optionValue"])).toBeCloseTo(pathPrice(p), 10);
        }
    });

    it("keeps the risk-neutral probability in the unit interval", () => {
        for (const p of cases) {
            const fs = frames(p);
            const q = Number(fs[0]?.meta["riskNeutral"]);
            expect(q).toBeGreaterThan(0);
            expect(q).toBeLessThan(1);
        }
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify(frames(mod.defaultInput));
        const second = JSON.stringify(frames(mod.defaultInput));
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _f of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
