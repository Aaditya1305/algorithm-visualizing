import { describe, expect, it } from "vitest";
import mod from "./langford-pairing";

function frames(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

function isValidPairing(line: number[], n: number): boolean {
    if (line.length !== 2 * n) return false;
    for (let value = 1; value <= n; value += 1) {
        const positions = line.flatMap((entry, index) => (entry === value ? [index] : []));
        if (positions.length !== 2) return false;
        if ((positions[1] as number) - (positions[0] as number) !== value + 1) return false;
    }
    return true;
}

/** Independent oracle: enumerate every distinct multiset permutation and keep the valid pairings. */
function bruteForce(n: number): number[][] {
    const remaining = new Array<number>(n + 1).fill(2);
    const current: number[] = [];
    const solutions: number[][] = [];
    const walk = (): void => {
        if (current.length === 2 * n) {
            if (isValidPairing(current, n)) solutions.push([...current]);
            return;
        }
        for (let value = 1; value <= n; value += 1) {
            if ((remaining[value] as number) === 0) continue;
            remaining[value] -= 1;
            current.push(value);
            walk();
            current.pop();
            remaining[value] += 1;
        }
    };
    walk();
    return solutions;
}

describe("LangfordPairing", () => {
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

    it("finds a valid pairing that the brute-force oracle also finds", () => {
        const list = frames({ n: 3 });
        const final = list[list.length - 1];
        expect(final?.meta.found).toBe(true);
        const line = final?.meta.line as number[];
        expect(isValidPairing(line, 3)).toBe(true);
        const all = bruteForce(3);
        expect(all.length).toBe(2);
        expect(all.some((candidate) => candidate.join(",") === line.join(","))).toBe(true);
    });

    it("agrees with the oracle when no pairing exists", () => {
        for (const n of [2, 5]) {
            expect(bruteForce(n).length).toBe(0);
            const list = frames({ n });
            expect(list[list.length - 1]?.meta.found).toBe(false);
        }
    });

    it("finds a pairing for every solvable size up to 7", () => {
        for (const n of [3, 4, 7]) {
            const list = frames({ n });
            const final = list[list.length - 1];
            expect(final?.meta.found).toBe(true);
            expect(isValidPairing(final?.meta.line as number[], n)).toBe(true);
        }
    });
});
