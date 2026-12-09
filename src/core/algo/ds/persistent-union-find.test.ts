/**
 * persistent-union-find.test.ts – Property checks for Persistent Union-Find.
 *
 * The reference model replays the operations naively for every version and
 * compares the versioned answers with a straightforward snapshot.
 */

import { describe, expect, it } from "vitest";
import persistentUnionFind from "./persistent-union-find";

interface Operation {
    op: "union" | "find";
    a?: number;
    b?: number;
    x?: number;
    version?: number;
}

function collect(input: unknown) {
    return [...persistentUnionFind.run(input)];
}

/** Naive model: keep a full parent snapshot after every union, using union by size. */
function reference(n: number, ops: Operation[]): Array<number[]> {
    const snapshots: Array<number[]> = [];
    let parent = Array.from({ length: n }, (_, i) => i);
    const size = Array.from({ length: n }, () => 1);
    const find = (x: number): number => (parent[x] === x ? x : find(parent[x] as number));
    snapshots.push([...parent]);
    for (const op of ops) {
        if (op.op === "union" && op.a !== undefined && op.b !== undefined) {
            const ra = find(op.a);
            const rb = find(op.b);
            if (ra !== rb) {
                const big = (size[ra] ?? 1) >= (size[rb] ?? 1) ? ra : rb;
                const small = big === ra ? rb : ra;
                size[big] = (size[ra] ?? 1) + (size[rb] ?? 1);
                parent[small] = big;
                parent = [...parent];
                snapshots.push([...parent]);
            }
        }
    }
    return snapshots;
}

describe("PersistentUnionFind", () => {
    it("yields well-formed frames that terminate", () => {
        const frames = collect(persistentUnionFind.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("grid");
            expect(typeof frame.description).toBe("string");
            const pseudo = persistentUnionFind.pseudocode ?? [];
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pseudo.length);
        });
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(
            collect(persistentUnionFind.defaultInput).map((f) => f.codeLineNumber),
        );
        const pseudo = persistentUnionFind.pseudocode ?? [];
        for (let line = 0; line < pseudo.length; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("matches the naive replay for every past version", () => {
        const ops: Operation[] = [
            { op: "union", a: 0, b: 1 },
            { op: "union", a: 2, b: 3 },
            { op: "union", a: 1, b: 2 },
            { op: "union", a: 4, b: 0 },
            { op: "union", a: 3, b: 4 },
        ];
        const n = 5;
        const snapshots = reference(n, ops);
        const queries: Operation[] = [];
        for (let version = 0; version < snapshots.length; version += 1) {
            for (let x = 0; x < n; x += 1) {
                queries.push({ op: "find", x, version });
            }
        }
        const frames = collect({ n, ops: [...ops, ...queries] });
        const answers = frames.filter((f) => f.description.startsWith("Following version"));
        expect(answers.length).toBe(queries.length);
        queries.forEach((query, index) => {
            const snapshot = snapshots[query.version ?? 0] ?? [];
            const expectedRoot = (() => {
                let cursor = query.x ?? 0;
                for (let guard = 0; guard <= n; guard += 1) {
                    const next = snapshot[cursor] ?? cursor;
                    if (next === cursor) return cursor;
                    cursor = next;
                }
                return cursor;
            })();
            const answer = answers[index];
            expect(answer?.description).toContain(`root ${expectedRoot}.`);
        });
    });

    it("is deterministic for the same input", () => {
        const first = collect(persistentUnionFind.defaultInput);
        const second = collect(persistentUnionFind.defaultInput);
        expect(second.map((f) => f.description)).toEqual(first.map((f) => f.description));
        expect(second.map((f) => f.entities.map((e) => e.label))).toEqual(
            first.map((f) => f.entities.map((e) => e.label)),
        );
    });
});
