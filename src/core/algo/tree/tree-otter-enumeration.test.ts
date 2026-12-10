/**
 * tree-otter-enumeration.test.ts - Known-sequence oracle, bounds, frame shape,
 * determinism, and termination for Otter's unlabeled tree counts.
 */

import { describe, expect, it } from "vitest";
import mod from "./tree-otter-enumeration";

const ROOTED = [1, 1, 2, 4, 9, 20, 48, 115, 286, 719];
const UNROOTED = [1, 1, 1, 2, 3, 6, 11, 23, 47, 106];

interface OtterInput {
    n: number;
}

function finalMeta(input: OtterInput): { rooted: number[]; unrooted: number[] } {
    const frames = [...mod.run(input)];
    const last = frames[frames.length - 1];
    return {
        rooted: last?.meta["sequenceRooted"] as number[],
        unrooted: last?.meta["sequenceUnrooted"] as number[],
    };
}

describe("Otter Unlabeled Tree Enumeration", () => {
    it("matches the known rooted and unrooted sequences", () => {
        const { rooted, unrooted } = finalMeta({ n: 10 });
        expect(rooted).toEqual(ROOTED);
        expect(unrooted).toEqual(UNROOTED);
    });

    it("agrees with the known values at every prefix length", () => {
        for (let n = 1; n <= 10; n += 1) {
            const { rooted, unrooted } = finalMeta({ n });
            expect(rooted, `rooted n=${n}`).toEqual(ROOTED.slice(0, n));
            expect(unrooted, `unrooted n=${n}`).toEqual(UNROOTED.slice(0, n));
        }
    });

    it("keeps unrooted counts at most rooted counts", () => {
        const { rooted, unrooted } = finalMeta({ n: 12 });
        rooted.forEach((value, index) => {
            expect(value).toBeGreaterThan(0);
            expect(unrooted[index] as number).toBeGreaterThan(0);
            expect(unrooted[index] as number).toBeLessThanOrEqual(value);
        });
    });

    it("every frame is well formed and every pseudocode line is used", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const usedLines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber as number).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
            usedLines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const entity of frame.entities) {
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        });
        expect([...usedLines].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
    });
});
