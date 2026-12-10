/**
 * tree-otter-enumeration.ts - Otter's Enumeration of Unlabeled Trees
 *
 * An unlabeled rooted tree is a multiset of smaller rooted trees, so its
 * generating function is A(x) = x * product over k of (1 - x^k)^(-a[k]).
 * Otter's dissymmetry theorem removes the rooting: the unrooted count is
 * a[n] minus half the difference between the squared series and its
 * even-size diagonal. This module evaluates the recurrence with a small
 * complete-knapsack table and reports both sequences.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface OtterInput {
    n?: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as OtterInput | null) ?? {};
    const limit = Math.min(14, Math.max(1, Math.floor(task.n ?? 10)));

    const rooted = new Array<number>(limit + 1).fill(0);
    const unrooted = new Array<number>(limit + 1).fill(0);
    const coefficients = new Array<number>(limit).fill(0);
    rooted[1] = 1;
    coefficients[0] = 1;

    let step = 0;
    const cells = (
        hotRooted: number,
        hotUnrooted: number,
    ): VisualEntity[] => {
        const out: VisualEntity[] = [];
        for (let i = 1; i <= limit; i += 1) {
            const known = rooted[i] > 0;
            const state: EntityState =
                i === hotRooted ? "comparing" : known ? "sorted" : "idle";
            out.push({
                id: `rooted-${i}`,
                type: "cell",
                label: known ? String(rooted[i]) : "-",
                value: rooted[i],
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: i - 1 },
            });
        }
        for (let i = 1; i <= limit; i += 1) {
            const known = unrooted[i] > 0;
            const state: EntityState =
                i === hotUnrooted ? "comparing" : known ? "sorted" : "idle";
            out.push({
                id: `unrooted-${i}`,
                type: "cell",
                label: known ? String(unrooted[i]) : "-",
                value: unrooted[i],
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: i - 1 },
            });
        }
        return out;
    };

    const emit = (
        description: string,
        codeLineNumber: number,
        hotRooted = -1,
        hotUnrooted = -1,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: cells(hotRooted, hotUnrooted),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                size: limit,
                rooted: rooted.slice(1),
                unrooted: unrooted.slice(1),
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(`Count unlabeled trees up to ${limit} nodes: row 0 rooted, row 1 unrooted.`, 0, -1, -1, {
        rooted: rooted.slice(1),
        unrooted: unrooted.slice(1),
    });

    yield emit("Start with a[1] = 1 and the product P = 1.", 0, 1);

    for (let k = 1; k <= limit - 1; k += 1) {
        for (let rep = 0; rep < rooted[k]; rep += 1) {
            for (let s = k; s <= limit - 1; s += 1) {
                coefficients[s] = (coefficients[s] ?? 0) + (coefficients[s - k] ?? 0);
            }
        }
        yield emit(
            `Multiply P by (1 - x^${k})^(-${rooted[k]}): a multiset of ${rooted[k]} rooted tree type(s) of size ${k}.`,
            1,
            k,
        );
        rooted[k + 1] = coefficients[k] ?? 0;
        yield emit(`The coefficient of x^${k} is ${rooted[k + 1]}, so a[${k + 1}] = ${rooted[k + 1]}.`, 2, k + 1);
    }

    yield emit(`All rooted counts through a[${limit}] are known; stop the product.`, 3, limit);

    let square = 0;
    for (let i = 1; i <= limit - 1; i += 1) {
        square += rooted[i] * rooted[limit - i];
    }
    yield emit(`Square A(x) and read the coefficient of x^${limit}: ${square}.`, 4, limit, -1, {
        square,
    });

    for (let n = 1; n <= limit; n += 1) {
        let pairCount = 0;
        for (let i = 1; i <= n - 1; i += 1) {
            pairCount += rooted[i] * rooted[n - i];
        }
        const diagonal = n % 2 === 0 ? rooted[n / 2] : 0;
        unrooted[n] = rooted[n] - (pairCount - diagonal) / 2;
    }
    yield emit(
        "Subtract the even-size diagonal A(x^2) from the square and halve it; Otter's dissymmetry gives the unrooted counts.",
        5,
        -1,
        limit,
        { diagonal: limit % 2 === 0 ? rooted[limit / 2] : 0 },
    );

    yield emit(
        `Unrooted tree counts t[1..${limit}] = ${unrooted.slice(1).join(", ")}; rooted counts = ${rooted.slice(1).join(", ")}.`,
        6,
        -1,
        limit,
        { sequenceUnrooted: unrooted.slice(1), sequenceRooted: rooted.slice(1) },
    );
}

const module: AlgorithmModule = {
    id: "tree-otter-enumeration",
    name: "Otter Unlabeled Tree Enumeration",
    category: "tree",
    complexity: { time: "O(n^3)", space: "O(n)" },
    defaultInput: { n: 10 },
    visualType: "grid",
    run,
    pseudocode: [
        "set rooted count a[1] = 1 and product P = 1",
        "for each size k, multiply P by (1 - x^k)^(-a[k])",
        "read the next rooted count a[k+1] from P",
        "repeat until the requested size",
        "square the rooted generating function",
        "subtract the even-size diagonal and halve",
        "return unrooted counts a[n] minus the correction",
    ],
    education: {
        intuition:
            "A rooted unlabeled tree is just a multiset of smaller rooted trees, so counting them is a multiset-counting problem solved by a generating function. Rooting overcounts unrooted trees, but Otter's dissymmetry theorem shows the overcount depends only on pairs of rooted trees joined at an edge, which the square of the series and its even-size diagonal capture exactly.",
        invariants: [
            "a[n] counts unlabeled rooted trees with n nodes.",
            "The coefficient of x^(n-1) in the product is a[n].",
            "t[n] counts unlabeled unrooted trees with n nodes and never exceeds a[n].",
        ],
        correctness:
            "The Euler transform of the rooted sequence enumerates multisets of subtrees, which biject with rooted trees, so the product gives a[n]. For unrooted trees, dissymmetry says the number of vertex-rooted plus edge-rooted objects equals the number of tree-rooted plus directed-edge-rooted objects. Solving for unrooted trees yields a[n] minus half of (A(x)^2 - A(x^2)), which is exactly the correction applied here.",
        complexityRationale:
            "The knapsack pass repeats each factor a[k] times over O(n) coefficients; the total is O(n^3) in the worst case for n at most 14. The unrooted correction takes O(n^2). Only two arrays of n entries are kept, so space is O(n).",
        uses: [
            "Enumerating tree shapes in combinatorics and chemistry",
            "Benchmarking tree algorithms over all small unlabeled shapes",
            "Testing generative models of random tree topologies",
        ],
        references: [
            "Otter, The Number of Trees, Annals of Mathematics, 1948",
            "Harary and Prins, The Number of Homeomorphically Irreducible Trees, 1959",
            "Polya, Kombinatorische Anzahlbestimmungen fur Gruppen, Graphen und chemische Verbindungen, 1937",
            "OEIS A000081 and A000055",
        ],
        workedExample:
            "For n = 4 there are four rooted shapes (a[4] = 4) but only two unrooted shapes (t[4] = 2): the path and the star. The correction removes the two extra rootings of the path and star that Otter's formula accounts for exactly.",
    },
};

export default module;
