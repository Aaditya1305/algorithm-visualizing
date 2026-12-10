/**
 * e-graph.test.ts - Independent congruence-closure reference, frame shape
 * checks, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./e-graph";
import type { VisualFrame } from "@/types";

type Raw = string | Raw[];

function render(term: Raw): string {
    return typeof term === "string" ? term : `${term[0]}(${term.slice(1).map(render).join(",")})`;
}

/** Naive closure: build e-nodes, union the requested pairs, then refine. */
function reference(terms: Raw[], merges: Array<[string, string]>): string[] {
    const parent: number[] = [];
    const enodes: Array<{ op: string; kids: number[]; id: number }> = [];
    const termId = new Map<string, number>();

    const find = (value: number): number => {
        let x = value;
        while ((parent[x] ?? x) !== x) x = parent[x] ?? x;
        return x;
    };
    const union = (a: number, b: number): boolean => {
        const ra = find(a);
        const rb = find(b);
        if (ra === rb) return false;
        if (ra < rb) parent[rb] = ra;
        else parent[ra] = rb;
        return true;
    };
    const add = (term: Raw): number => {
        if (typeof term === "string") {
            const hit = termId.get(term);
            if (hit !== undefined) return hit;
            const id = parent.length;
            parent.push(id);
            termId.set(term, id);
            return id;
        }
        const kids = term.slice(1).map(add);
        const id = parent.length;
        parent.push(id);
        enodes.push({ op: String(term[0]), kids, id });
        termId.set(render(term), id);
        return id;
    };

    for (const term of terms) add(term);
    for (const [a, b] of merges) {
        const ia = termId.get(a);
        const ib = termId.get(b);
        if (ia !== undefined && ib !== undefined) union(ia, ib);
    }

    let changed = true;
    while (changed) {
        changed = false;
        const seen = new Map<string, number>();
        for (const en of enodes) {
            const sig = `${en.op}(${en.kids.map(find).join(",")})`;
            const rep = find(en.id);
            const previous = seen.get(sig);
            if (previous === undefined) seen.set(sig, rep);
            else if (find(previous) !== rep) {
                union(previous, rep);
                changed = true;
            }
        }
    }

    const groups = new Map<number, string[]>();
    for (const [term, id] of termId) {
        const rep = find(id);
        const list = groups.get(rep);
        if (list) list.push(term);
        else groups.set(rep, [term]);
    }
    return [...groups.values()]
        .map((g) => g.sort().join(","))
        .sort((a, b) => a.localeCompare(b));
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((e) => e.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("E-Graph", () => {
    it("matches a naive congruence closure on the default input", () => {
        const input = mod.defaultInput as { terms: Raw[]; merges: Array<[string, string]> };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        expect(frames[frames.length - 1]?.meta["classes"]).toEqual(reference(input.terms, input.merges));
    });

    it("handles transitive merges, independent merges, and no merges", () => {
        const cases: Array<{ terms: Raw[]; merges: Array<[string, string]> }> = [
            {
                terms: ["a", "b", "c", ["f", "a"], ["f", "b"], ["f", "c"]],
                merges: [["a", "b"], ["b", "c"]],
            },
            {
                terms: ["x", "y", ["p", "x"], ["p", "y"], ["q", ["p", "x"]], ["q", ["p", "y"]]],
                merges: [["x", "y"]],
            },
            { terms: ["u", "v", ["h", "u"], ["h", "v"]], merges: [] },
            { terms: ["m", ["f", "a"], ["f", "a", "b"]], merges: [] },
        ];
        for (const c of cases) {
            const frames = [...mod.run(c)];
            checkFrames(frames);
            expect(frames[frames.length - 1]?.meta["classes"]).toEqual(reference(c.terms, c.merges));
        }
    });

    it("is deterministic and terminates", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
