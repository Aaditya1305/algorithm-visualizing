import { describe, expect, it } from "vitest";
import mod from "./bell-numbers";

function frames(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

function countPartitions(n: number): number {
    let total = 0;
    const rec = (item: number, maxBlock: number): void => {
        if (item === n) {
            total += 1;
            return;
        }
        for (let block = 0; block <= maxBlock; block += 1) rec(item + 1, maxBlock);
        rec(item + 1, maxBlock + 1);
    };
    rec(0, -1);
    return total;
}

describe("BellNumbers", () => {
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

    it("matches a brute-force partition count", () => {
        for (let n = 0; n <= 6; n += 1) {
            const list = frames({ n });
            const final = list[list.length - 1];
            expect(final?.meta.bell).toBe(countPartitions(n));
        }
    });
});
