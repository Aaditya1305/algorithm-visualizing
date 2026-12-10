import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function gcd(a: number, b: number): number {
    while (b !== 0) {
        const next = a % b;
        a = b;
        b = next;
    }
    return a;
}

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
 * ekg-sequence - the EKG (Euclid-Mullin-like) permutation of the positive integers.
 * Starting from 1, 2, each term is the smallest unused number that shares a
 * factor with the previous term. Time O(n * value), space O(n) with a used set.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { n?: number } | null) ?? {};
    const n = Math.max(3, Math.min(40, typeof t.n === "number" ? Math.trunc(t.n) : 16));

    const terms: number[] = [1, 2];
    const used = new Set<number>([1, 2]);
    let step = 0;

    const frame = (line: number, description: string, newest: EntityState = "idle"): VisualFrame => ({
        stepNumber: step,
        entities: bars(terms, newest),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { terms: [...terms], last: terms[terms.length - 1] ?? 0, used: used.size },
    });

    yield frame(0, "Start with 1, 2 and mark both as used.");
    step += 1;

    while (terms.length < n) {
        yield frame(1, `Have ${terms.length} term(s) and need ${n}.`);
        step += 1;

        const last = terms[terms.length - 1] as number;
        let m = 2;
        yield frame(2, `Last term is ${last}; try m = 2, 3, 4, ...`);
        step += 1;

        while (used.has(m) || gcd(m, last) === 1) {
            const reason = used.has(m) ? "already used" : `coprime to ${last}`;
            yield frame(3, `Skip ${m}: it is ${reason}.`, "comparing");
            step += 1;
            m += 1;
        }

        terms.push(m);
        used.add(m);
        yield frame(4, `${m} is unused and shares a factor with ${last}, so append it.`, "sorted");
        step += 1;
    }

    yield frame(5, `Done: ${terms.join(", ")}.`);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The rule only asks for a common factor with the previous term, but that single constraint forces a surprising permutation of all positive integers. Small unused numbers get skipped whenever they are coprime to the last term, so the sequence jumps between multiples and then fills in the skipped values later.",
        invariants: [
            "Every term is distinct, so the sequence is a permutation of the positive integers it has reached.",
            "Consecutive terms after the first pair have a common factor greater than one.",
            "Each term is the smallest unused number satisfying that common-factor condition.",
        ],
        correctness:
            "The used set contains exactly the terms already emitted, and the candidate loop tests every integer from 2 upward against the two rules. It stops at the first candidate that is unused and shares a factor with the previous term, which is precisely the definition of the next term. Because the loop never skips a smaller valid candidate, the emitted term is minimal.",
        complexityRationale:
            "Finding one term scans candidates until one passes. In practice the scan is short, but the worst case is proportional to the size of the values, giving O(n * value) time. The terms and the used set each hold O(n) entries.",
        uses: [
            "Exploring permutations defined by local arithmetic constraints",
            "Teaching greedy choice with a set-membership test",
            "Generating structured test data for graph and gcd routines",
        ],
        references: [
            "Lagarias, Rains and Sloane, The EKG Sequence, Experimental Mathematics, 2002",
            "Sloane, OEIS A064413, the EKG sequence",
        ],
        workedExample:
            "The sequence starts 1, 2, 4, 6, 3, 9, 12, 8, 10, 5. After 10 the smallest unused number sharing a factor with 10 is 5, since 3, 4, 6, 8 and 9 are already used.",
    },
    id: "ekg-sequence",
    name: "EKG Sequence",
    category: "math",
    complexity: { time: "O(n·max value)", space: "O(n)" },
    defaultInput: { n: 16 },
    visualType: "array",
    run,
    pseudocode: [
        "start with 1, 2 and a set of used values",
        "while fewer than n terms:",
        "take the last term L and try m = 2, 3, 4, ...",
        "skip m when it is used or shares no factor with L",
        "append the first m that passes and mark it used",
        "done: return the first n terms",
    ],
};

export default module;
