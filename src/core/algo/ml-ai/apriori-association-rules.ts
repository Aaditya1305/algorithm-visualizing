/**
 * apriori-association-rules.ts - Apriori Frequent Itemsets and Association Rules
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Apriori mines frequent itemsets from a transaction database. It first keeps
 * the single items that clear a minimum support, then joins frequent itemsets
 * level by level into larger candidates. A candidate survives only if it is
 * frequent, which relies on the downward-closure property: every subset of a
 * frequent set is frequent, so infrequent sets can never grow into one. From
 * the surviving sets it derives association rules and keeps those whose
 * confidence clears a threshold.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^I * T) worst case for I items and T transactions
 *   Space: O(number of frequent itemsets)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each candidate itemset at the current level is a bar.
 *   - Bar height is the support count; frequent sets turn green.
 *   - meta carries the candidate keys, supports, frequent keys, and rules.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Number of transactions that contain every item in the itemset. */
function supportOf(itemset: number[], transactions: number[][]): number {
    let count = 0;
    for (const row of transactions) {
        if (itemset.every((item) => row.includes(item))) {
            count += 1;
        }
    }
    return count;
}

/** Stable string key for a sorted itemset. */
function keyOf(itemset: number[]): string {
    return itemset.join(",");
}

/** Draw one bar per itemset. */
function makeBars(
    entries: Array<{ key: string; count: number }>,
    highlight: number,
    done: boolean,
): VisualEntity[] {
    return entries.map((entry, index) => {
        let state: EntityState = "idle";
        if (done) {
            state = "sorted";
        } else if (index === highlight) {
            state = "comparing";
        }
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: `${entry.key}:${entry.count}`,
            value: entry.count,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, itemset: entry.key, support: entry.count },
        };
    });
}

/** The Apriori generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { transactions?: number[][]; minSupport?: number; minConfidence?: number } | null) ?? {};
    const rawTx = Array.isArray(task.transactions) && task.transactions.length > 0
        ? task.transactions
        : [
              [0, 1, 2],
              [0, 1],
              [0, 2],
              [1, 2],
              [0, 1, 2],
              [1, 3],
          ];
    const transactions = rawTx.map((row) =>
        Array.from(new Set(row.map((item) => Math.trunc(Number(item))).filter((item) => Number.isFinite(item)))).sort((a, b) => a - b),
    );
    const minSupport = Math.max(1, Math.floor(Number(task.minSupport ?? 2)) || 2);
    const minConfidence = Number.isFinite(Number(task.minConfidence))
        ? Math.min(1, Math.max(0, Number(task.minConfidence)))
        : 0.6;

    const supportByKey = new Map<string, number>();
    const frequentSets: number[][] = [];
    let step = 0;

    const baseMeta = { minSupport, minConfidence, transactionCount: transactions.length };

    yield {
        stepNumber: step,
        entities: makeBars([], -1, false),
        edges: [],
        description: `Read ${transactions.length} transactions with minimum support ${minSupport} and confidence ${minConfidence}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ...baseMeta, level: 0, candidateKeys: [], candidateCounts: [], frequentKeys: [], rules: [] },
    };
    step += 1;

    const itemCounts = new Map<number, number>();
    for (const row of transactions) {
        for (const item of row) {
            itemCounts.set(item, (itemCounts.get(item) ?? 0) + 1);
        }
    }
    const singles = [...itemCounts.keys()].sort((a, b) => a - b);
    const singleEntries = singles.map((item) => ({ key: keyOf([item]), count: itemCounts.get(item) ?? 0 }));
    for (const entry of singleEntries) {
        supportByKey.set(entry.key, entry.count);
    }

    yield {
        stepNumber: step,
        entities: makeBars(singleEntries, -1, false),
        edges: [],
        description: `Counted ${singles.length} distinct items across the transactions.`,
        codeLineNumber: 1,
        layout: "array",
        meta: {
            ...baseMeta,
            level: 1,
            candidateKeys: singleEntries.map((e) => e.key),
            candidateCounts: singleEntries.map((e) => e.count),
            frequentKeys: [],
            rules: [],
        },
    };
    step += 1;

    let frequent: number[][] = singles
        .filter((item) => (itemCounts.get(item) ?? 0) >= minSupport)
        .map((item) => [item]);
    for (const set of frequent) {
        frequentSets.push(set);
    }

    yield {
        stepNumber: step,
        entities: makeBars(frequent.map((set) => ({ key: keyOf(set), count: supportByKey.get(keyOf(set)) ?? 0 })), -1, true),
        edges: [],
        description: `Kept ${frequent.length} frequent single items at support ${minSupport} or more.`,
        codeLineNumber: 2,
        layout: "array",
        meta: {
            ...baseMeta,
            level: 1,
            candidateKeys: singles.map((item) => keyOf([item])),
            candidateCounts: singles.map((item) => itemCounts.get(item) ?? 0),
            frequentKeys: frequent.map(keyOf),
            rules: [],
        },
    };
    step += 1;

    let level = 1;
    while (frequent.length > 0) {
        const candidateMap = new Map<string, number[]>();
        for (let i = 0; i < frequent.length; i += 1) {
            for (let j = i + 1; j < frequent.length; j += 1) {
                const left = frequent[i] as number[];
                const right = frequent[j] as number[];
                let sharePrefix = true;
                for (let p = 0; p < level - 1; p += 1) {
                    if ((left[p] ?? -1) !== (right[p] ?? -2)) {
                        sharePrefix = false;
                        break;
                    }
                }
                if (!sharePrefix) {
                    continue;
                }
                const union = Array.from(new Set([...left, ...right])).sort((a, b) => a - b);
                candidateMap.set(keyOf(union), union);
            }
        }
        const candidates = [...candidateMap.values()].sort((a, b) => keyOf(a).localeCompare(keyOf(b)));
        if (candidates.length === 0) {
            break;
        }

        yield {
            stepNumber: step,
            entities: makeBars(candidates.map((set) => ({ key: keyOf(set), count: 0 })), -1, false),
            edges: [],
            description: `Joined frequent ${level}-itemsets into ${candidates.length} candidates of size ${level + 1}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: {
                ...baseMeta,
                level: level + 1,
                candidateKeys: candidates.map(keyOf),
                candidateCounts: candidates.map(() => 0),
                frequentKeys: frequentSets.map(keyOf),
                rules: [],
            },
        };
        step += 1;

        const counts = candidates.map((set) => supportOf(set, transactions));
        candidates.forEach((set, index) => supportByKey.set(keyOf(set), counts[index] ?? 0));

        yield {
            stepNumber: step,
            entities: makeBars(candidates.map((set, index) => ({ key: keyOf(set), count: counts[index] ?? 0 })), -1, false),
            edges: [],
            description: `Counted support for each size-${level + 1} candidate in one pass over the transactions.`,
            codeLineNumber: 4,
            layout: "array",
            meta: {
                ...baseMeta,
                level: level + 1,
                candidateKeys: candidates.map(keyOf),
                candidateCounts: counts,
                frequentKeys: frequentSets.map(keyOf),
                rules: [],
            },
        };
        step += 1;

        frequent = candidates.filter((_set, index) => (counts[index] ?? 0) >= minSupport);
        for (const set of frequent) {
            frequentSets.push(set);
        }

        yield {
            stepNumber: step,
            entities: makeBars(frequent.map((set) => ({ key: keyOf(set), count: supportByKey.get(keyOf(set)) ?? 0 })), -1, true),
            edges: [],
            description: `Kept ${frequent.length} of ${candidates.length} candidates as frequent size-${level + 1} itemsets.`,
            codeLineNumber: 5,
            layout: "array",
            meta: {
                ...baseMeta,
                level: level + 1,
                candidateKeys: candidates.map(keyOf),
                candidateCounts: counts,
                frequentKeys: frequentSets.map(keyOf),
                rules: [],
            },
        };
        step += 1;
        level += 1;
    }

    const rules: string[] = [];
    for (const set of frequentSets) {
        if (set.length < 2) {
            continue;
        }
        const setSupport = supportOf(set, transactions);
        for (const item of set) {
            const antecedent = set.filter((value) => value !== item);
            const antecedentSupport = supportOf(antecedent, transactions);
            const confidence = antecedentSupport > 0 ? setSupport / antecedentSupport : 0;
            if (confidence >= minConfidence) {
                rules.push(`${keyOf(antecedent)} => ${item} (${confidence.toFixed(2)})`);
            }
        }
    }

    yield {
        stepNumber: step,
        entities: makeBars(
            frequentSets.map((set) => ({ key: keyOf(set), count: supportByKey.get(keyOf(set)) ?? 0 })),
            -1,
            true,
        ),
        edges: [],
        description: `Derived ${rules.length} rules with confidence at least ${minConfidence} from the frequent itemsets.`,
        codeLineNumber: 6,
        layout: "array",
        meta: {
            ...baseMeta,
            level,
            candidateKeys: [],
            candidateCounts: [],
            frequentKeys: frequentSets.map(keyOf),
            rules,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(
            frequentSets.map((set) => ({ key: keyOf(set), count: supportByKey.get(keyOf(set)) ?? 0 })),
            -1,
            true,
        ),
        edges: [],
        description: `Finished with ${frequentSets.length} frequent itemsets and ${rules.length} strong rules.`,
        codeLineNumber: 7,
        layout: "array",
        meta: {
            ...baseMeta,
            level,
            candidateKeys: [],
            candidateCounts: [],
            frequentKeys: frequentSets.map(keyOf),
            rules,
            done: true,
        },
    };
}

/** The Apriori association-rules module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Items that appear together often are worth noticing. Apriori builds those groups from the bottom up: if a group of items is common, then every smaller group inside it must be common too. That lets it throw away rare combinations early instead of counting every possible basket.",
        invariants: [
            "Every retained itemset has support at least the minimum.",
            "Every subset of a retained itemset was retained at an earlier level.",
            "A rule's confidence equals the support of the full set divided by the support of its antecedent.",
        ],
        correctness:
            "Downward closure says an itemset containing an infrequent subset cannot itself be frequent. Apriori only generates candidates by joining frequent sets, so it never misses a frequent set while discarding provably infrequent ones. Counting each candidate exactly over the database gives the true support, so the final collection of frequent itemsets is complete, and each rule's confidence is exact by construction.",
        complexityRationale:
            "In the worst case every subset of the item universe can be frequent, giving 2^I itemsets, and each count scans T transactions, hence O(2^I T). The space is proportional to the number of frequent itemsets that are kept.",
        uses: [
            "Market basket analysis and product recommendations",
            "Mining co-occurring symptoms or diagnoses",
            "Finding dependent events in logs and clickstreams",
        ],
        references: [
            "Agrawal and Srikant, Fast Algorithms for Mining Association Rules, 1994",
            "Han, Kamber, and Pei, Data Mining: Concepts and Techniques, Chapter 6",
        ],
        workedExample:
            "With baskets {a,b,c}, {a,b}, {a,c}, {b,c}, {a,b,c}, and {b,d} and minimum support two, the frequent singles are a, b, c. The pairs a-b, a-c, b-c each occur three times and the triple a-b-c occurs twice, so it survives as well. The rule a-b to c has confidence two thirds because a-b occurs three times.",
    },
    id: "apriori-association-rules",
    name: "Apriori Association Rules",
    category: "ml-ai",
    complexity: { time: "O(2^I * T)", space: "O(frequent itemsets)" },
    defaultInput: {
        transactions: [
            [0, 1, 2],
            [0, 1],
            [0, 2],
            [1, 2],
            [0, 1, 2],
            [1, 3],
        ],
        minSupport: 2,
        minConfidence: 0.6,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the transactions and the minimum support threshold",
        "count how often each single item appears",
        "keep the items whose count reaches minimum support",
        "repeat: join frequent itemsets into larger candidates",
        "count the support of each candidate in one pass over the transactions",
        "discard candidates below minimum support to form the next level",
        "for each frequent itemset, split it into rules and keep confident ones",
        "done: report all frequent itemsets and strong rules",
    ],
};

export default module;
