import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import lightsOut from "./lights-out-gf2";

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
    return [...lightsOut.run(input)];
}

function graph(labels: string[], pairs: Array<[string, string]>): Record<string, string[]> {
    const adjacency: Record<string, string[]> = {};
    for (const label of labels) {
        adjacency[label] = [];
    }
    for (const [a, b] of pairs) {
        adjacency[a]?.push(b);
        adjacency[b]?.push(a);
    }
    return adjacency;
}

function effects(adjacency: Record<string, string[]>): Map<string, Set<string>> {
    const result = new Map<string, Set<string>>();
    for (const label of Object.keys(adjacency)) {
        const closed = new Set<string>([label, ...(adjacency[label] ?? [])]);
        result.set(label, closed);
    }
    return result;
}

/** Brute force: try every press subset and return the first that clears the board. */
function reference(adjacency: Record<string, string[]>, lit: string[]): string[] | null {
    const labels = Object.keys(adjacency);
    const n = labels.length;
    const effect = effects(adjacency);
    const litSet = new Set(lit);
    for (let mask = 0; mask < 1 << n; mask += 1) {
        const board = new Set(litSet);
        const presses: string[] = [];
        for (let i = 0; i < n; i += 1) {
            if (((mask >> i) & 1) === 0) {
                continue;
            }
            const label = labels[i] as string;
            presses.push(label);
            for (const toggled of effect.get(label) ?? []) {
                if (board.has(toggled)) {
                    board.delete(toggled);
                } else {
                    board.add(toggled);
                }
            }
        }
        if (board.size === 0) {
            return presses;
        }
    }
    return null;
}

describe("Lights Out (GF(2))", () => {
    it("agrees with brute force on random small boards", () => {
        let seed = 314159;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 14; trial += 1) {
            const n = 1 + (rand() % 8);
            const labels = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
            const pairs: Array<[string, string]> = [];
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    if (rand() % 2 === 0) {
                        pairs.push([labels[i] as string, labels[j] as string]);
                    }
                }
            }
            const adjacency = graph(labels, pairs);
            const lit = labels.filter(() => rand() % 2 === 0);
            const frames = collect({ graph: adjacency, lit });
            const meta = frames.at(-1)?.meta as Record<string, string | number | boolean>;
            const witness = reference(adjacency, lit);
            expect(meta.consistent).toBe(witness !== null);
            if (witness !== null) {
                const presses =
                    String(meta.presses).length > 0 ? String(meta.presses).split(",") : [];
                const effect = effects(adjacency);
                const board = new Set(lit);
                for (const press of presses) {
                    for (const toggled of effect.get(press) ?? []) {
                        if (board.has(toggled)) {
                            board.delete(toggled);
                        } else {
                            board.add(toggled);
                        }
                    }
                }
                expect(board.size).toBe(0);
            }
        }
    });

    it("solves the default 3x3 board", () => {
        const frames = collect(lightsOut.defaultInput);
        const meta = frames.at(-1)?.meta as Record<string, string | number | boolean>;
        expect(meta.consistent).toBe(true);
        expect(Number(meta.solutions)).toBeGreaterThanOrEqual(1);
        expect(meta.finalLit).toBe("");
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(lightsOut.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(lightsOut.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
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
        expect(lines.size).toBe(lightsOut.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(lightsOut.defaultInput);
        expect(first.length).toBeLessThan(300);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(lightsOut.defaultInput)));
    });
});
