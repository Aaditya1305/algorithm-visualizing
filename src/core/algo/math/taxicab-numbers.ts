/**
 * taxicab-numbers.ts - Taxicab (Ramanujan) numbers by cube-sum collision.
 *
 * A taxicab number is the smallest value with two genuinely different
 * representations as a sum of two positive cubes, such as 1729 = 1^3 + 12^3 =
 * 9^3 + 10^3. Enumerating every pair and grouping equal sums reveals them.
 *
 *   Time:  O(limit^2)
 *   Space: O(limit^2) for the summed pairs
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(row: number, col: number, label: string, value: number, state: EntityState = "idle"): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { limit?: number } | null) ?? {};
    const requested = typeof task.limit === "number" && Number.isFinite(task.limit) ? Math.trunc(task.limit) : 12;
    const limit = Math.max(2, Math.min(30, requested));

    const firstPair = new Map<number, [number, number]>();
    const taxicabs: { value: number; pairs: [number, number][] }[] = [];
    let currentA = 0;
    let currentB = 0;
    let currentSum = 0;
    let step = 0;

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [
            cell(0, 0, `a=${currentA}`, currentA),
            cell(0, 1, `b=${currentB}`, currentB),
            cell(0, 2, `s=${currentSum}`, currentSum),
        ];
        taxicabs.forEach((entry, index) => {
            entities.push(cell(index + 1, 0, `${entry.value}`, entry.value, "sorted"));
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { a: currentA, b: currentB, sum: currentSum, ...meta },
        };
    };

    yield frame(`Find numbers with two distinct cube-sum representations up to ${limit}.`, 0);
    step += 1;

    for (let a = 1; a <= limit; a += 1) {
        currentA = a;
        currentB = a;
        currentSum = a * a * a + a * a * a;
        yield frame(`Consider a = ${a}.`, 1);
        step += 1;

        for (let b = a; b <= limit; b += 1) {
            const sum = a * a * a + b * b * b;
            currentB = b;
            currentSum = sum;
            const seen = firstPair.get(sum);
            if (seen === undefined) {
                firstPair.set(sum, [a, b]);
                yield frame(`${a}^3 + ${b}^3 = ${sum}; record this sum's first pair.`, 4);
                step += 1;
            } else {
                yield frame(`${a}^3 + ${b}^3 = ${sum}, already seen as ${seen[0]}^3 + ${seen[1]}^3.`, 2);
                step += 1;
                let entry = taxicabs.find((candidate) => candidate.value === sum);
                if (!entry) {
                    entry = { value: sum, pairs: [seen] };
                    taxicabs.push(entry);
                }
                entry.pairs.push([a, b]);
                const shown = entry.pairs.map((pair) => `${pair[0]}^3 + ${pair[1]}^3`).join(" = ");
                yield frame(`${sum} is a taxicab number: ${shown}.`, 3, { found: sum });
                step += 1;
            }
        }
    }

    yield frame(`Every pair with a ≤ b ≤ ${limit} has been examined.`, 5);
    step += 1;

    taxicabs.sort((left, right) => left.value - right.value);
    yield frame(
        taxicabs.length > 0
            ? `Done: the smallest taxicab number found is ${taxicabs[0]?.value}.`
            : "Done: no taxicab number appears within this limit.",
        6,
        { taxicabs: taxicabs.map((entry) => ({ value: entry.value, pairs: entry.pairs })) },
    );
}

const module: AlgorithmModule = {
    id: "taxicab-numbers",
    name: "Taxicab Numbers",
    category: "math",
    complexity: { time: "O(limit^2)", space: "O(limit^2)" },
    defaultInput: { limit: 12 },
    visualType: "grid",
    run,
    pseudocode: [
        "set a limit and an empty map from cube-sum to pairs",
        "for each pair a ≤ b within the limit:",
        "compute s = a³ + b³",
        "if s already has a different pair, s is a taxicab number",
        "otherwise record the pair for s",
        "repeat until every pair has been tried",
        "done: report the taxicab numbers found, smallest first",
    ],
    education: {
        intuition:
            "Many different pairs of cubes can land on the same total. Storing each total the first time it appears means a second hit immediately exposes a collision, and a collision with distinct pairs is precisely the taxicab property.",
        invariants: [
            "firstPair maps each sum seen so far to exactly one representation.",
            "Every entry in taxicabs has at least two distinct pairs that all sum to its value.",
            "Pairs are enumerated in order a ≤ b, so no unordered pair is repeated.",
        ],
        correctness:
            "All unordered pairs within the limit are visited exactly once. A sum is flagged only when it is produced by a pair different from the stored one, so each reported value truly has two representations. Conversely, any value with two representations within the limit produces a second hit and is therefore reported.",
        complexityRationale:
            "The nested loops try about limit squared divided by two pairs. Each pair costs a constant-time cube computation and map lookup, and the map holds at most one entry per distinct sum, so both time and space grow quadratically with the limit.",
        uses: [
            "Recreational number theory and the 1729 anecdote",
            "Teaching hash-map collision grouping",
            "Illustrating how equal sums of powers hide structure",
        ],
        references: [
            "Hardy, Ramanujan: Twelve Lectures on Subjects Suggested by His Life and Work",
            "OEIS A001235, taxicab numbers",
        ],
        workedExample:
            "Within a limit of 12, the pairs (1, 12) and (9, 10) both give 1729 because 1 + 1728 = 1729 and 729 + 1000 = 1729. The second pair collides with the stored first pair, so 1729 is reported as the smallest taxicab number.",
    },
};

export default module;
