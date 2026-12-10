/**
 * priority-sampling.ts – Priority Sampling (Weighted Subset-Sum Estimation)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Priority sampling summarizes a weighted collection in a single pass. Each
 * item draws a uniform number u in (0, 1] and receives priority w / u. The
 * sampler keeps the k items with the largest priorities and sets a threshold
 * tau equal to the (k + 1)-th largest priority. A kept item is estimated as
 * max(w, tau); a dropped item is estimated as 0. The resulting estimates are
 * unbiased for the total weight and, crucially, for every subset sum, which
 * makes the sketch useful for approximate joins and heavy-hitter queries.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log k) for n items
 *   Space: O(k)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows the item weights, row 1 the priorities, row 2 the estimates.
 *   - The item being sampled is YELLOW (comparing).
 *   - Kept items are GREEN (sorted); the threshold item is PURPLE (pivot).
 *   - The queried subset is CYAN (path) in the estimate row.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Unbiased for the total and for every subset sum.
 *   - Exact when k is at least the number of items.
 *   - Only the k kept items need to be stored.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Entry {
    weight: number;
    priority: number | null;
    estimate: number;
}

/**
 * Hash an item index to a uniform value in (0, 1) using 32-bit FNV-1a.
 *
 * @param seed Salt for reproducible experiments.
 * @param text Item identifier.
 */
function hashUnit(seed: number, text: string): number {
    let h = (2166136261 ^ seed) >>> 0;
    for (let i = 0; i < text.length; i += 1) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
    }
    return (h + 1) / 4294967297;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            weights?: number[];
            k?: number;
            query?: number[];
            seed?: number;
        } | null) ?? {};
    const weights = task.weights ?? [5, 3, 8, 2, 7, 4];
    const k = Math.max(1, task.k ?? 3);
    const query = task.query ?? [0, 2, 4];
    const seed = task.seed ?? 1;

    const entries: Entry[] = weights.map((weight) => ({ weight, priority: null, estimate: 0 }));

    let step = 0;
    let tauEstimate = 0;
    const cell = (
        id: string,
        row: number,
        col: number,
        label: string,
        value: number,
        state: EntityState,
    ): VisualEntity => ({
        id,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    });

    const snap = (
        description: string,
        codeLineNumber: number,
        opts: { current?: number; tauIndex?: number; queryMode?: boolean } = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        entries.forEach((entry, i) => {
            const kept = entry.estimate > 0;
            const base: EntityState =
                opts.current === i
                    ? "comparing"
                    : opts.tauIndex === i
                      ? "pivot"
                      : kept
                        ? "sorted"
                        : "unvisited";
            entities.push(cell(`ps-w-${i}`, 0, i, `w=${entry.weight}`, entry.weight, base));
            entities.push(
                cell(
                    `ps-p-${i}`,
                    1,
                    i,
                    entry.priority === null ? "–" : entry.priority.toFixed(2),
                    entry.priority ?? 0,
                    base,
                ),
            );
            entities.push(
                cell(
                    `ps-e-${i}`,
                    2,
                    i,
                    entry.estimate > 0 ? entry.estimate.toFixed(2) : "0",
                    entry.estimate,
                    opts.queryMode && query.includes(i) ? "path" : kept ? "sorted" : "unvisited",
                ),
            );
        });

        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                rows: 3,
                cols: weights.length,
                k,
                tau: Number(tauEstimate.toFixed(3)),
                totalEstimate: Number(
                    entries.reduce((sum, entry) => sum + entry.estimate, 0).toFixed(3),
                ),
                subsetEstimate: Number(
                    query
                        .reduce((sum, i) => sum + (entries[i]?.estimate ?? 0), 0)
                        .toFixed(3),
                ),
                estimates: entries.map((entry) => Number(entry.estimate.toFixed(3))),
                priorities: entries.map((entry) =>
                    entry.priority === null ? 0 : Number(entry.priority.toFixed(3)),
                ),
            },
        };
        step += 1;
        return frame;
    };

    // Frame for pseudocode line 0: the weighted items.
    yield snap(
        `Priority sampling of ${weights.length} weighted items with sample size k = ${k}.`,
        0,
    );

    // Assign one priority at a time so the draw is visible.
    for (let i = 0; i < entries.length; i += 1) {
        const entry = entries[i];
        if (!entry) continue;
        const u = hashUnit(seed, `item-${i}`);
        entry.priority = entry.weight / u;
        yield snap(
            `Item ${i}: u = ${u.toFixed(3)}, priority = ${entry.weight} / u = ${entry.priority.toFixed(2)}.`,
            1,
            { current: i },
        );
    }

    // Keep the k largest priorities.
    const ranked = entries
        .map((entry, index) => ({ entry, index }))
        .sort((a, b) => (b.entry.priority ?? 0) - (a.entry.priority ?? 0) || a.index - b.index);
    const keptIndexes = new Set(ranked.slice(0, k).map(({ index }) => index));
    const tauIndex = ranked.length > k ? (ranked[k]?.index ?? -1) : -1;
    const tau = tauIndex >= 0 ? (ranked[k]?.entry.priority ?? 0) : 0;
    tauEstimate = tau;

    for (const { index } of ranked) {
        const entry = entries[index];
        if (!entry) continue;
        entry.estimate = keptIndexes.has(index) ? Math.max(entry.weight, tau) : 0;
    }

    yield snap(
        `Sort by priority and keep the ${Math.min(k, entries.length)} largest: items [${[...keptIndexes].sort((a, b) => a - b).join(", ")}].`,
        2,
    );
    yield snap(
        tau > 0
            ? `Threshold tau = ${tau.toFixed(2)} is the (k + 1)-th largest priority.`
            : "Fewer than k + 1 items, so tau = 0 and the estimates are exact.",
        3,
        { tauIndex },
    );
    yield snap(
        `Estimate each kept item as max(w, tau) = max(w, ${tau.toFixed(2)}) and each dropped item as 0.`,
        4,
    );
    yield snap(
        `Subset query [${query.join(", ")}] estimates ${query
            .reduce((sum, i) => sum + (entries[i]?.estimate ?? 0), 0)
            .toFixed(2)} by summing its members.`,
        5,
        { queryMode: true },
    );

    const total = entries.reduce((sum, entry) => sum + entry.estimate, 0);
    const subset = query.reduce((sum, i) => sum + (entries[i]?.estimate ?? 0), 0);
    yield snap(
        `Priority sampling complete: total ≈ ${total.toFixed(2)} (true ${weights.reduce(
            (sum, w) => sum + w,
            0,
        )}), subset ≈ ${subset.toFixed(2)}.`,
        6,
        { queryMode: true },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Give every weighted item a random priority equal to its weight divided by a uniform draw. Large-weight items usually win, but a small item with a lucky draw can still enter the sample. Keeping the k best priorities and treating the next-best priority as a threshold lets a kept item stand in for itself and for the many items below the threshold, which is what makes the estimator unbiased.",
        invariants: [
            "The sample contains the k items with the largest priorities.",
            "Tau is the (k + 1)-th largest priority, or 0 when fewer items exist.",
            "A kept item's estimate is at least its true weight.",
        ],
        correctness:
            "For an item with priority above tau, its estimate max(w, tau) has expectation exactly w: conditioning on the other priorities, the item is kept precisely when its uniform draw beats a fixed cutoff, and tau supplies the compensating term when it is kept. Items below tau contribute zero and have zero expectation. Linearity of expectation then makes every subset sum unbiased, including the total.",
        complexityRationale:
            "Each item needs one hash and an insertion into a bounded heap or sorted list of size k, O(log k), so n items cost O(n log k). Only the k retained entries and the threshold are stored, O(k) space.",
        uses: [
            "Approximate distinct-heavy-hitter and join-size estimation",
            "Subset-sum queries over a data stream",
            "Mergeable summaries in distributed analytics",
        ],
        references: [
            "N. Duffield, C. Lund, and M. Thorup, \"Priority Sampling for Estimation of Subset Sums\", Journal of the ACM, 2007",
            "M. Szegedy, \"The DLT Priority Sampling Is Essentially Optimal\", STOC 2006",
        ],
        workedExample:
            "Items with weights 5, 3, 8 and draws u = 0.5, 0.5, 0.5 give priorities 10, 6, 16. With k = 2 the sample keeps 16 and 10, tau = 6, and estimates are max(8, 6) = 8, 0, and max(5, 6) = 6, for a total of 14 against a true total of 16.",
    },
    id: "priority-sampling",
    name: "Priority Sampling",
    category: "data-structures",
    complexity: { time: "O(n log k)", space: "O(k)" },
    defaultInput: {
        weights: [5, 3, 8, 2, 7, 4],
        k: 3,
        query: [0, 2, 4],
        seed: 1,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize each item with its weight and no priority",
        "draw u uniform in (0, 1] and set priority p ← w / u for every item",
        "keep the k items with the largest priorities",
        "set threshold τ to the (k + 1)-th largest priority, or 0",
        "estimate a kept item as max(w, τ) and a dropped item as 0",
        "for a subset query, sum the estimates of its members",
        "done: report the estimated total and subset sums",
    ],
};

export default module;
