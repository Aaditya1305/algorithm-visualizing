import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function bars(terms: number[], newest: EntityState = "idle", done = false): VisualEntity[] {
    return terms.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${value}`,
        value,
        state: (done ? "sorted" : index === terms.length - 1 ? newest : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * hofstadter-q - Hofstadter's meta-Fibonacci sequence Q.
 * Q(1) = Q(2) = 1 and Q(n) = Q(n - Q(n-1)) + Q(n - Q(n-2)).
 * The indices depend on earlier values, so this is not a linear recurrence.
 * Time O(N), space O(N).
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { count?: number } | null) ?? {};
    const count = Math.max(3, Math.min(60, typeof t.count === "number" ? Math.trunc(t.count) : 30));

    const q: number[] = [0, 1, 1];
    let step = 0;

    const frame = (line: number, description: string, newest: EntityState = "idle", done = false): VisualFrame => ({
        stepNumber: step,
        entities: bars(q.slice(1), newest, done),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { terms: q.slice(1), n: q.length - 1 },
    });

    yield frame(0, "Set Q(1) = Q(2) = 1.");
    step += 1;

    for (let n = 3; n <= count; n += 1) {
        yield frame(1, `Compute Q(${n}).`);
        step += 1;

        const i = n - (q[n - 1] as number);
        const j = n - (q[n - 2] as number);
        yield frame(2, `i = ${n} - Q(${n - 1}) = ${i} and j = ${n} - Q(${n - 2}) = ${j}.`);
        step += 1;

        if (i < 1 || j < 1 || i >= n || j >= n) {
            yield frame(4, `Index out of range at n = ${n}; stop.`, "error", true);
            return;
        }

        q[n] = (q[i] as number) + (q[j] as number);
        yield frame(3, `Q(${n}) = Q(${i}) + Q(${j}) = ${q[n]}.`, "comparing");
        step += 1;

        yield frame(4, `Store Q(${n}) = ${q[n]} for later lookups.`, "sorted");
        step += 1;
    }

    yield frame(5, `Done: ${q.slice(1, count + 1).join(", ")}.`, "sorted", true);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Fibonacci looks back a fixed distance, but Hofstadter's Q looks back by an amount that is itself an earlier value. Each new term is the sum of two old terms whose positions are chosen by the sequence, which makes the growth irregular and the values wobble around a smooth trend.",
        invariants: [
            "Every stored term Q(k) is final once index k has been computed.",
            "The two lookback indices are both smaller than n, so the recurrence only reads earlier terms.",
            "All terms are positive integers.",
        ],
        correctness:
            "The loop computes terms in increasing order. At step n the values Q(n-1) and Q(n-2) are already stored, so the indices i and j are well defined, and both are below n, so Q(i) and Q(j) are also already stored. The assignment therefore follows the defining recurrence exactly, and induction on n shows every stored value is correct.",
        complexityRationale:
            "Each n performs two lookbacks and one addition, so the loop is linear. Storing every term for constant-time lookup uses linear space.",
        uses: [
            "Studying meta-Fibonacci and self-referential recurrences",
            "Demonstrating chaotic-looking but deterministic integer sequences",
            "Teaching memoized recursion and array indexing",
        ],
        references: [
            "Hofstadter, Godel, Escher, Bach: An Eternal Golden Braid, 1979",
            "Sloane, OEIS A005185, Hofstadter's Q sequence",
        ],
        workedExample:
            "The terms are 1, 1, 2, 3, 3, 4, 5, 5, 6, 6. For n = 6: Q(6) = Q(6 - Q(5)) + Q(6 - Q(4)) = Q(3) + Q(3) = 2 + 2 = 4.",
    },
    id: "hofstadter-q",
    name: "Hofstadter Q Sequence",
    category: "math",
    complexity: { time: "O(N)", space: "O(N)" },
    defaultInput: { count: 30 },
    visualType: "array",
    run,
    pseudocode: [
        "set Q(1) = Q(2) = 1",
        "for n = 3 to N:",
        "i = n - Q(n-1) and j = n - Q(n-2)",
        "Q(n) = Q(i) + Q(j)",
        "store Q(n) for later lookups",
        "done: return the first N terms",
    ],
};

export default module;
