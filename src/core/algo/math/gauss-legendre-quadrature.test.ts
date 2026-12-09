import { describe, expect, it } from "vitest";
import mod from "./gauss-legendre-quadrature";

function frames(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

function simpson(f: (x: number) => number, a: number, b: number, steps: number): number {
    const n = steps % 2 === 0 ? steps : steps + 1;
    const h = (b - a) / n;
    let total = f(a) + f(b);
    for (let index = 1; index < n; index += 1) {
        total += (index % 2 === 0 ? 2 : 4) * f(a + index * h);
    }
    return (h / 3) * total;
}

describe("GaussLegendreQuadrature", () => {
    it("produces well-formed frames in range", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => {
            expect(used.has(index)).toBe(true);
        });
    });

    it("terminates", () => {
        let count = 0;
        for (const frame of mod.run(mod.defaultInput)) {
            expect(frame).toBeDefined();
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("has exact moments and a trustworthy integral", () => {
        const final = frames()[frames().length - 1];
        const nodes = final?.meta.nodes as number[];
        const weights = final?.meta.weights as number[];
        const integral = final?.meta.integral as number;

        expect(nodes).toHaveLength(8);
        for (const node of nodes) {
            expect(Math.abs(node)).toBeLessThan(1);
            expect(nodes.some((other) => other !== node && Math.abs(other + node) < 1e-12)).toBe(true);
        }

        const zeroMoment = weights.reduce((sum, weight) => sum + weight, 0);
        expect(zeroMoment).toBeCloseTo(2, 9);

        const secondMoment = nodes.reduce((sum, node, index) => sum + (weights[index] as number) * node * node, 0);
        expect(secondMoment).toBeCloseTo(2 / 3, 9);

        const reference = simpson((x) => 2 / (1 + x * x), -1, 1, 2000);
        expect(integral).toBeCloseTo(reference, 5);
        expect(integral).toBeCloseTo(Math.PI, 4);
    });
});
