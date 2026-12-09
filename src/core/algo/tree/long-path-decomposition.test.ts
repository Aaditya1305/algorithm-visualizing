/**
 * long-path-decomposition.test.ts – Property checks for Long-Path Decomposition.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import longPathDecomposition from "./long-path-decomposition";

const input = longPathDecomposition.defaultInput as {
    parentMap: Record<string, string | null>;
    ids: string[];
};

function collect(): VisualFrame[] {
    return [...longPathDecomposition.run(longPathDecomposition.defaultInput)];
}

/** Independent reference: recursive heights plus a greedy tallest-child walk. */
function naivePaths(): { paths: string[][]; height: Record<string, number> } {
    const children = new Map<string, string[]>();
    for (const id of input.ids) {
        children.set(id, []);
    }
    let root = input.ids[0] ?? "";
    for (const [child, parent] of Object.entries(input.parentMap)) {
        if (parent === null) {
            root = child;
        } else {
            children.get(parent)?.push(child);
        }
    }
    const height = new Map<string, number>();
    const measure = (id: string): number => {
        const kids = children.get(id) ?? [];
        const h = kids.length === 0 ? 0 : 1 + Math.max(...kids.map(measure));
        height.set(id, h);
        return h;
    };
    measure(root);

    const assigned = new Set<string>();
    const paths: string[][] = [];
    for (const seed of input.ids) {
        if (assigned.has(seed)) {
            continue;
        }
        const path: string[] = [];
        let cursor: string | undefined = seed;
        while (cursor !== undefined) {
            assigned.add(cursor);
            path.push(cursor);
            const kids = children.get(cursor) ?? [];
            let next: string | undefined;
            let best = -1;
            for (const kid of kids) {
                const h = height.get(kid) ?? 0;
                if (h > best) {
                    best = h;
                    next = kid;
                }
            }
            cursor = next;
        }
        paths.push(path);
    }
    return { paths, height: Object.fromEntries(height) };
}

describe("LongPathDecomposition", () => {
    it("matches the naive reference for paths and heights", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        const reference = naivePaths();
        expect(last?.meta.paths).toEqual(reference.paths);
        expect(last?.meta.height).toEqual(reference.height);
    });

    it("partitions every node exactly once into downward chains ending at leaves", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        const paths = last?.meta.paths as string[][];
        const seen = new Set<string>();
        for (const path of paths) {
            expect(path.length).toBeGreaterThan(0);
            for (let i = 0; i < path.length; i += 1) {
                expect(seen.has(path[i] ?? "")).toBe(false);
                seen.add(path[i] ?? "");
                if (i > 0) {
                    expect(input.parentMap[path[i] ?? ""]).toBe(path[i - 1]);
                }
            }
            const tail = path[path.length - 1] ?? "";
            const hasChild = input.ids.some((id) => input.parentMap[id] === tail);
            expect(hasChild).toBe(false);
        }
        expect(seen.size).toBe(input.ids.length);
        const leafCount = input.ids.filter(
            (id) => !input.ids.some((other) => input.parentMap[other] === id),
        ).length;
        expect(paths.length).toBe(leafCount);
    });

    it("emits well-formed frames", () => {
        const frames = collect();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            const entityIds = new Set(frame.entities.map((e) => e.id));
            for (const edge of frame.edges) {
                expect(entityIds.has(edge.sourceId)).toBe(true);
                expect(entityIds.has(edge.targetId)).toBe(true);
            }
        });
    });

    it("terminates and is deterministic", () => {
        expect(collect().length).toBeLessThan(1000);
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });
});
