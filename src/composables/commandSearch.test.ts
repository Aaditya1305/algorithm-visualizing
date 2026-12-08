import { describe, expect, it } from "vitest";
import { filterAlgorithms, moveActiveResult } from "./commandSearch";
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

describe("moveActiveResult", () => {
    it.each([
        [3, 24, "Home", 0],
        [3, 24, "End", 23],
        [3, 24, "PageDown", 13],
        [19, 24, "PageDown", 23],
        [15, 24, "PageUp", 5],
        [4, 24, "PageUp", 0],
        [3, 24, "ArrowUp", 2],
        [3, 24, "ArrowDown", 4],
        [0, 0, "ArrowDown", 0],
        [0, 0, "End", 0],
        [3, 24, "a", undefined],
    ])("from %i of %i results, %s selects %s", (index, count, key, expected) => {
        expect(moveActiveResult(index, count, key)).toBe(expected);
    });
});
