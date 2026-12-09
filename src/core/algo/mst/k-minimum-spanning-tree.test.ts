/**
 * k-minimum-spanning-tree.test.ts – Brute-force k-MST, frame shape, pseudocode
 * coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./k-minimum-spanning-tree";

type Edge = [string, string, number];

/** Independent MST weight of an induced subset (Prim). */
function inducedMst(vertices: string[], edges: Edge[], chosen: Set<string>): number {
  const inside = vertices.filter((v) => chosen.has(v));
  if (inside.length === 0) return Infinity;
  const best = new Map<string, number>(inside.map((v) => [v, Infinity]));
  const used = new Set<string>();
  best.set(inside[0]!, 0);
  let total = 0;
  for (let iter = 0; iter < inside.length; iter += 1) {
    let pick = "";
    let pickDist = Infinity;
    for (const v of inside) {
      if (!used.has(v) && (best.get(v) ?? Infinity) < pickDist) {
        pick = v;
        pickDist = best.get(v) ?? Infinity;
      }
    }
    if (pick === "") return Infinity;
    used.add(pick);
    total += pickDist;
    for (const [a, b, w] of edges) {
      const other = a === pick ? b : b === pick ? a : null;
      if (other && chosen.has(other) && !used.has(other) && w < (best.get(other) ?? Infinity)) {
        best.set(other, w);
      }
    }
  }
  return total;
}

function bruteBest(vertices: string[], edges: Edge[], k: number): number {
  let best = Infinity;
  const n = vertices.length;
  for (let mask = 0; mask < 1 << n; mask += 1) {
    const chosen = new Set<string>();
    vertices.forEach((v, i) => {
      if (mask & (1 << i)) chosen.add(v);
    });
    if (chosen.size !== k) continue;
    best = Math.min(best, inducedMst(vertices, edges, chosen));
  }
  return best;
}

function runFrames(input: unknown) {
  return [...mod.run(input)];
}

describe("KMinimumSpanningTree", () => {
  it("matches brute force on the default graph", () => {
    const input = mod.defaultInput as { vertices: string[]; edges: Edge[]; k: number };
    const last = runFrames(mod.defaultInput).at(-1)!;
    expect(last.meta.bestWeight).toBe(bruteBest(input.vertices, input.edges, input.k));
  });

  it("matches brute force on a second instance", () => {
    const input = {
      vertices: ["A", "B", "C", "D", "E"],
      edges: [
        ["A", "B", 2],
        ["B", "C", 2],
        ["C", "D", 2],
        ["D", "E", 2],
        ["A", "E", 9],
      ] as Edge[],
      k: 3,
    };
    const last = runFrames(input).at(-1)!;
    expect(last.meta.bestWeight).toBe(bruteBest(input.vertices, input.edges, input.k));
  });

  it("reports a best subset of exactly k vertices", () => {
    const last = runFrames(mod.defaultInput).at(-1)!;
    const subset = String(last.meta.bestSubset).split(",").filter(Boolean);
    expect(subset.length).toBe((mod.defaultInput as { k: number }).k);
  });

  it("emits well-shaped frames and references every pseudocode line", () => {
    const frames = runFrames(mod.defaultInput);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
      expect(frame.stepNumber).toBe(index);
      expect(frame.layout).toBe("graph");
      expect(frame.entities.length).toBeGreaterThan(0);
      expect(frame.description.length).toBeGreaterThanOrEqual(10);
      expect(frame.codeLineNumber!).toBeGreaterThanOrEqual(0);
      expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
      lines.add(frame.codeLineNumber!);
      const ids = new Set(frame.entities.map((e) => e.id));
      for (const edge of frame.edges) {
        expect(ids.has(edge.sourceId)).toBe(true);
        expect(ids.has(edge.targetId)).toBe(true);
      }
    });
    expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
  });

  it("terminates and is deterministic", () => {
    const first = runFrames(mod.defaultInput);
    const second = runFrames(mod.defaultInput);
    expect(first.length).toBeLessThan(2000);
    expect(first.map((f) => f.description)).toEqual(second.map((f) => f.description));
    expect(JSON.stringify(first.at(-1)!.meta)).toBe(JSON.stringify(second.at(-1)!.meta));
  });
});
