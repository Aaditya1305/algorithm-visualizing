/** Longest-block brute-force check, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./ratcliff-obershelp-similarity";
import type { VisualFrame } from "@/types";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

interface Block {
    aStart: number;
    bStart: number;
    size: number;
}

/** Independent longest common substring, used to validate each recorded block. */
function longestCommonSubstring(a: string, b: string): number {
    let best = 0;
    for (let i = 0; i < a.length; i += 1) {
        for (let j = 0; j < b.length; j += 1) {
            let k = 0;
            while (i + k < a.length && j + k < b.length && a[i + k] === b[j + k]) k += 1;
            best = Math.max(best, k);
        }
    }
    return best;
}

function ratio(input: unknown): { matched: number; ratio: number; blocks: Block[] } {
    const list = frames(input);
    const last = list[list.length - 1];
    const blocks = ((last?.meta["matches"] as number[][]) ?? []).map((entry) => ({
        aStart: entry[0] ?? 0,
        bStart: entry[1] ?? 0,
        size: entry[2] ?? 0,
    }));
    const matched = Number(last?.meta["matched"]);
    const total = String(last?.meta["a"]).length + String(last?.meta["b"]).length;
    return { matched, ratio: total === 0 ? 1 : (2 * matched) / total, blocks };
}

describe("Ratcliff-Obershelp Similarity", () => {
    it("scores identical strings as one and disjoint strings as zero", () => {
        expect(ratio({ a: "algorithm", b: "algorithm" }).ratio).toBe(1);
        expect(ratio({ a: "abc", b: "xyz" }).ratio).toBe(0);
        expect(ratio({ a: "", b: "" }).ratio).toBe(1);
    });

    it("is symmetric", () => {
        for (const [a, b] of [["kitten", "sitting"], ["abcd", "bcde"], ["", "abc"], ["banana", "bandana"]]) {
            expect(ratio({ a, b }).matched).toBe(ratio({ a: b, b: a }).matched);
        }
    });

    it("records only genuine, non-overlapping common blocks", () => {
        for (const [a, b] of [["xabcdey", "pabcdq"], ["kitten", "sitting"], ["banana", "ananas"]]) {
            const { blocks } = ratio({ a, b });
            let covered = 0;
            for (const block of blocks) {
                expect(block.size).toBeGreaterThan(0);
                expect(a.slice(block.aStart, block.aStart + block.size)).toBe(
                    b.slice(block.bStart, block.bStart + block.size),
                );
                covered += block.size;
            }
            expect(covered).toBe(ratio({ a, b }).matched);
            for (let i = 0; i < blocks.length; i += 1) {
                for (let j = i + 1; j < blocks.length; j += 1) {
                    const p = blocks[i] as Block;
                    const q = blocks[j] as Block;
                    const aOverlap = p.aStart < q.aStart + q.size && q.aStart < p.aStart + p.size;
                    expect(aOverlap).toBe(false);
                }
            }
        }
    });

    it("matches the known worked example", () => {
        const result = ratio({ a: "xabcdey", b: "pabcdq" });
        expect(result.matched).toBe(4);
        expect(result.ratio).toBeCloseTo(8 / 13, 12);
        expect(result.blocks[0]?.size).toBe(longestCommonSubstring("xabcdey", "pabcdq"));
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});
