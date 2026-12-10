import { describe, expect, it } from "vitest";
import mod from "./ekg-sequence";

function frames(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

function gcd(a: number, b: number): number {
    while (b !== 0) [a, b] = [b, a % b];
    return a;
}

describe("EKGSequence", () => {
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

    it("matches the known prefix", () => {
        const list = frames({ n: 12 });
        const terms = list[list.length - 1]?.meta.terms as number[];
        expect(terms).toEqual([1, 2, 4, 6, 3, 9, 12, 8, 10, 5, 15, 18]);
    });

    it("always picks the smallest valid unused candidate", () => {
        const list = frames({ n: 25 });
        const terms = list[list.length - 1]?.meta.terms as number[];
        const used = new Set<number>([terms[0], terms[1]]);
        for (let index = 2; index < terms.length; index += 1) {
            const previous = terms[index - 1] as number;
            const chosen = terms[index] as number;
            expect(gcd(chosen, previous)).toBeGreaterThan(1);
            for (let candidate = 2; candidate < chosen; candidate += 1) {
                if (!used.has(candidate)) expect(gcd(candidate, previous)).toBe(1);
            }
            used.add(chosen);
        }
    });
});
