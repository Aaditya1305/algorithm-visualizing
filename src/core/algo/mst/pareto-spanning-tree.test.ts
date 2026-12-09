/**
 * pareto-spanning-tree.test.ts – Brute-force Pareto frontier, frame shape,
 * pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./pareto-spanning-tree";

type Edge = [string, string, number, number];

/** Independent frontier: enumerate spanning-tree edge subsets, then filter. */
function bruteFrontier(vertices: string[], edges: Edge[]): string[] {
  const index = new Map(vertices.map((v, i) => [v, i]));
  const pairs: Array<[number, number]> = [];
  const n = vertices.length;
  for (let mask = 0; mask < 1 << edges.length; mask += 1) {
    let bits = 0;
    for (let i = 0; i < edges.length; i += 1) if (mask & (1 << i)) bits += 1;
    if (bits !== n - 1) continue;
    const parent = Array.from({ length: n }, (_, i) => i);
    const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x]!)));
    let w1 = 0;
    let w2 = 0;
    let ok = true;
    edges.forEach(([u, v, a, b], i) => {
      if (!(mask & (1 << i))) return;
      const ru = find(index.get(u)!);
      const rv = find(index.get(v)!);
      if (ru === rv) ok = false;
      parent[ru] = rv;
      w1 += a;
      w2 += b;
    });
    if (ok) pairs.push([w1, w2]);
  }
  const frontier = pairs.filter(
    ([a, b]) => !pairs.some(([c, d]) => c <= a && d <= b && (c < a || d < b)),
  );
  const unique = new Map(frontier.map(([a, b]) => [`${a}:${b}`, [a, b] as [number, number]]));
  return [...unique.keys()].sort();
}

describe("ParetoSpanningTree", () => {
  it("matches brute force on the default graph", () => {
    const input = mod.defaultInput as { vertices: string[]; edges: Edge[] };
    const last = [...mod.run(mod.defaultInput)].at(-1)!;
    const frontier = String(last.meta.points)
      .split(";")
      .filter(Boolean)
      .sort();
    expect(frontier).toEqual(bruteFrontier(input.vertices, input.edges));
  });

  it("keeps a mutually nondominated frontier", () => {
    const last = [...mod.run(mod.defaultInput)].at(-1)!;
    const points = String(last.meta.points)
      .split(";")
      .filter(Boolean)
      .map((p) => p.split(":").map(Number) as [number, number]);
    expect(points.length).toBeGreaterThan(0);
    for (const [a, b] of points) {
      for (const [c, d] of points) {
        if (a === c && b === d) continue;
        expect(c <= a && d <= b).toBe(false);
      }
    }
  });

  it("emits well-shaped frames and references every pseudocode line", () => {
    const frames = [...mod.run(mod.defaultInput)];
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
    const first = [...mod.run(mod.defaultInput)];
    const second = [...mod.run(mod.defaultInput)];
    expect(first.length).toBeLessThan(3000);
    expect(first.map((f) => f.description)).toEqual(second.map((f) => f.description));
    expect(JSON.stringify(first.at(-1)!.meta)).toBe(JSON.stringify(second.at(-1)!.meta));
  });
});
