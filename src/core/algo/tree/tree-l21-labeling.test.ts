/**
 * tree-l21-labeling.test.ts - Exhaustive labeling oracle, constraint check,
 * frame shape, determinism, and termination for L(2,1)-labeling.
 */

import { describe, expect, it } from "vitest";
import mod from "./tree-l21-labeling";

interface L21Input {
    parentMap: Record<string, string | null>;
    ids: string[];
}

function treeData(input: L21Input): {
    children: Map<string, string[]>;
    root: string;
    preorder: string[];
    distance: Map<string, Map<string, number>>;
    delta: number;
} {
    const children = new Map<string, string[]>(input.ids.map((id) => [id, []]));
    const adjacency = new Map<string, string[]>(input.ids.map((id) => [id, []]));
    for (const [child, parent] of Object.entries(input.parentMap)) {
        if (parent && children.has(parent) && children.has(child)) {
            children.get(parent)?.push(child);
            adjacency.get(parent)?.push(child);
            adjacency.get(child)?.push(parent);
        }
    }
    const root = input.ids.find((id) => !input.parentMap[id]) ?? input.ids[0];
    const preorder: string[] = [];
    const walk = (id: string): void => {
        preorder.push(id);
        for (const child of children.get(id) ?? []) {
            walk(child);
        }
    };
    walk(root);
    const distance = new Map<string, Map<string, number>>();
    for (const from of input.ids) {
        const dist = new Map<string, number>([[from, 0]]);
        const queue = [from];
        while (queue.length > 0) {
            const current = queue.shift() as string;
            for (const next of adjacency.get(current) ?? []) {
                if (!dist.has(next)) {
                    dist.set(next, (dist.get(current) ?? 0) + 1);
                    queue.push(next);
                }
            }
        }
        distance.set(from, dist);
    }
    const degrees = new Map(input.ids.map((id) => [id, (adjacency.get(id) ?? []).length]));
    return { children, root, preorder, distance, delta: Math.max(0, ...degrees.values()) };
}

/** Independent oracle: exhaustive labeling with distance-based pruning. */
function bruteSpan(input: L21Input): number {
    const { preorder, distance, delta } = treeData(input);
    const bound = delta + 3;
    const labels = new Map<string, number>();
    let best = Infinity;
    const assign = (index: number, currentMax: number): void => {
        if (currentMax >= best) {
            return;
        }
        if (index === preorder.length) {
            best = currentMax;
            return;
        }
        const node = preorder[index] as string;
        for (let label = 0; label <= bound; label += 1) {
            let legal = true;
            for (const [other, otherLabel] of labels) {
                const d = distance.get(node)?.get(other) ?? Infinity;
                if (d === 1 && Math.abs(label - otherLabel) < 2) {
                    legal = false;
                    break;
                }
                if (d === 2 && label === otherLabel) {
                    legal = false;
                    break;
                }
            }
            if (!legal) {
                continue;
            }
            labels.set(node, label);
            assign(index + 1, Math.max(currentMax, label));
            labels.delete(node);
        }
    };
    assign(0, 0);
    return best;
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

function randomInput(n: number, random: () => number): L21Input {
    const ids = Array.from({ length: n }, (_, i) => `V${i}`);
    const parentMap: Record<string, string | null> = {};
    for (let i = 1; i < n; i += 1) {
        parentMap[ids[i] as string] = ids[Math.floor(random() * i)] as string;
    }
    return { parentMap, ids };
}

describe("L(2,1)-Labeling of a Tree", () => {
    it("matches the exhaustive oracle on the default input", () => {
        const input = mod.defaultInput as L21Input;
        const frames = [...mod.run(input)];
        expect(frames[frames.length - 1]?.meta["span"]).toBe(bruteSpan(input));
    });

    it("matches the exhaustive oracle on random trees", () => {
        const random = seeded(314159);
        for (let trial = 0; trial < 10; trial += 1) {
            const input = randomInput(2 + Math.floor(random() * 5), random);
            const frames = [...mod.run(input)];
            expect(frames[frames.length - 1]?.meta["span"], `trial ${trial}`).toBe(bruteSpan(input));
        }
    });

    it("returns labels that satisfy both spacing rules", () => {
        const input = mod.defaultInput as L21Input;
        const { distance, delta } = treeData(input);
        const frames = [...mod.run(input)];
        const labels = frames[frames.length - 1]?.meta["labels"] as Record<string, number>;
        for (const [a, b] of Object.entries(labels)) {
            for (const [c, d] of Object.entries(labels)) {
                if (a < c) {
                    const dist = distance.get(a)?.get(c) ?? Infinity;
                    if (dist === 1) {
                        expect(Math.abs(b - d)).toBeGreaterThanOrEqual(2);
                    }
                    if (dist === 2) {
                        expect(b).not.toBe(d);
                    }
                }
            }
        }
        expect(Math.max(...Object.values(labels))).toBeLessThanOrEqual(delta + 2);
    });

    it("every frame is well formed and every pseudocode line is used", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const usedLines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber as number).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
            usedLines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const entity of frame.entities) {
                expect(typeof entity.metadata["parentId"]).toBe("string");
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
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
