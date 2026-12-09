/**
 * balanced-parentheses-tree.test.ts – Property checks for the BP tree.
 *
 * The parent/children/subtree report is derived by the module from the
 * parentheses sequence alone. It is compared here with a naive adjacency
 * reference built directly from the parent array.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./balanced-parentheses-tree";

const input = mod.defaultInput as { parents: number[]; queries: number[] };

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function naive(): Map<number, { parent: number; children: number[]; subtree: number }> {
    const children: number[][] = input.parents.map(() => []);
    for (let node = 0; node < input.parents.length; node += 1) {
        const parent = input.parents[node] as number;
        if (parent >= 0) {
            children[parent]?.push(node);
        }
    }
    const subtree = (node: number): number =>
        1 + (children[node] ?? []).reduce((sum, child) => sum + subtree(child), 0);
    const result = new Map<number, { parent: number; children: number[]; subtree: number }>();
    for (let node = 0; node < input.parents.length; node += 1) {
        result.set(node, {
            parent: input.parents[node] as number,
            children: [...(children[node] ?? [])],
            subtree: subtree(node),
        });
    }
    return result;
}

function parseReport(frame: VisualFrame | undefined): Map<number, { parent: number; children: number[]; subtree: number }> {
    const result = new Map<number, { parent: number; children: number[]; subtree: number }>();
    for (const row of (frame?.meta.report as string[]) ?? []) {
        const [node, parent, children, subtree] = row.split("|");
        result.set(Number(node), {
            parent: Number(parent),
            children: children === "" ? [] : children.split(",").map(Number),
            subtree: Number(subtree),
        });
    }
    return result;
}

describe("BalancedParenthesesTree", () => {
    it("derives parent, children, and subtree size from the sequence", () => {
        const frames = drain();
        const last = frames.at(-1);
        expect(last?.meta.balanced).toBe(true);
        expect(parseReport(last)).toEqual(naive());
    });

    it("reports rank/select consistently", () => {
        const frame = drain().find((item) => item.meta.rank !== undefined);
        expect(frame).toBeDefined();
        const rank = Number(frame?.meta.rank);
        const select = Number(frame?.meta.select);
        expect(rank).toBeGreaterThanOrEqual(0);
        expect(select).toBeGreaterThanOrEqual(0);
        expect(frame?.entities[select]?.label).toBe("(");
    });

    it("emits well-formed frames", () => {
        const frames = drain();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
        });
    });

    it("references every pseudocode line", () => {
        const used = new Set(drain().map((frame) => frame.codeLineNumber));
        mod.pseudocode?.forEach((_, index) => {
            expect(used.has(index)).toBe(true);
        });
    });

    it("terminates and is deterministic", () => {
        expect(drain().length).toBeLessThan(1000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
