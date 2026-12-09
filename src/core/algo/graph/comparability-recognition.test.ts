import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import comparability from "./comparability-recognition";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

function collect(input: unknown): VisualFrame[] {
    return [...comparability.run(input)];
}

function graphFrom(n: number, edges: Array<[number, number]>): Record<string, string[]> {
    const graph: Record<string, string[]> = {};
    for (let i = 0; i < n; i += 1) {
        graph[`v${i}`] = [];
    }
    for (const [u, v] of edges) {
        graph[`v${u}`]?.push(`v${v}`);
        graph[`v${v}`]?.push(`v${u}`);
    }
    return graph;
}

/** Independent brute force over all 2^m edge orientations. */
function isComparability(n: number, edges: Array<[number, number]>): boolean {
    const m = edges.length;
    for (let mask = 0; mask < 1 << m; mask += 1) {
        const dir = new Map<string, 1 | -1>();
        edges.forEach(([u, v], i) => {
            dir.set(`${u}-${v}`, (mask >> i) & 1 ? 1 : -1);
        });
        const arcs: Array<[number, number]> = [];
        for (const [u, v] of edges) {
            if (dir.get(`${u}-${v}`) === 1) {
                arcs.push([u, v]);
            } else {
                arcs.push([v, u]);
            }
        }
        let ok = true;
        for (const [a, b] of arcs) {
            for (const [b2, c] of arcs) {
                if (b === b2 && a !== c) {
                    const lo = Math.min(a, c);
                    const hi = Math.max(a, c);
                    const k = `${lo}-${hi}`;
                    if (!dir.has(k)) {
                        ok = false;
                    } else {
                        const want = a < c ? 1 : -1;
                        if (dir.get(k) !== want) {
                            ok = false;
                        }
                    }
                }
            }
        }
        if (ok) {
            return true;
        }
    }
    return false;
}

describe("Comparability Graph Recognition", () => {
    it("matches brute force on random small graphs", () => {
        let seed = 4242;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 15; trial += 1) {
            const n = 3 + (rand() % 3);
            const edges: Array<[number, number]> = [];
            for (let u = 0; u < n; u += 1) {
                for (let v = u + 1; v < n; v += 1) {
                    if (rand() % 2 === 0) {
                        edges.push([u, v]);
                    }
                }
            }
            const frames = collect({ graph: graphFrom(n, edges) });
            const last = frames[frames.length - 1];
            expect(last).toBeDefined();
            expect(last?.meta.comparable).toBe(isComparability(n, edges));
        }
    });

    it("recognizes the square but rejects the 5-cycle", () => {
        const square = collect({
            graph: { A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["C", "A"] },
        });
        expect(square[square.length - 1]?.meta.comparable).toBe(true);
        const five = collect({
            graph: { A: ["B", "E"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "A"] },
        });
        expect(five[five.length - 1]?.meta.comparable).toBe(false);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(comparability.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(comparability.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const entity of frame.entities) {
                expect(VALID.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID.has(edge.state)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(comparability.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const count = collect(comparability.defaultInput).length;
        expect(count).toBeLessThan(20000);
        expect(JSON.stringify(collect(comparability.defaultInput))).toBe(
            JSON.stringify(collect(comparability.defaultInput)),
        );
    });
});
