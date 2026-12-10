/**
 * matroid-intersection.test.js – Exhaustive subset oracle for the graphic ×
 * partition matroid, frame shape, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./matroid-intersection";

interface Task {
    vertices: string[];
    edges: Array<[string, string, string]>;
}

const frames = (input: unknown = mod.defaultInput) => [...mod.run(input)];

function bruteMax(task: Task): number {
    const m = task.edges.length;
    let best = 0;
    for (let mask = 0; mask < 1 << m; mask += 1) {
        const parent = new Map(task.vertices.map((v) => [v, v]));
        const find = (x: string): string => {
            let root = x;
            while ((parent.get(root) ?? root) !== root) root = parent.get(root) ?? root;
            return root;
        };
        const colors = new Set<string>();
        let ok = true;
        let size = 0;
        for (let i = 0; i < m && ok; i += 1) {
            if ((mask & (1 << i)) === 0) continue;
            const [u, v, color] = task.edges[i] as [string, string, string];
            if (colors.has(color)) {
                ok = false;
                break;
            }
            colors.add(color);
            const ru = find(u);
            const rv = find(v);
            if (ru === rv) {
                ok = false;
                break;
            }
            parent.set(ru, rv);
            size += 1;
        }
        if (ok) best = Math.max(best, size);
    }
    return best;
}

describe("Matroid Intersection", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const all = frames();
        const referenced = new Set<number>();
        for (const frame of all) {
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            referenced.add(frame.codeLineNumber ?? -1);
        }
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("matches the exhaustive maximum common independent set", () => {
        const task = mod.defaultInput as Task;
        const expected = bruteMax(task);
        expect(expected).toBe(4);
        const last = frames().at(-1);
        expect(last?.meta.size).toBe(expected);
        const elements = last?.meta.elements as number[];
        expect(elements).toHaveLength(expected);
    });

    it("keeps the final set independent in both matroids", () => {
        const task = mod.defaultInput as Task;
        const elements = frames().at(-1)?.meta.elements as number[];
        const colors = new Set<string>();
        const parent = new Map(task.vertices.map((v) => [v, v]));
        const find = (x: string): string => {
            let root = x;
            while ((parent.get(root) ?? root) !== root) root = parent.get(root) ?? root;
            return root;
        };
        for (const i of elements) {
            const [u, v, color] = task.edges[i] as [string, string, string];
            expect(colors.has(color)).toBe(false);
            colors.add(color);
            const ru = find(u);
            const rv = find(v);
            expect(ru).not.toBe(rv);
            parent.set(ru, rv);
        }
    });
});
