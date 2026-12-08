/**
 * bernoulli-numbers.ts - Bernoulli numbers by the Akiyama-Tanigawa triangle.
 *
 * Bernoulli numbers are the coefficients in the power series
 * x / (e^x - 1) = sum B_m x^m / m!. They appear in Faulhaber's formula for power
 * sums, in the Euler-Maclaurin expansion, and in the denominators covered by
 * the von Staudt-Clausen theorem. The Akiyama-Tanigawa algorithm fills a
 * triangular table of exact rationals row by row; the first entry of each row
 * is the next Bernoulli number.
 *
 *   Time:  O(n^2) rational operations
 *   Space: O(n) rationals
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Frac {
    n: bigint;
    d: bigint;
}

function absBig(value: bigint): bigint {
    return value < 0n ? -value : value;
}

function gcdBig(a: bigint, b: bigint): bigint {
    let x = absBig(a);
    let y = absBig(b);
    while (y !== 0n) {
        const t = x % y;
        x = y;
        y = t;
    }
    return x;
}

function frac(n: bigint, d: bigint): Frac {
    if (d === 0n) return { n: 0n, d: 1n };
    let numerator = n;
    let denominator = d;
    if (denominator < 0n) {
        numerator = -numerator;
        denominator = -denominator;
    }
    const g = gcdBig(numerator, denominator) || 1n;
    return { n: numerator / g, d: denominator / g };
}

function subtract(a: Frac, b: Frac): Frac {
    return frac(a.n * b.d - b.n * a.d, a.d * b.d);
}

function scale(a: Frac, k: number): Frac {
    return frac(a.n * BigInt(k), a.d);
}

function show(value: Frac): string {
    return value.d === 1n ? String(value.n) : `${value.n}/${value.d}`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { count?: number } | null) ?? {};
    const count = Math.min(12, Math.max(1, Math.trunc(task.count ?? 7)));

    const A: Frac[] = [];
    const B: Frac[] = [];
    let step = 0;
    let currentM = 0;
    let currentJ = -1;

    const frame = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const aCells: VisualEntity[] = A.map((value, j) => ({
            id: `A-${j}`,
            type: "cell" as const,
            label: `A[${j}]=${show(value)}`,
            value: show(value),
            state: (j === currentJ ? "comparing" : "idle") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: j },
        }));
        const bCells: VisualEntity[] = B.map((value, j) => ({
            id: `B-${j}`,
            type: "cell" as const,
            label: `B[${j}]=${show(value)}`,
            value: show(value),
            state: "sorted" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: j },
        }));
        return {
            stepNumber: step++,
            entities: [...aCells, ...bCells],
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                rows: 2,
                cols: Math.max(A.length, B.length, 1),
                m: currentM,
                j: currentJ,
                A: A.map(show),
                B: B.map(show),
                ...meta,
            },
        };
    };

    yield frame("Table starts empty; each row begins with the reciprocal 1/(m+1).", 0);

    for (let m = 0; m < count; m += 1) {
        currentM = m;
        currentJ = m;
        A[m] = frac(1n, BigInt(m + 1));
        yield frame(`Row ${m}: set A[${m}] = 1/${m + 1}.`, 1, { bernoulli: show(A[0]) });

        for (let j = m; j >= 1; j -= 1) {
            currentJ = j - 1;
            A[j - 1] = scale(subtract(A[j - 1], A[j]), j);
            yield frame(`Set A[${j - 1}] = ${j} * (A[${j - 1}] - A[${j}]) = ${show(A[j - 1])}.`, 2);
        }

        B[m] = A[0];
        currentJ = -1;
        yield frame(`Row ${m} is finished, so B[${m}] = A[0] = ${show(B[m])}.`, 3, {
            bernoulli: show(B[m]),
        });
    }

    yield frame(`Done: ${B.map((value, index) => `B[${index}]=${show(value)}`).join(", ")}.`, 4, {
        bernoulli: show(B[B.length - 1]),
    });
}

const module: AlgorithmModule = {
    id: "bernoulli-numbers",
    name: "Bernoulli Numbers",
    category: "math",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { count: 7 },
    visualType: "grid",
    run,
    pseudocode: [
        "let A be an empty list of exact rational numbers",
        "for m from zero upward, set A[m] = 1/(m+1)",
        "for j from m down to one, set A[j-1] = j * (A[j-1] - A[j])",
        "the Bernoulli number B[m] is A[0]",
        "done: the sequence starts 1, 1/2, 1/6, 0, -1/30, ...",
    ],
    education: {
        intuition:
            "Write the generating function x/(e^x - 1) as a triangle of fractions. Each new row starts at 1/(m+1), and sweeping right-to-left multiplies differences by the column index. The leftmost entry after the sweep is exactly the next Bernoulli number, and keeping the arithmetic exact avoids the cancellation that plagues floating point here.",
        invariants: [
            "Every entry is stored as a reduced fraction with a positive denominator.",
            "After row m the first entry A[0] equals B[m].",
            "The sweep only combines entries of the current row, so earlier Bernoulli numbers are never modified.",
        ],
        correctness:
            "The algorithm is the standard Akiyama-Tanigawa evaluation of the generating function: the row operations compute the coefficients of x/(e^x - 1) by finite differences, and the leftmost entry of row m is the coefficient of x^m divided by m!, which is B[m]/m! times the row scaling that cancels. Induction on m shows each finished row reproduces the known Bernoulli numbers, matching the independent recurrence sum C(m+1,k) B[k] = 0.",
        complexityRationale:
            "Row m performs m rational operations, each on big integers whose size grows with m, so there are O(n^2) operations and O(n) stored fractions. Exact big-integer arithmetic makes each operation cost more than a machine word, but the shape of the bound is unchanged.",
        uses: [
            "Faulhaber's formula for sums of powers",
            "Euler-Maclaurin quadrature and asymptotic expansions",
            "The von Staudt-Clausen description of denominators",
            "Tangent and secant series in combinatorics",
        ],
        references: [
            "Akiyama and Tanigawa, Multiple zeta values at non-positive integers, 2001",
            "Graham, Knuth and Patashnik, Concrete Mathematics, Chapter 6",
            "Iris, Bernoullische Zahlen, Archiv der Mathematik und Physik (1904)",
        ],
        workedExample:
            "Row 0 gives A[0]=1 so B[0]=1. Row 1 starts A[1]=1/2 and sets A[0]=1*(1 - 1/2)=1/2 so B[1]=1/2. Row 2 starts A[2]=1/3, sets A[1]=2*(1/2 - 1/3)=1/3, then A[0]=1*(1/2 - 1/3)=1/6, giving B[2]=1/6.",
    },
};

export default module;
