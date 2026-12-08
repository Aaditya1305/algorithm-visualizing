import { describe, expect, it } from "vitest";
import { filterAlgorithms } from "./commandSearch";
import type { AlgorithmMeta } from "@/core/manifest";

const meta = (id: string, name: string, category: string): AlgorithmMeta =>
    ({ id, name, category, complexity: { time: "O(n)", space: "O(1)" }, visualType: "array" }) as AlgorithmMeta;

const all = [
    meta("bubble-sort", "Bubble Sort", "sorting"),
    meta("merge-sort-top-down", "Merge Sort (Top-Down)", "sorting"),
    meta("dijkstra-heap", "Dijkstra (Heap)", "shortest-path"),
    meta("lcs", "Longest Common Subsequence", "dynamic-programming"),
];

describe("filterAlgorithms", () => {
    it("returns the list unchanged for an empty query", () => {
        expect(filterAlgorithms(all, "")).toEqual(all);
    });

    it("matches by name, id, and category label", () => {
        expect(filterAlgorithms(all, "merge").map((m) => m.id)).toEqual(["merge-sort-top-down"]);
        expect(filterAlgorithms(all, "dijkstra").map((m) => m.id)).toEqual(["dijkstra-heap"]);
        expect(
            filterAlgorithms(all, "shortest path", 50, (c) => c.replace("-", " ")).map((m) => m.id),
        ).toEqual(["dijkstra-heap"]);
    });

    it("is case-insensitive and respects the limit", () => {
        expect(filterAlgorithms(all, "SORT")).toHaveLength(2);
        expect(filterAlgorithms(all, "", 1)).toHaveLength(1);
    });

    it("returns nothing when there is no match", () => {
        expect(filterAlgorithms(all, "quantum")).toEqual([]);
    });
});
