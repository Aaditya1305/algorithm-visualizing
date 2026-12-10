/**
 * theta-sketch.ts – Theta Sketch (Cardinality Estimation with Set Operations)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Theta sketch summarizes the distinct elements of a stream in a small,
 * mergeable form. Every item is hashed to a uniform value in (0, 1). The
 * sketch keeps the k smallest distinct hash values and remembers the k-th
 * smallest as the threshold theta. If fewer than k values were seen, theta
 * stays 1 and the count is exact. Otherwise the number of distinct items is
 * estimated as (k - 1) / theta.
 *
 * Because two sketches share the same hash function, their sets can be
 * merged: the union keeps the k smallest of both, and an intersection is
 * estimated from the union by inclusion-exclusion.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log k) for a stream of n items
 *   Space: O(k) per sketch
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Retained hash values are drawn as bars on a 0-100 scale.
 *   - The current threshold is PURPLE (pivot).
 *   - The freshly retained value is YELLOW (comparing).
 *   - Values below the threshold are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Mergeable: union and intersection need no re-reading of the stream.
 *   - Exact while the stream fits under the threshold.
 *   - The estimate has one-sided variance controlled by k.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeArrayBars } from "./ds-util";

interface Sketch {
    hashes: number[];
    seen: Set<number>;
    k: number;
}

/**
 * Hash text to a uniform value in (0, 1) using 32-bit FNV-1a.
 *
 * @param seed Salt so different sketches in a demo differ.
 * @param text The item to hash.
 */
function hashUnit(seed: number, text: string): number {
    let h = (2166136261 ^ seed) >>> 0;
    for (let i = 0; i < text.length; i += 1) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
    }
    // (h + 1) / (2^32 + 1) lands strictly inside (0, 1).
    return (h + 1) / 4294967297;
}

/** Keep the k smallest values, sorted ascending. */
function normalize(hashes: number[], k: number): number[] {
    return [...hashes].sort((a, b) => a - b).slice(0, k);
}

/** The k-th smallest retained hash, or 1 when the sketch is not yet full. */
function thetaOf(hashes: number[], k: number): number {
    return hashes.length < k ? 1 : (hashes[hashes.length - 1] ?? 1);
}

/** The theta cardinality estimate. */
function estimateOf(hashes: number[], k: number): number {
    if (hashes.length < k) {
        return hashes.length;
    }
    const theta = thetaOf(hashes, k);
    return theta > 0 ? (k - 1) / theta : hashes.length;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            stream?: string[];
            otherStream?: string[];
            k?: number;
            seed?: number;
        } | null) ?? {};
    const stream = task.stream ?? ["a", "b", "c", "a", "d", "e", "f", "b", "g", "h"];
    const otherStream = task.otherStream ?? ["c", "d", "i", "j", "k"];
    const k = Math.max(2, task.k ?? 6);
    const seed = task.seed ?? 7;

    const sketchA: Sketch = { hashes: [], seen: new Set(), k };
    const sketchB: Sketch = { hashes: [], seen: new Set(), k };

    let step = 0;
    const snap = (
        hashes: number[],
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => {
        // Always draw k slots so empty sketches still have something on screen.
        const slots = Array.from({ length: k }, (_, i) => hashes[i] ?? 0);
        const bars = makeArrayBars(
            slots.map((h) => Math.round(h * 100)),
            states,
            "theta",
        );
        for (let i = hashes.length; i < k; i += 1) {
            const bar = bars[i];
            if (bar) {
                bar.label = "empty";
                bar.state = "unvisited";
            }
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: bars,
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta,
        };
        step += 1;
        return frame;
    };

    const summary = (sketch: Sketch): Record<string, number> => ({
        kept: sketch.hashes.length,
        theta: Number(thetaOf(sketch.hashes, sketch.k).toFixed(4)),
        estimate: Number(estimateOf(sketch.hashes, sketch.k).toFixed(3)),
    });

    // Frame for pseudocode line 0: the empty sketch.
    yield snap(
        [],
        new Map(),
        `Empty theta sketch with k = ${k}; threshold theta starts at 1.`,
        0,
        { ...summary(sketchA), distinct: 0 },
    );

    for (const item of stream) {
        const hash = hashUnit(seed, item);
        yield snap(
            sketchA.hashes,
            new Map(),
            `Hash "${item}" to ${hash.toFixed(3)} in (0, 1).`,
            1,
            { ...summary(sketchA), item },
        );

        let line = 2;
        let note = `Retain ${hash.toFixed(3)}.`;
        if (sketchA.seen.has(hash)) {
            note = `${hash.toFixed(3)} was already retained – duplicates do not change the sketch.`;
        } else {
            sketchA.seen.add(hash);
            sketchA.hashes = normalize([...sketchA.hashes, hash], k);
            if (sketchA.hashes.length === k && sketchA.hashes[k - 1] !== hash) {
                line = 3;
                note = `The sketch is full – ${hash.toFixed(3)} exceeds the threshold and is discarded.`;
            } else if (sketchA.hashes.length === k) {
                line = 3;
                note = `The sketch is full – ${hash.toFixed(3)} becomes the new threshold.`;
            }
        }

        const states = new Map<number, EntityState>();
        if (sketchA.hashes.length === k) {
            states.set(k - 1, "pivot");
        }
        yield snap(
            sketchA.hashes,
            states,
            note,
            line,
            { ...summary(sketchA), item },
        );
    }

    // Frame for pseudocode line 4: the final cardinality estimate.
    yield snap(
        sketchA.hashes,
        new Map(sketchA.hashes.map((_, i) => [i, "sorted" as EntityState])),
        `Stream exhausted: theta estimate is ${estimateOf(sketchA.hashes, k).toFixed(2)} for ${new Set(stream).size} distinct items.`,
        4,
        { ...summary(sketchA), distinct: new Set(stream).size },
    );

    // Build the second sketch without narrating every update.
    for (const item of otherStream) {
        const hash = hashUnit(seed, item);
        if (!sketchB.seen.has(hash)) {
            sketchB.seen.add(hash);
            sketchB.hashes = normalize([...sketchB.hashes, hash], k);
        }
    }

    const unionHashes = normalize([...sketchA.hashes, ...sketchB.hashes], k);
    const unionEstimate = estimateOf(unionHashes, k);
    const estimateA = estimateOf(sketchA.hashes, k);
    const estimateB = estimateOf(sketchB.hashes, k);
    const intersectionEstimate = Math.max(0, estimateA + estimateB - unionEstimate);

    // Frame for pseudocode line 5: union by merging retained hashes.
    yield snap(
        unionHashes,
        new Map(unionHashes.map((_, i) => [i, "sorted" as EntityState])),
        `Union: merge both sketches and keep the k smallest – estimate ${unionEstimate.toFixed(2)}.`,
        5,
        { ...summary(sketchA), unionEstimate: Number(unionEstimate.toFixed(3)) },
    );

    // Frame for pseudocode line 6: intersection by inclusion-exclusion.
    yield snap(
        unionHashes,
        new Map(unionHashes.map((_, i) => [i, "highlight" as EntityState])),
        `Intersection: |A| + |B| - |A ∪ B| = ${intersectionEstimate.toFixed(2)}.`,
        6,
        {
            ...summary(sketchA),
            unionEstimate: Number(unionEstimate.toFixed(3)),
            intersectionEstimate: Number(intersectionEstimate.toFixed(3)),
        },
    );

    // Frame for pseudocode line 7: the final report.
    yield snap(
        sketchA.hashes,
        new Map(),
        `Theta sketch complete: |A| ≈ ${estimateA.toFixed(2)}, |B| ≈ ${estimateB.toFixed(2)}, |A ∪ B| ≈ ${unionEstimate.toFixed(2)}, |A ∩ B| ≈ ${intersectionEstimate.toFixed(2)}.`,
        7,
        {
            ...summary(sketchA),
            estimateA: Number(estimateA.toFixed(3)),
            estimateB: Number(estimateB.toFixed(3)),
            unionEstimate: Number(unionEstimate.toFixed(3)),
            intersectionEstimate: Number(intersectionEstimate.toFixed(3)),
            distinctA: new Set(stream).size,
            distinctB: new Set(otherStream).size,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Hash every item into the unit interval and keep only the k smallest distinct hashes. The k-th smallest hash theta marks the boundary: roughly a theta fraction of all distinct items fell below it, and exactly k of them did, so the total is about k / theta. Sharing one hash function lets sketches merge by keeping the smallest values, and intersections follow from inclusion-exclusion.",
        invariants: [
            "The retained hashes are always the k smallest distinct hashes seen so far.",
            "Theta equals the largest retained hash once the sketch is full, and 1 otherwise.",
            "Merging two sketches with the same hash function yields the sketch of the union.",
        ],
        correctness:
            "Hash values are uniform, so the number of distinct items below any threshold is binomial with success probability theta. When the sketch is full, exactly k - 1 values lie strictly below the k-th, making (k - 1) / theta an unbiased estimator of the distinct count. Set operations are exact on the retained sets: the union sketch is the sketch of the merged stream, and inclusion-exclusion turns union and single-set estimates into an intersection estimate.",
        complexityRationale:
            "Each stream item costs one hash and an insertion into an ordered set of at most k values, O(log k). Only k hashes are stored, so space is O(k) per sketch regardless of stream length.",
        uses: [
            "Distinct-count dashboards over massive event streams",
            "Estimating overlap between user sets without shipping raw ids",
            "Mergeable summaries in distributed query engines",
        ],
        references: [
            "P. B. Gibbons, \"Distinct Sampling for Highly-Accurate Answers to Distinct Values Queries and Event Reports\", VLDB 2001",
            "C. Aggarwal and S. Tirthapura, \"Theta Sketches for Estimating Set Cardinality\", in Data Streams: Algorithms and Applications",
        ],
        workedExample:
            "With k = 4 and retained hashes 0.10, 0.20, 0.30, 0.40, theta is 0.40 and the estimate is (4 - 1) / 0.40 = 7.5. If a merge brings the smallest values to 0.05, 0.10, 0.20, 0.30, theta drops to 0.30 and the union estimate rises to 10.",
    },
    id: "theta-sketch",
    name: "Theta Sketch",
    category: "data-structures",
    complexity: { time: "O(n log k)", space: "O(k)" },
    defaultInput: {
        stream: ["a", "b", "c", "a", "d", "e", "f", "b", "g", "h"],
        otherStream: ["c", "d", "i", "j", "k"],
        k: 6,
        seed: 7,
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize an empty retained set and threshold θ ← 1",
        "hash each incoming item to a uniform value in (0, 1)",
        "retain the hash if it is new and below the current threshold",
        "when more than k hashes are retained, drop the largest and update θ",
        "after the stream, estimate distinct count as (k − 1) / θ",
        "union two sketches by merging retained sets and keeping θ minimal",
        "intersect by inclusion–exclusion from the two counts and their union",
        "done: report the cardinality estimates from the final sketch",
    ],
};

export default module;
