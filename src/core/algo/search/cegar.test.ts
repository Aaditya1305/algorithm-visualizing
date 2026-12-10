/**
 * cegar.test.ts – Concrete reachability oracle.
 *
 * A plain BFS over the concrete diagonal transitions decides whether the bad
 * state is reachable. CEGAR must agree, and an UNSAFE verdict must carry a
 * concrete witness that really is the bad state.
 */

import { describe, expect, it } from "vitest";
import cegar from "./cegar";

function drain(input: unknown) {
    return [...cegar.run(input)];
}

function referencedLines(frames: ReturnType<typeof drain>): number[] {
    return [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort((a, b) => a - b);
}

function reachable(size: number, badX: number, badY: number): boolean {
    const seen = new Set<string>();
    const queue: Array<[number, number]> = [[0, 0]];
    while (queue.length > 0) {
        const [x, y] = queue.shift() as [number, number];
        const key = `${x},${y}`;
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        if (x === badX && y === badY) {
            return true;
        }
        if (x + 1 <= size && y + 1 <= size) {
            queue.push([x + 1, y + 1]);
        }
    }
    return false;
}

describe("Cegar", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(cegar.defaultInput);
        const pseudo = cegar.pseudocode ?? [];

        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.layout).toBe("grid");
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pseudo.length);
        });

        expect(referencedLines(frames)).toEqual(pseudo.map((_, index) => index));
        expect(frames.length).toBeLessThan(2000);
    });

    it("is deterministic", () => {
        const first = drain(cegar.defaultInput);
        const second = drain(cegar.defaultInput);
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    });

    it("agrees with concrete reachability", () => {
        const cases: Array<[number, number, number]> = [
            [4, 2, 0],
            [4, 2, 2],
            [4, 1, 2],
            [4, 0, 0],
            [3, 3, 1],
        ];

        for (const [size, badX, badY] of cases) {
            const frames = drain({ size, badX, badY });
            const meta = frames.at(-1)?.meta ?? {};
            const expected = reachable(size, badX, badY) ? "UNSAFE" : "SAFE";
            expect(meta.verdict).toBe(expected);

            if (expected === "UNSAFE") {
                const replay = String(meta.replay ?? "");
                const last = replay.split(">").at(-1);
                expect(last).toBe(`${badX},${badY}`);
            }
        }
    });
});
