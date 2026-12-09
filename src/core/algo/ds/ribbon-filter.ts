/**
 * ribbon-filter.ts – Ribbon Filter
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A ribbon filter is a static approximate-membership structure built by
 * solving a banded linear system over GF(2). Each key hashes to a start
 * position and an r-bit fingerprint. Its equation has ones in w consecutive
 * columns beginning at that start, and the right-hand side is the fingerprint.
 * Each column holds an r-bit value, so the system is solved one bit-plane at a
 * time: the coefficient matrix is shared, only the right-hand side changes.
 *
 * After the solution is stored, a query recomputes the key's row, XORs the
 * column values under it, and compares the result with the fingerprint. A
 * stored key always matches because its equation is satisfied by construction.
 * A missing key matches only when the XOR happens to equal its fingerprint,
 * which is the false-positive event.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   build:  O(r · n · w) with banded elimination
 *   query:  O(w)
 *   Space:  O(r · m) bits, m slightly larger than n
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each equation is a row of coefficient cells; the rightmost cell is its
 *     fingerprint.
 *   - The pivot cell of a row is PURPLE (pivot); the working row is YELLOW.
 *   - The solution row holds one r-bit value per column, GREEN when nonzero.
 *   - The query row is the last row, YELLOW while it is XORed.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every inserted key satisfies its equation, so there are no false
 *     negatives.
 *   - Each column stores one r-bit value; the solution is complete when all
 *     bit-planes are assigned.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface RibbonTask {
    keys?: number[];
    query?: number;
    width?: number;
    load?: number;
    fingerprintBits?: number;
}

interface Equation {
    bits: boolean[];
    rhs: number;
}

interface Attempt {
    seed: number;
    m: number;
    w: number;
    equations: Equation[];
    rows: bigint[];
    fingerprints: number[];
    pivots: Array<bigint | null>;
    columns: number[];
}

/** A small deterministic integer mixer. */
function mix(value: number): number {
    let h = value >>> 0;
    h ^= h >>> 16;
    h = Math.imul(h, 0x7feb352d);
    h ^= h >>> 15;
    h = Math.imul(h, 0x846ca68b);
    h ^= h >>> 16;
    return h >>> 0;
}

function hashKey(key: number, seed: number): number {
    return mix((key + Math.imul(seed + 1, 0x9e3779b9)) >>> 0);
}

function lowestBit(value: bigint): number {
    let probe = value;
    let pivot = 0;
    while ((probe & 1n) === 0n) {
        probe >>= 1n;
        pivot += 1;
    }
    return pivot;
}

/**
 * Solve one bit-plane of A x = b.
 *
 * @returns The m solution bits, or null when the plane is inconsistent.
 */
function solvePlane(
    rows: bigint[],
    fingerprints: number[],
    plane: number,
    m: number,
): number[] | null {
    const mask = (1n << BigInt(m)) - 1n;
    const pivots: Array<{ row: bigint; rhs: number } | null> = new Array<{
        row: bigint;
        rhs: number;
    } | null>(m).fill(null);

    for (let i = 0; i < rows.length; i += 1) {
        let row = rows[i] as bigint;
        let rhs = ((fingerprints[i] as number) >> plane) & 1;
        for (;;) {
            const coefficients = row & mask;
            if (coefficients === 0n) {
                if (rhs === 1) {
                    return null;
                }
                break;
            }
            const pivot = lowestBit(coefficients);
            const existing = pivots[pivot];
            if (existing === null) {
                pivots[pivot] = { row, rhs };
                break;
            }
            row ^= existing.row;
            rhs ^= existing.rhs;
        }
    }

    const bits = new Array<number>(m).fill(0);
    for (let pivot = m - 1; pivot >= 0; pivot -= 1) {
        const entry = pivots[pivot];
        if (entry === null) {
            continue;
        }
        let parity = 0;
        for (let j = pivot + 1; j < m; j += 1) {
            if (((entry.row >> BigInt(j)) & 1n) === 1n && bits[j] === 1) {
                parity ^= 1;
            }
        }
        bits[pivot] = entry.rhs ^ parity;
    }
    return bits;
}

function attemptBuild(
    keys: number[],
    seed: number,
    m: number,
    w: number,
    fingerprintBits: number,
): Attempt | null {
    const equations: Equation[] = [];
    const rows: bigint[] = [];
    const fingerprints: number[] = [];
    const modulus = 1 << fingerprintBits;
    for (const key of keys) {
        const h = hashKey(key, seed);
        const start = h % (m - w + 1);
        const fingerprint = (h >>> 8) & (modulus - 1);
        const bits = new Array<boolean>(m).fill(false);
        let row = 0n;
        for (let j = 0; j < w; j += 1) {
            bits[start + j] = true;
            row |= 1n << BigInt(start + j);
        }
        equations.push({ bits, rhs: fingerprint });
        rows.push(row);
        fingerprints.push(fingerprint);
    }

    const columns = new Array<number>(m).fill(0);
    for (let plane = 0; plane < fingerprintBits; plane += 1) {
        const planeBits = solvePlane(rows, fingerprints, plane, m);
        if (planeBits === null) {
            return null;
        }
        for (let j = 0; j < m; j += 1) {
            if (planeBits[j] === 1) {
                columns[j] = (columns[j] as number) | (1 << plane);
            }
        }
    }

    // Sanity check: every stored equation must be satisfied.
    for (let i = 0; i < equations.length; i += 1) {
        let value = 0;
        for (let j = 0; j < m; j += 1) {
            if (equations[i]?.bits[j]) {
                value ^= columns[j] as number;
            }
        }
        if (value !== fingerprints[i]) {
            return null;
        }
    }

    const mask = (1n << BigInt(m)) - 1n;
    const pivots: Array<bigint | null> = new Array<bigint | null>(m).fill(null);
    for (const original of rows) {
        let row = original;
        for (;;) {
            const coefficients = row & mask;
            if (coefficients === 0n) {
                break;
            }
            const pivot = lowestBit(coefficients);
            const existing = pivots[pivot];
            if (existing === null) {
                pivots[pivot] = row;
                break;
            }
            row ^= existing;
        }
    }

    return { seed, m, w, equations, rows, fingerprints, pivots, columns };
}

/** Try larger tables and fresh seeds until every bit-plane is consistent. */
function build(
    keys: number[],
    width: number,
    load: number,
    fingerprintBits: number,
): Attempt {
    const n = keys.length;
    const widthCap = Math.max(2, width);
    for (let extra = 0; extra <= 12; extra += 1) {
        const m = Math.max(widthCap + 2, Math.ceil(n / load) + extra);
        const w = Math.min(widthCap, m - 1);
        for (let seed = 0; seed < 24; seed += 1) {
            const attempt = attemptBuild(keys, seed, m, w, fingerprintBits);
            if (attempt !== null) {
                return attempt;
            }
        }
    }
    const m = Math.max(2, widthCap + 2);
    return {
        seed: 0,
        m,
        w: 2,
        equations: [],
        rows: [],
        fingerprints: [],
        pivots: new Array<bigint | null>(m).fill(null),
        columns: new Array<number>(m).fill(0),
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RibbonTask | null) ?? {};
    const rawKeys = Array.isArray(task.keys) ? task.keys : [3, 14, 15, 92, 65, 35];
    const uniqueKeys = [...new Set(rawKeys.slice(0, 10).map((key) => Math.trunc(key)))];
    const query = typeof task.query === "number" ? Math.trunc(task.query) : 14;
    const width = typeof task.width === "number" ? Math.max(2, Math.min(task.width, 10)) : 6;
    const load = typeof task.load === "number" ? Math.max(0.3, Math.min(task.load, 0.9)) : 0.5;
    const fingerprintBits = typeof task.fingerprintBits === "number"
        ? Math.max(2, Math.min(task.fingerprintBits, 8))
        : 8;

    const attempt = build(uniqueKeys, width, load, fingerprintBits);
    const { m, w, seed, equations, columns } = attempt;
    const modulus = 1 << fingerprintBits;
    let step = 0;

    const render = (
        description: string,
        codeLineNumber: number,
        options: {
            rowCount?: number;
            highlightRow?: number;
            pivotColumn?: number;
            showSolution?: boolean;
            queryRow?: boolean[];
            queryFingerprint?: number;
            queryXor?: number;
            states?: Map<string, EntityState>;
            extra?: Record<string, MetaValue>;
        } = {},
    ): VisualFrame => {
        const rowCount = options.rowCount ?? equations.length;
        const showSolution = options.showSolution ?? false;
        const entities: VisualEntity[] = [];
        const push = (
            id: string,
            label: string,
            value: number,
            state: EntityState,
            row: number,
            col: number,
        ): void => {
            entities.push({
                id,
                type: "cell",
                label,
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        };

        for (let i = 0; i < rowCount; i += 1) {
            const equation = equations[i];
            if (!equation) {
                continue;
            }
            for (let j = 0; j < m; j += 1) {
                const bit = equation.bits[j] ? 1 : 0;
                const pivot = options.pivotColumn === j && options.highlightRow === i;
                const state: EntityState = pivot
                    ? "pivot"
                    : i === options.highlightRow
                      ? "comparing"
                      : bit === 1
                        ? "visited"
                        : "unvisited";
                push(`eq-${i}-${j}`, String(bit), bit, state, i, j);
            }
            push(
                `rhs-${i}`,
                `f${equation.rhs}`,
                equation.rhs,
                i === options.highlightRow ? "comparing" : "sorted",
                i,
                m,
            );
        }

        if (showSolution) {
            for (let j = 0; j < m; j += 1) {
                const value = columns[j] as number;
                push(`sol-${j}`, String(value), value, value === 0 ? "unvisited" : "sorted", rowCount, j);
            }
        }

        if (options.queryRow) {
            const row = rowCount + (showSolution ? 1 : 0);
            options.queryRow.forEach((present, j) => {
                push(`qry-${j}`, present ? "1" : "0", present ? 1 : 0, present ? "comparing" : "unvisited", row, j);
            });
            push(
                "qry-rhs",
                `f${options.queryFingerprint ?? 0}`,
                options.queryFingerprint ?? 0,
                "comparing",
                row,
                m,
            );
        }

        if (entities.length === 0) {
            push("matrix-empty", "-", 0, "unvisited", 0, 0);
        }

        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                m,
                w,
                seed,
                fingerprintBits,
                keys: uniqueKeys,
                columns: [...columns],
                ...(options.queryFingerprint !== undefined ? { queryFingerprint: options.queryFingerprint } : {}),
                ...(options.queryXor !== undefined ? { queryXor: options.queryXor } : {}),
                ...options.extra,
            },
        };
        step += 1;
        return frame;
    };

    yield render("Ribbon filter – empty equation system.", 0, { rowCount: 0 });

    for (let i = 0; i < equations.length; i += 1) {
        const equation = equations[i] as Equation;
        const start = equation.bits.findIndex((bit) => bit);
        yield render(
            `key ${uniqueKeys[i]}: hash to start ${start} and fingerprint ${equation.rhs}.`,
            1,
            { rowCount: i + 1, highlightRow: i, extra: { key: uniqueKeys[i] ?? 0 } },
        );
        yield render(
            `key ${uniqueKeys[i]}: row has ${w} consecutive ones at columns ${start}..${start + w - 1}.`,
            2,
            { rowCount: i + 1, highlightRow: i },
        );
    }

    const mask = (1n << BigInt(m)) - 1n;
    const pivots: Array<bigint | null> = new Array<bigint | null>(m).fill(null);
    for (let i = 0; i < attempt.rows.length; i += 1) {
        let row = attempt.rows[i] as bigint;
        for (;;) {
            const coefficients = row & mask;
            if (coefficients === 0n) {
                break;
            }
            const pivot = lowestBit(coefficients);
            const existing = pivots[pivot];
            if (existing === null) {
                pivots[pivot] = row;
                yield render(`row ${i}: first free pivot is column ${pivot} – keep it.`, 3, {
                    highlightRow: i,
                    pivotColumn: pivot,
                });
                break;
            }
            row ^= existing;
            yield render(
                `row ${i}: column ${pivot} is taken – XOR with the pivot row and retry.`,
                3,
                { highlightRow: i, pivotColumn: pivot },
            );
        }
    }

    yield render(
        `Consistency check: all ${fingerprintBits} bit-planes are solvable with this seed.`,
        4,
    );

    for (let plane = 0; plane < fingerprintBits; plane += 1) {
        const planeBits = solvePlane(attempt.rows, attempt.fingerprints, plane, m) ?? [];
        yield render(
            `back-substitute bit-plane ${plane}: assign one bit to each column.`,
            5,
            {
                showSolution: true,
                extra: { plane, planeBits: planeBits.join("") },
            },
        );
    }
    yield render("Solution values are complete, one r-bit value per column.", 5, {
        showSolution: true,
    });

    const h = hashKey(query, seed);
    const start = h % (m - w + 1);
    const fingerprint = (h >>> 8) & (modulus - 1);
    const queryRow = new Array<boolean>(m).fill(false);
    for (let j = 0; j < w; j += 1) {
        queryRow[start + j] = true;
    }
    let xor = 0;
    for (let j = 0; j < m; j += 1) {
        if (queryRow[j]) {
            xor ^= columns[j] as number;
        }
    }
    yield render(
        `query ${query}: XOR the column values over columns ${start}..${start + w - 1} = ${xor}.`,
        6,
        { showSolution: true, queryRow, queryFingerprint: fingerprint, queryXor: xor },
    );
    const member = uniqueKeys.length > 0 && xor === fingerprint;
    yield render(
        `compare ${xor} with fingerprint ${fingerprint}: ${member ? "match (member or false positive)" : "mismatch (definitely absent)"}.`,
        7,
        {
            showSolution: true,
            queryRow,
            queryFingerprint: fingerprint,
            queryXor: xor,
            extra: { member },
        },
    );

    yield render("Done – members always match; nonmembers match with small probability.", 8, {
        showSolution: true,
        extra: { finalMember: member },
    });
}

/** The Ribbon Filter module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A ribbon filter turns set membership into a system of linear equations over GF(2). Every key owns a short run of w consecutive columns and an r-bit fingerprint as the right-hand side. Each column stores an r-bit value, so the system is solved one bit-plane at a time with the same coefficient matrix. Querying recomputes the key's row, XORs the column values under it, and compares with the fingerprint. Stored keys satisfy their equation, so they always match; a stranger matches only by coincidence.",
        invariants: [
            "Each stored key's row XORs to its own fingerprint.",
            "Each column stores exactly one r-bit value.",
            "Rows are banded: w consecutive ones starting at a hashed position.",
        ],
        correctness:
            "The solution satisfies every stored equation, so for each stored key the XOR of column values over its row equals its fingerprint, giving no false negatives. A query that is not stored has a row that was never constrained; its XOR is an essentially random r-bit value, so it equals the fingerprint with probability about 2^-r. Inconsistency during elimination means no assignment exists, so the builder retries with another seed or a larger table.",
        complexityRationale:
            "Each row touches w consecutive columns, so banded elimination processes each row in O(w) work. Solving r bit-planes gives O(r n w) for the build. A query evaluates one row, O(w). The table stores m columns of r bits plus the small pivot bookkeeping, O(r m).",
        uses: [
            "Static membership filters in databases and storage engines",
            "Reducing disk reads before a costly lookup",
            "Space-efficient set reconciliation in distributed systems",
        ],
        references: [
            "P. Dillinger and S. Walzer, Ribbon Filter: Practically Smaller than Bloom and XOR, USENIX ATC 2021",
            "B. H. Bloom, Space/Time Trade-offs in Hash Coding with Allowable Errors, CACM 1970",
        ],
        workedExample:
            "Six keys over a 12-column table with w = 6 and 8-bit fingerprints. Each key owns six consecutive columns. Elimination assigns a pivot column per row; colliding rows are XORed away. Each of the eight bit-planes is back-substituted to fill the column values. Querying a stored key XORs six values and recovers its fingerprint; querying a new key usually produces a different 8-bit value.",
    },
    id: "ribbon-filter",
    name: "Ribbon Filter",
    category: "data-structures",
    complexity: { time: "O(r·n·w) build, O(w) query", space: "O(r·m) bits" },
    defaultInput: { keys: [3, 14, 15, 92, 65, 35], query: 14, width: 6, load: 0.5, fingerprintBits: 8 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize m columns and an empty equation list",
        "for each key, hash to a start position and a fingerprint",
        "build a row of w consecutive ones at start with the fingerprint as RHS",
        "eliminate rows left to right, keeping one pivot per column",
        "if a bit-plane is inconsistent, reseed and retry",
        "back-substitute each bit-plane to obtain r-bit column values",
        "query a key by XORing the column values over its row",
        "compare the XOR with the stored fingerprint",
        "done: members always match; nonmembers match with small probability",
    ],
};

export default module;
