import { describe, expect, it } from "vitest";
import type { AlgorithmMeta } from "@/core/manifest";
import type { AlgorithmCategory } from "@/types";
import {
    computeStreak,
    pickAlgorithmOfTheDay,
    pickRandomAlgorithm,
    toDateKey,
} from "./useDiscovery";

const meta = (id: string, category: AlgorithmCategory = "sorting"): AlgorithmMeta => ({
    id,
    name: id,
    category,
    complexity: { time: "O(n)", space: "O(1)" },
    visualType: "array",
});

describe("pickRandomAlgorithm", () => {
    const pool = [meta("a"), meta("b"), meta("c", "graph"), meta("d", "graph")];

    it("excludes recent ids when possible", () => {
        expect(pickRandomAlgorithm(pool, { exclude: ["a", "b"], random: () => 0 })?.id).toBe("c");
    });

    it("falls back to the full pool when everything is excluded", () => {
        expect(
            pickRandomAlgorithm(pool, { exclude: ["a", "b", "c", "d"], random: () => 0 })?.id,
        ).toBe("a");
    });

    it("scopes the pick to a category", () => {
        expect(pickRandomAlgorithm(pool, { category: "graph", random: () => 0 })?.id).toBe("c");
        expect(pickRandomAlgorithm(pool, { category: "graph", random: () => 0.99 })?.id).toBe("d");
    });

    it("returns null for an empty pool", () => {
        expect(pickRandomAlgorithm([], { random: () => 0 })).toBeNull();
        expect(pickRandomAlgorithm(pool, { category: "quantum" })).toBeNull();
    });
});

describe("pickAlgorithmOfTheDay", () => {
    const pool = [meta("a"), meta("b"), meta("c")];

    it("is deterministic for the same local date", () => {
        const date = new Date(2026, 0, 5);
        expect(pickAlgorithmOfTheDay(pool, date)).toBe(pickAlgorithmOfTheDay(pool, date));
    });

    it("always returns an algorithm from the pool", () => {
        const picked = pickAlgorithmOfTheDay(pool, new Date(2026, 0, 5));
        expect(pool).toContain(picked);
    });

    it("returns null for an empty pool", () => {
        expect(pickAlgorithmOfTheDay([], new Date(2026, 0, 5))).toBeNull();
    });
});

describe("computeStreak", () => {
    it("counts consecutive days ending today", () => {
        expect(
            computeStreak(["2026-01-01", "2026-01-02", "2026-01-03"], "2026-01-03"),
        ).toBe(3);
    });

    it("keeps the streak alive until today is missed entirely", () => {
        expect(
            computeStreak(["2026-01-01", "2026-01-02", "2026-01-03"], "2026-01-04"),
        ).toBe(3);
        expect(
            computeStreak(["2026-01-01", "2026-01-02", "2026-01-03"], "2026-01-05"),
        ).toBe(0);
    });

    it("stops at a gap and ignores duplicates and unsorted input", () => {
        expect(computeStreak(["2026-01-03", "2026-01-01", "2026-01-03"], "2026-01-03")).toBe(1);
    });

    it("is zero with no visits", () => {
        expect(computeStreak([], "2026-01-03")).toBe(0);
    });

    it("spans month boundaries", () => {
        expect(
            computeStreak(["2026-01-31", "2026-02-01", "2026-02-02"], "2026-02-02"),
        ).toBe(3);
    });
});

describe("toDateKey", () => {
    it("formats the local calendar date, zero-padded", () => {
        expect(toDateKey(new Date(2026, 0, 5))).toBe("2026-01-05");
        expect(toDateKey(new Date(2026, 11, 31))).toBe("2026-12-31");
    });
});
