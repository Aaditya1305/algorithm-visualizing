/**
 * music-playlist-count.test.ts – Exhaustive playlist enumeration cross-check,
 * frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./music-playlist-count";

interface Case {
    songs: number;
    length: number;
    distinct: number;
    gap: number;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Enumerate every playlist and check the distinct-count and repeat-gap rules. */
function brute({ songs, length, distinct, gap }: Case): number {
    let count = 0;
    const seq: number[] = [];
    const rec = (): void => {
        if (seq.length === length) {
            if (new Set(seq).size !== distinct) {
                return;
            }
            const last = new Map<number, number>();
            for (let i = 0; i < seq.length; i += 1) {
                const song = seq[i] as number;
                const previous = last.get(song);
                if (previous !== undefined && i - previous - 1 < gap) {
                    return;
                }
                last.set(song, i);
            }
            count += 1;
            return;
        }
        for (let song = 0; song < songs; song += 1) {
            seq.push(song);
            rec();
            seq.pop();
        }
    };
    rec();
    return count;
}

function finalCount(input: Case): number {
    const frames = collect(input);
    const last = frames[frames.length - 1];
    return Number(last?.meta["count"]);
}

describe("MusicPlaylistCount", () => {
    it("matches exhaustive playlist enumeration", () => {
        const cases: Case[] = [
            { songs: 3, length: 3, distinct: 3, gap: 1 },
            { songs: 2, length: 2, distinct: 2, gap: 0 },
            { songs: 3, length: 4, distinct: 2, gap: 1 },
            { songs: 3, length: 5, distinct: 2, gap: 2 },
            { songs: 2, length: 3, distinct: 1, gap: 0 },
            { songs: 3, length: 0, distinct: 0, gap: 1 },
            { songs: 2, length: 3, distinct: 3, gap: 0 },
        ];
        for (const testCase of cases) {
            expect(finalCount(testCase)).toBe(brute(testCase));
        }
    });

    it("emits well-formed grid frames with in-range code lines", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates after a finite number of frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[frames.length - 1]?.meta["count"]).toBeTypeOf("number");
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
