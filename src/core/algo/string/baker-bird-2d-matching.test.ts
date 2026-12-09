import { describe, expect, it } from "vitest";
import mod from "./baker-bird-2d-matching";

function frames(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

function bruteForce(text: string[], pattern: string[]): number[][] {
    const found: number[][] = [];
    const rows = text.length;
    const cols = rows > 0 ? (text[0] as string).length : 0;
    const pRows = pattern.length;
    const pCols = pRows > 0 ? (pattern[0] as string).length : 0;
    for (let top = 0; top + pRows <= rows; top += 1) {
        for (let left = 0; left + pCols <= cols; left += 1) {
            let ok = true;
            for (let row = 0; row < pRows && ok; row += 1) {
                for (let col = 0; col < pCols && ok; col += 1) {
                    if ((text[top + row] as string)[left + col] !== (pattern[row] as string)[col]) ok = false;
                }
            }
            if (ok) found.push([top, left]);
        }
    }
    return found;
}

describe("BakerBird2DMatching", () => {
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

    it("matches a brute-force block scan", () => {
        const cases: Array<{ text: string[]; pattern: string[] }> = [
            { text: ["xxabx", "xxcax", "abcaa", "caxxx"], pattern: ["ab", "ca"] },
            { text: ["aaaa", "aaaa", "aaaa"], pattern: ["aa", "aa"] },
            { text: ["abcd", "efgh"], pattern: ["zz"] },
        ];
        for (const { text, pattern } of cases) {
            const list = frames({ text, pattern });
            const final = list[list.length - 1];
            expect(final?.meta.occurrences).toEqual(bruteForce(text, pattern));
        }
    });
});
