/** Three-way merge identity properties, conflict handling, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./three-way-merge";
import type { VisualFrame } from "@/types";

function lines(text: string): string[] {
    return text.length === 0 ? [] : text.split("\n");
}

function merge(base: string, ours: string, theirs: string): string[] {
    const frames = [...mod.run({ base, ours, theirs })];
    return (frames[frames.length - 1]?.meta["merged"] as string[]) ?? [];
}

function conflictsIn(merged: string[]): number {
    return merged.filter((line) => line.startsWith("<<<<<<<")).length;
}

function checkFrames(frames: VisualFrame[], coverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lineNumbers = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        const ids = new Set<string>();
        frame.entities.forEach((entity) => {
            expect(entity.id).toBeTruthy();
            expect(ids.has(entity.id)).toBe(false);
            ids.add(entity.id);
        });
        lineNumbers.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lineNumbers.has(i)).toBe(true);
}

describe("Three-Way Merge", () => {
    const base = "a\nb\nc\nd";
    const ours = "a\nB\nc\nd2";
    const theirs = "a\nb\nC\nd2";

    it("copies the other side when one side is unchanged", () => {
        expect(merge(base, base, theirs)).toEqual(lines(theirs));
        expect(merge(base, ours, base)).toEqual(lines(ours));
    });

    it("keeps one copy when both sides agree", () => {
        const side = "a\nX\nc\nd";
        expect(merge(base, side, side)).toEqual(lines(side));
        expect(conflictsIn(merge(base, side, side))).toBe(0);
    });

    it("merges independent changes from both sides", () => {
        const merged = merge("a\nb\nx\nc\ny\nd", "a\nB\nx\nc\ny\nd2", "a\nb\nx\nC\ny\nd2");
        expect(merged).toEqual(["a", "B", "x", "C", "y", "d2"]);
        expect(conflictsIn(merged)).toBe(0);
    });

    it("treats adjacent changes without a shared anchor as one conflict", () => {
        const merged = merge("a\nb\nc", "a\nB\nc", "a\nb\nC");
        expect(conflictsIn(merged)).toBe(1);
    });

    it("reports a conflict when both sides change the same span differently", () => {
        const merged = merge(base, "a\nONE\nc", "a\nTWO\nc");
        expect(conflictsIn(merged)).toBe(1);
        expect(merged).toContain("ONE");
        expect(merged).toContain("TWO");
        expect(merged[0]).toBe("a");
        expect(merged[merged.length - 1]).toBe("c");
    });

    it("merges identical insertions at the same point without a conflict", () => {
        expect(merge("a\nb", "a\nX\nb", "a\nX\nb")).toEqual(["a", "X", "b"]);
    });

    it("handles empty sides", () => {
        expect(merge("", "", "")).toEqual([]);
        expect(merge("", "x", "")).toEqual(["x"]);
        expect(merge("", "", "y")).toEqual(["y"]);
        expect(conflictsIn(merge("", "x", "y"))).toBe(1);
    });

    it("merges the documented default into four distinct regions", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const merged = frames[frames.length - 1]?.meta["merged"] as string[];
        expect(merged).toContain("color blue");
        expect(merged).toContain("size large");
        expect(merged).toContain("note new");
        expect(merged).toContain("price twelve");
        expect(merged).toContain("price eleven");
        expect(conflictsIn(merged)).toBe(1);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)], true);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });
});
