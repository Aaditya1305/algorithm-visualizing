/**
 * amicable-numbers.ts - Find amicable pairs with a divisor-sum sieve.
 *
 * Two distinct numbers form an amicable pair when the sum of the proper
 * divisors of each equals the other: s(a) = b and s(b) = a. The classic pair
 * is 220 and 284. A divisor sieve fills s(n) for every n up to a limit in
 * O(N log N): each d is added to all of its multiples above d. A single scan
 * then follows the chain a -> s(a) -> s(s(a)) and records it when it closes.
 *
 *   Time:  O(N log N)
 *   Space: O(N)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build three bars for the current chain: the candidate, its divisor sum, and
 * the divisor sum of that sum.
 *
 * @param a The candidate.
 * @param b The proper divisor sum of a.
 * @param c The proper divisor sum of b, or 0 when b is out of range.
 * @param states Optional index to state overrides.
 * @returns Bar entities.
 */
function makeBars(
    a: number,
    b: number,
    c: number,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const items = [
        { label: `a = ${a}`, value: a },
        { label: `s(a) = ${b}`, value: b },
        { label: `s(s(a)) = ${c}`, value: c },
    ];
    return items.map((item, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: item.label,
        value: item.value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The amicable numbers generator.
 *
 * @param input `{ limit }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { limit?: number } | null) ?? {};
    const limit = Math.max(1, Math.floor(typeof task.limit === "number" ? task.limit : 300));

    const sigma = new Array<number>(limit + 1).fill(0);
    for (let d = 1; d <= limit; d += 1) {
        for (let multiple = 2 * d; multiple <= limit; multiple += d) {
            sigma[multiple] = (sigma[multiple] ?? 0) + d;
        }
    }

    const pairs: Array<[number, number]> = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: [],
        edges: [],
        description: `Sieving the proper divisor sums up to ${limit}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { limit },
    };
    step += 1;

    for (let a = 2; a <= limit; a += 1) {
        const b = sigma[a] ?? 0;

        if (a === 2) {
            yield {
                stepNumber: step,
                entities: makeBars(a, b, b <= limit ? (sigma[b] ?? 0) : 0),
                edges: [],
                description: `Scanning candidates from 2 to ${limit}.`,
                codeLineNumber: 1,
                layout: "array",
                meta: { candidate: a, divisorSum: b, pairs: pairs.map((pair) => [...pair]) },
            };
            step += 1;
        }

        yield {
            stepNumber: step,
            entities: makeBars(
                a,
                b,
                b <= limit ? (sigma[b] ?? 0) : 0,
                new Map<number, EntityState>([
                    [0, "comparing"],
                    [1, "active"],
                ]),
            ),
            edges: [],
            description: `a = ${a} has proper divisor sum ${b}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { candidate: a, divisorSum: b, pairs: pairs.map((pair) => [...pair]) },
        };
        step += 1;

        if (b > a && b <= limit) {
            yield {
                stepNumber: step,
                entities: makeBars(
                    a,
                    b,
                    sigma[b] ?? 0,
                    new Map<number, EntityState>([[1, "comparing"]]),
                ),
                edges: [],
                description: `${b} is in range and larger than ${a}: checking the return chain.`,
                codeLineNumber: 3,
                layout: "array",
                meta: { candidate: a, divisorSum: b, pairs: pairs.map((pair) => [...pair]) },
            };
            step += 1;

            if (sigma[b] === a) {
                pairs.push([a, b]);
                yield {
                    stepNumber: step,
                    entities: makeBars(
                        a,
                        b,
                        sigma[b] ?? 0,
                        new Map<number, EntityState>([
                            [0, "sorted"],
                            [1, "sorted"],
                            [2, "sorted"],
                        ]),
                    ),
                    edges: [],
                    description: `Amicable pair found: ${a} and ${b}.`,
                    codeLineNumber: 4,
                    layout: "array",
                    meta: { candidate: a, divisorSum: b, pairs: pairs.map((pair) => [...pair]) },
                };
                step += 1;
            }
        }
    }

    const finalEntities: VisualEntity[] = pairs.flatMap((pair, index) =>
        pair.map((value, offset) => ({
            id: `bar-${index}-${offset}`,
            type: "bar" as const,
            label: String(value),
            value,
            state: "sorted" as const,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { pair: index, offset },
        })),
    );
    yield {
        stepNumber: step,
        entities: finalEntities,
        edges: [],
        description:
            pairs.length === 0
                ? `No amicable pairs up to ${limit}.`
                : `Amicable pairs up to ${limit}: ${pairs.map((pair) => `(${pair[0]}, ${pair[1]})`).join(", ")}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { limit, count: pairs.length, pairs: pairs.map((pair) => [...pair]) },
    };
}

/** The amicable numbers module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "The proper divisors of a number form a fingerprint. Follow the fingerprint from a to s(a) and then to s(s(a)): if the chain returns to a with a different number in between, the two numbers describe each other. Sieving all divisor sums first turns each query into a lookup, so the scan is cheap.",
        invariants: [
            "sigma[n] equals the sum of the divisors of n that are smaller than n.",
            "Each divisor d contributes to every multiple of d above d exactly once.",
            "A pair is recorded only when b > a and sigma[b] = a, so it is recorded once.",
            "Every recorded pair satisfies sigma[a] = b and sigma[b] = a with a != b.",
        ],
        correctness:
            "The sieve enumerates each pair (d, multiple) with d < multiple exactly once, so every proper divisor is added to its number and the table is exact. The scan tests the defining conditions directly for every a, and the b > a guard picks one orientation per pair. Therefore the reported list is exactly the set of amicable pairs within the limit.",
        complexityRationale:
            "The sieve performs sum over d of N/d = O(N log N) additions. The scan is O(N) lookups. The table of N + 1 divisor sums dominates the O(N) space.",
        uses: [
            "Recreational number theory and OEIS sequence exploration",
            "Demonstrating divisor-sieve preprocessing",
            "Teaching chain-following on the sum-of-proper-divisors map",
        ],
        references: [
            "Euler, De numeris amicabilibus, 1750",
            "Weisstein, Amicable Pair, MathWorld",
            "OEIS A063990, Amicable numbers",
        ],
        workedExample:
            "The proper divisors of 220 are 1, 2, 4, 5, 10, 11, 20, 22, 44, 55, 110, summing to 284. The proper divisors of 284 are 1, 2, 4, 71, 142, summing to 220. Each number is the divisor sum of the other, so they form a pair.",
    },
    id: "amicable-numbers",
    name: "Amicable Numbers",
    category: "math",
    complexity: { time: "O(N log N)", space: "O(N)" },
    defaultInput: { limit: 300 },
    visualType: "array",
    run,
    pseudocode: [
        "sieve the sum of proper divisors for every number up to N",
        "for each candidate a from 2 to N",
        "read b as the divisor sum of a",
        "if b is in range, larger than a, and the divisor sum of b equals a",
        "record the amicable pair (a, b)",
        "done: report every amicable pair found",
    ],
};

export default module;
