import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const PRIMES = [5, 7, 11, 13];

function primitiveRoot(p: number): number {
    for (let g = 2; g < p; g += 1) {
        const powers = new Set<number>();
        let value = 1;
        for (let k = 0; k < p - 1; k += 1) {
            value = (value * g) % p;
            powers.add(value);
        }
        if (powers.size === p - 1) return g;
    }
    return 2;
}

function grid(p: number, permutation: number[], highlight: number[] = [], conflict = false): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let row = 0; row < p - 1; row += 1) {
        for (let col = 0; col < p - 1; col += 1) {
            const isPoint = col < permutation.length && permutation[col] === row;
            const isHighlighted = highlight.includes(col);
            const state: EntityState = isPoint
                ? isHighlighted
                    ? conflict
                        ? "error"
                        : "comparing"
                    : "sorted"
                : "unvisited";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: isPoint ? "•" : "",
                value: isPoint ? 1 : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return entities;
}

/**
 * costas-array - a Costas array built by the Welch construction.
 * For a prime p and a primitive root g, the permutation f(i) = g^(i-1+c) mod p
 * has distinct difference vectors between every pair of points.
 * Time O(p^2), space O(p^2) for the displayed grid.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { p?: number; shift?: number } | null) ?? {};
    const requested = typeof t.p === "number" ? Math.trunc(t.p) : 7;
    const p = PRIMES.filter((value) => value <= requested).pop() ?? PRIMES[0];
    const shift = Math.max(1, Math.min(p - 1, typeof t.shift === "number" ? Math.trunc(t.shift) : 1));
    const g = primitiveRoot(p);

    const permutation: number[] = [];
    let value = 1;
    for (let k = 0; k < shift; k += 1) value = (value * g) % p;

    let step = 0;
    let checked = 0;

    const frame = (
        line: number,
        description: string,
        highlight: number[] = [],
        conflict = false,
        done = false,
    ): VisualFrame => ({
        stepNumber: step,
        entities: grid(p, permutation, highlight, conflict),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            p,
            g,
            shift,
            permutation: [...permutation],
            checked,
            conflict,
            costas: done ? !conflict : false,
        },
    });

    yield frame(0, `Choose prime p = ${p}, primitive root g = ${g}, and shift c = ${shift}.`);
    step += 1;

    yield frame(1, `Start with v = g^c mod p = ${value}.`);
    step += 1;

    for (let column = 1; column <= p - 1; column += 1) {
        yield frame(2, `Column ${column} of ${p - 1}.`);
        step += 1;

        permutation.push(value - 1);
        yield frame(3, `Place ${value} in column ${column} (row ${value - 1}).`, [column - 1]);
        step += 1;

        value = (value * g) % p;
        yield frame(4, `Next value: v = v * g mod p = ${value}.`, [column - 1]);
        step += 1;
    }

    const seen = new Map<string, string>();
    let conflict = false;
    for (let i = 0; i < permutation.length; i += 1) {
        for (let j = i + 1; j < permutation.length; j += 1) {
            const dc = j - i;
            const dr = (permutation[j] as number) - (permutation[i] as number);
            const key = `${dc},${dr}`;
            checked += 1;
            const previous = seen.get(key);
            if (previous) conflict = true;
            else seen.set(key, `${i + 1}-${j + 1}`);
            yield frame(
                5,
                previous
                    ? `Pair (${i + 1}, ${j + 1}) repeats the difference vector (${dc}, ${dr}) from ${previous}.`
                    : `Pair (${i + 1}, ${j + 1}) has difference vector (${dc}, ${dr}), which is new.`,
                [i, j],
                Boolean(previous),
            );
            step += 1;
        }
    }

    yield frame(
        6,
        conflict
            ? `Done: a repeated difference vector means this is not a Costas array.`
            : `Done: all ${checked} difference vectors are distinct, so the array is Costas.`,
        [],
        conflict,
        true,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A Costas array is a permutation of dots, one per row and column, whose pairwise displacement vectors are all different. That property makes it ideal for radar and sonar pulses: each echo delay and Doppler shift combination is unambiguous. Welch's construction gets one for free from the powers of a primitive root modulo a prime.",
        invariants: [
            "Every column and every row contains exactly one dot.",
            "The dot in column i sits in row g^(i-1+c) - 1 mod p.",
            "Every ordered pair of dots has a distinct (column difference, row difference) vector.",
        ],
        correctness:
            "Because g is a primitive root, its powers run through every nonzero residue modulo p exactly once, so the construction is a permutation. For two pairs with the same difference vector, dividing the corresponding powers gives g^a = g^b with a not equal to b modulo p - 1, which is impossible since the order of g is p - 1. Hence all vectors are distinct and the array is Costas.",
        complexityRationale:
            "There are p - 1 dots, so the pair check examines O(p^2) pairs, each with constant work for its difference vector and hash lookup. The grid drawn for the visualization has (p - 1)^2 cells, matching the quadratic space.",
        uses: [
            "Radar and sonar waveform design with unambiguous range and Doppler",
            "Frequency hopping patterns",
            "Teaching permutations with a strong pairwise constraint",
        ],
        references: [
            "Costas, A study of a class of detection waveforms having nearly ideal range-Doppler ambiguity properties, Proceedings of the IEEE, 1984",
            "Golomb and Taylor, Constructions and properties of Costas arrays, Proceedings of the IEEE, 1984",
        ],
        workedExample:
            "For p = 7, g = 3 and c = 1 the powers are 3, 2, 6, 4, 5, 1. The six dots form a permutation, and every pair has a different difference vector, so the array is Costas.",
    },
    id: "costas-array",
    name: "Costas Array (Welch)",
    category: "math",
    complexity: { time: "O(p^2)", space: "O(p^2)" },
    defaultInput: { p: 7, shift: 1 },
    visualType: "grid",
    run,
    pseudocode: [
        "choose a prime p, a primitive root g, and a shift c",
        "set v = g^c mod p",
        "for column i = 1 to p-1:",
        "place v in column i",
        "set v = v * g mod p",
        "for every pair of columns, check that its difference vector (Δcolumn, Δrow) is new",
        "done: the array is Costas exactly when all difference vectors are distinct",
    ],
};

export default module;
