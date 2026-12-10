import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function C(column: number, label: string, state: EntityState = "idle"): VisualEntity {
    return {
        id: `cell-0-${column}`,
        type: "cell" as const,
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: column },
    };
}

/**
 * sylvester-sequence - Sylvester's sequence 2, 3, 7, 43, 1807, ...
 * a(0) = 2 and a(n+1) = a(n)^2 - a(n) + 1 = a(0)*...*a(n) + 1.
 * The reciprocals sum to 1 in the limit. Time O(4^n) bit operations, space O(2^n) bits.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { count?: number } | null) ?? {};
    const count = Math.max(2, Math.min(8, typeof t.count === "number" ? Math.trunc(t.count) : 6));

    const terms: string[] = ["2"];
    let product = 2n;
    let step = 0;

    const frame = (line: number, description: string, active: number, done = false): VisualFrame => ({
        stepNumber: step,
        entities: terms.map((value, index) =>
            C(index, value, done ? "sorted" : index === active ? "comparing" : "idle"),
        ),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { terms: [...terms], product: product.toString(), count: terms.length },
    });

    yield frame(0, "Start with a(0) = 2 and product P = 2.", 0);
    step += 1;

    for (let k = 1; k < count; k += 1) {
        yield frame(1, `The sequence has ${terms.length} term(s); build the next one.`, terms.length - 1);
        step += 1;

        const next = product + 1n;
        yield frame(2, `next = P + 1 = ${next}.`, terms.length - 1);
        step += 1;

        terms.push(next.toString());
        yield frame(3, `Append ${next}; the terms stay pairwise coprime.`, terms.length - 1);
        step += 1;

        product *= next;
        yield frame(4, `Update P = ${product}.`, terms.length - 1);
        step += 1;
    }

    yield frame(5, `Done: ${count} terms, and the reciprocals sum to 1 - 1/${product}.`, terms.length - 1, true);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Each term is one more than the product of all earlier terms, which makes the sequence race upward doubly exponentially. The same rule can be written as a(n+1) = a(n)^2 - a(n) + 1, because the product so far equals a(n) times everything before it.",
        invariants: [
            "Every term is one more than the product of all earlier terms.",
            "Any two distinct terms are coprime, since a later term leaves remainder 1 modulo each earlier one.",
            "The finite reciprocal sum equals 1 minus the reciprocal of the current product.",
        ],
        correctness:
            "The loop maintains the invariant that P is the exact product of the terms emitted so far. Appending P + 1 and then multiplying P by it restores the invariant for the next round. The reciprocal identity follows by induction: if the sum is 1 - 1/P, adding 1/(P+1) gives 1 - 1/(P(P+1)), and the new product is P(P+1).",
        complexityRationale:
            "Term k has about 2^k bits, so the multiplications dominate: the last one squares a number with O(2^n) bits, costing O(4^n) bit operations with schoolbook multiplication, and the earlier ones sum to the same order. Storing the current product takes O(2^n) bits.",
        uses: [
            "Constructing Egyptian fraction representations of 1",
            "Producing pairwise coprime integers on demand",
            "Testing arbitrary-precision arithmetic",
        ],
        references: [
            "Sylvester, On a point in the theory of vulgar fractions, American Journal of Mathematics, 1880",
            "Graham, Knuth and Patashnik, Concrete Mathematics, Section 4.5",
            "Sloane, OEIS A000058, Sylvester's sequence",
        ],
        workedExample:
            "2, 3, 7, 43, 1807. The partial sum 1/2 + 1/3 + 1/7 + 1/43 equals 1805/1806, which is 1 - 1/1806, and 1806 is the product 2·3·7·43.",
    },
    id: "sylvester-sequence",
    name: "Sylvester Sequence",
    category: "math",
    complexity: { time: "O(4^n) bit operations", space: "O(2^n) bits" },
    defaultInput: { count: 6 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with a = 2 and product P = 2",
        "repeat until the sequence has n terms:",
        "next = P + 1",
        "append next",
        "P = P * next",
        "done: the terms are pairwise coprime and 1/a(0) + ... + 1/a(n-1) = 1 - 1/P",
    ],
};

export default module;
