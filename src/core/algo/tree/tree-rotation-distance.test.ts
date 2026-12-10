/**
 * tree-rotation-distance.test.ts - Independent rotation-graph BFS, frame shape,
 * determinism, and termination for rotation distance.
 */

import { describe, expect, it } from "vitest";
import mod from "./tree-rotation-distance";

type Shape = number | [Shape, Shape];

const key = (shape: Shape): string => JSON.stringify(shape);

function leaves(shape: Shape): number[] {
    return Array.isArray(shape) ? [...leaves(shape[0]), ...leaves(shape[1])] : [shape];
}

/** Independent neighbor enumeration: rotate at every internal child. */
function neighborKeys(shape: Shape): string[] {
    const out: string[] = [];
    const rec = (node: Shape, rebuild: (next: Shape) => Shape): void => {
        if (!Array.isArray(node)) {
            return;
        }
        const [left, right] = node;
        if (Array.isArray(left)) {
            out.push(key(rebuild([left[0], [left[1], right]])));
        }
        if (Array.isArray(right)) {
            out.push(key(rebuild([[left, right[0]], right[1]])));
        }
        rec(left, (next) => rebuild([next, right]));
        rec(right, (next) => rebuild([left, next]));
    };
    rec(shape, (next) => next);
    return [...new Set(out)];
}

/** Oracle: plain BFS written separately from the module. */
function oracleDistance(source: Shape, target: Shape): number {
    const targetKey = key(target);
    const seen = new Set<string>([key(source)]);
    const queue: Array<{ shape: Shape; d: number }> = [{ shape: source, d: 0 }];
    while (queue.length > 0) {
        const { shape, d } = queue.shift() as { shape: Shape; d: number };
        if (key(shape) === targetKey) {
            return d;
        }
        for (const nextKey of neighborKeys(shape)) {
            if (!seen.has(nextKey)) {
                seen.add(nextKey);
                queue.push({ shape: JSON.parse(nextKey) as Shape, d: d + 1 });
            }
        }
    }
    return -1;
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

function randomShape(n: number, random: () => number, offset = 1): Shape {
    if (n === 1) {
        return offset;
    }
    const split = 1 + Math.floor(random() * (n - 1));
    return [randomShape(split, random, offset), randomShape(n - split, random, offset + split)];
}

function randomRotation(shape: Shape, random: () => number): Shape {
    const options = neighborKeys(shape);
    if (options.length === 0) {
        return shape;
    }
    return JSON.parse(options[Math.floor(random() * options.length)] as string) as Shape;
}

describe("Tree Rotation Distance", () => {
    it("matches the independent BFS on the default input", () => {
        const input = mod.defaultInput as { source: Shape; target: Shape };
        const frames = [...mod.run(input)];
        expect(frames[frames.length - 1]?.meta["distance"]).toBe(
            oracleDistance(input.source, input.target),
        );
    });

    it("matches the independent BFS on random tree pairs", () => {
        const random = seeded(98765);
        for (let trial = 0; trial < 25; trial += 1) {
            const n = 1 + Math.floor(random() * 6);
            const source = randomShape(n, random);
            let target = source;
            const rotations = Math.floor(random() * 4);
            for (let r = 0; r < rotations; r += 1) {
                target = randomRotation(target, random);
            }
            const frames = [...mod.run({ source, target })];
            expect(frames[frames.length - 1]?.meta["distance"], `trial ${trial}`).toBe(
                oracleDistance(source, target),
            );
        }
    });

    it("replays a valid rotation chain that preserves inorder", () => {
        const input = mod.defaultInput as { source: Shape; target: Shape };
        const frames = [...mod.run(input)];
        const shapes = frames
            .map((frame) => frame.meta["shape"] as string)
            .filter((value, index, all) => index === 0 || value !== all[index - 1]);
        expect(leaves(JSON.parse(shapes[0] as string) as Shape)).toEqual(leaves(input.source));
        for (let i = 1; i < shapes.length; i += 1) {
            expect(neighborKeys(JSON.parse(shapes[i - 1] as string) as Shape)).toContain(shapes[i]);
        }
        expect(shapes[shapes.length - 1]).toBe(key(input.target));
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
