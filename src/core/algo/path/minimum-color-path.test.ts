/**
 * minimum-color-path.test.ts - Simple-path brute force, frame shape,
 * termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./minimum-color-path";
import type { VisualFrame } from "@/types";

interface Input {
    graph?: Record<string, Array<[string, string]>>;
    start?: string;
    target?: string;
}

const defaults: Required<Input> = {
    graph: {
        A: [
            ["B", "red"],
            ["C", "blue"],
        ],
        B: [
            ["C", "green"],
            ["D", "blue"],
            ["E", "yellow"],
        ],
        C: [
            ["D", "red"],
            ["E", "yellow"],
        ],
        D: [["E", "green"]],
        E: [],
    },
    start: "A",
    target: "E",
};

function bruteForce(input: Required<Input>): number {
    let best = Number.POSITIVE_INFINITY;
    const dfs = (u: string, visited: Set<string>, colors: Set<string>): void => {
        if (u === input.target) {
            best = Math.min(best, colors.size);
            return;
        }
        if (colors.size >= best) return;
        for (const [v, color] of input.graph[u] ?? []) {
            if (visited.has(v)) continue;
            const fresh = !colors.has(color);
            visited.add(v);
            if (fresh) colors.add(color);
            dfs(v, visited, colors);
            if (fresh) colors.delete(color);
            visited.delete(v);
        }
    };
    dfs(input.start, new Set([input.start]), new Set());
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Minimum color path", () => {
    it("matches the brute-force simple-path optimum", () => {
        const frames = [...mod.run(defaults)];
        checkFrames(frames);
        const last = frames[frames.length - 1];
        expect(last.meta["colors"]).toBe(bruteForce(defaults));
    });

    it("reports a real path with the reported number of colors", () => {
        const frames = [...mod.run(defaults)];
        const last = frames[frames.length - 1];
        const path = String(last.meta["path"]).split("→");
        const colors = new Set<string>();
        for (let i = 0; i + 1 < path.length; i += 1) {
            const edge = (defaults.graph[path[i] as string] ?? []).find(([v]) => v === path[i + 1]);
            expect(edge).toBeDefined();
            colors.add(edge?.[1] as string);
        }
        expect(path[0]).toBe(defaults.start);
        expect(path[path.length - 1]).toBe(defaults.target);
        expect(colors.size).toBe(last.meta["colors"]);
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(seen.has(index)).toBe(true));
    });

    it("is deterministic for the same input", () => {
        expect([...mod.run(defaults)]).toEqual([...mod.run(defaults)]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
