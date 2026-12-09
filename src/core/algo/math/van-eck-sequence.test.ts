/** Independent oracle, frame shape, determinism, and termination for Van Eck's sequence. */
import { describe, expect, it } from "vitest";
import mod from "./van-eck-sequence";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        frame.entities.forEach((entity) => {
            expect(entity.id).toBeTruthy();
            expect(entity.type).toBe("bar");
        });
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

// Independent oracle: scan backward for the previous occurrence, no hash map.
function oracle(count: number): number[] {
    const a = [0];
    while (a.length < count) {
        const prev = a[a.length - 1] as number;
        let found = -1;
        for (let i = a.length - 2; i >= 0; i -= 1) {
            if (a[i] === prev) {
                found = i;
                break;
            }
        }
        a.push(found === -1 ? 0 : a.length - 1 - found);
    }
    return a;
}

function terms(input: unknown): number[] {
    const frames = [...mod.run(input)];
    const raw = frames[frames.length - 1]?.meta["terms"];
    return Array.isArray(raw) ? raw.map((value) => Number(value)) : [];
}

const KNOWN = [0, 0, 1, 0, 2, 0, 2, 2, 1, 6, 0, 5, 0, 2, 6, 5, 4, 0, 5, 3];

describe("Van Eck's Sequence", () => {
    it("reproduces the known prefix", () => {
        expect(terms({ terms: 20 })).toEqual(KNOWN);
    });

    for (const count of [3, 7, 20, 41, 60]) {
        it(`matches the backward-scan oracle for ${count} terms`, () => {
            expect(terms({ terms: count })).toEqual(oracle(count));
        });
    }

    it("defines every term from the one before it", () => {
        const a = terms({ terms: 40 });
        for (let n = 1; n < a.length; n += 1) {
            const prev = a[n - 1] as number;
            let earlier = -1;
            for (let m = n - 2; m >= 0; m -= 1) {
                if (a[m] === prev) {
                    earlier = m;
                    break;
                }
            }
            expect(a[n]).toBe(earlier === -1 ? 0 : n - 1 - earlier);
        }
    });

    it("clamps the requested count into a safe range", () => {
        expect(terms({ terms: 0 }).length).toBe(1);
        expect(terms({}).length).toBe(20);
        expect(terms({ terms: 1000 }).length).toBe(60);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
