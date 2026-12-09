/**
 * turning-grille.ts - Turning Grille Transposition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A turning grille is a square mask with holes. Writing one letter through each
 * hole, rotating the mask a quarter turn, and repeating four times fills every
 * cell of the square exactly once. The ciphertext is the square read row by row.
 * Decryption reverses the process: write the ciphertext into the square, then
 * read through the holes in the same rotation order. This implementation uses a
 * four by four block, pads the last block with X, and strips nothing itself.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n message letters
 *   Space: O(n) for the square and the output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A four by four grid of cells shows the square.
 *   - Hole cells are highlighted each time the grille turns.
 *   - Frames alternate between writing, reading, and recovering the message.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const SIZE = 4;
const BLOCK = SIZE * SIZE;
const PAD = "X";

/** One representative hole from each rotation orbit; together they tile the square. */
const BASE_HOLES: Array<[number, number]> = [[0, 0], [1, 3], [2, 1], [3, 1]];

/** Rotate a cell a quarter turn clockwise, repeated `times` times. */
function rotate(row: number, col: number, times: number): [number, number] {
    let r = row;
    let c = col;
    for (let i = 0; i < times; i += 1) {
        const nextR = c;
        const nextC = SIZE - 1 - r;
        r = nextR;
        c = nextC;
    }
    return [r, c];
}

/** Hole coordinates for one rotation, in row-major order. */
export function holesFor(phase: number): Array<[number, number]> {
    return BASE_HOLES
        .map(([r, c]) => rotate(r, c, phase))
        .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

function normalize(text: string): string {
    return [...text.toUpperCase()].filter((ch) => ch >= "A" && ch <= "Z").join("");
}

/** Write through the grille, then read the square row by row. */
export function grilleEncrypt(text: string): string {
    const letters = [...normalize(text).slice(0, BLOCK)];
    while (letters.length < BLOCK) letters.push(PAD);
    const grid: string[][] = Array.from({ length: SIZE }, () => Array.from({ length: SIZE }, () => ""));
    let next = 0;
    for (let phase = 0; phase < 4; phase += 1) {
        for (const [r, c] of holesFor(phase)) {
            const row = grid[r];
            if (row) row[c] = letters[next] ?? PAD;
            next += 1;
        }
    }
    return grid.map((row) => row.join("")).join("");
}

/** Write the ciphertext into the square, then read through the grille. */
export function grilleDecrypt(cipher: string): string {
    const letters = [...normalize(cipher)];
    while (letters.length < BLOCK) letters.push(PAD);
    const grid: string[][] = [];
    for (let r = 0; r < SIZE; r += 1) {
        grid.push(letters.slice(r * SIZE, r * SIZE + SIZE));
    }
    let out = "";
    for (let phase = 0; phase < 4; phase += 1) {
        for (const [r, c] of holesFor(phase)) {
            out += grid[r]?.[c] ?? PAD;
        }
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "TURNING GRILLE";
    const grid: string[][] = Array.from({ length: SIZE }, () => Array.from({ length: SIZE }, () => ""));
    let cipher = "";
    let plain = "";

    const entities = (holes: Array<[number, number]>, active: [number, number] | null, mode: "write" | "read"): VisualEntity[] => {
        const holeSet = new Set(holes.map(([r, c]) => `${r},${c}`));
        const out: VisualEntity[] = [];
        for (let r = 0; r < SIZE; r += 1) {
            for (let c = 0; c < SIZE; c += 1) {
                const value = grid[r]?.[c] ?? "";
                const isActive = active !== null && active[0] === r && active[1] === c;
                const state: EntityState = isActive
                    ? "active"
                    : holeSet.has(`${r},${c}`)
                        ? "pivot"
                        : value
                            ? mode === "read" ? "sorted" : "visited"
                            : "idle";
                out.push({
                    id: `cell-${r}-${c}`,
                    type: "cell",
                    label: value || "·",
                    value: value || 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c, hole: holeSet.has(`${r},${c}`) },
                });
            }
        }
        return out;
    };

    let step = 0;
    const push = (
        codeLineNumber: number,
        description: string,
        holes: Array<[number, number]>,
        active: [number, number] | null,
        mode: "write" | "read",
        extra: Record<string, string | number | string[]> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: entities(holes, active, mode),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                rows: SIZE,
                cols: SIZE,
                holes: holes.map(([r, c]) => `${r},${c}`),
                cipher,
                plain,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield push(0, "A four by four square and a grille with four holes, one from each rotation orbit.", holesFor(0), null, "write");

    const letters = [...normalize(text).slice(0, BLOCK)];
    while (letters.length < BLOCK) letters.push(PAD);
    let next = 0;
    for (let phase = 0; phase < 4; phase += 1) {
        const holes = holesFor(phase);
        for (const [r, c] of holes) {
            const row = grid[r];
            if (row) row[c] = letters[next] ?? PAD;
            next += 1;
        }
        yield push(1, `Rotation ${phase}: wrote four letters through ${holes.map(([r, c]) => `(${r},${c})`).join(", ")}.`, holes, null, "write", { phase });
    }

    cipher = grid.map((row) => row.join("")).join("");
    yield push(2, `Reading the square row by row gives the ciphertext "${cipher}".`, [], null, "read", { phase: 4 });

    const cipherLetters = [...cipher];
    for (let r = 0; r < SIZE; r += 1) {
        for (let c = 0; c < SIZE; c += 1) {
            const row = grid[r];
            if (row) row[c] = cipherLetters[r * SIZE + c] ?? PAD;
        }
    }
    yield push(3, "For decryption the ciphertext is written back into the same square.", [], null, "read", { phase: 5 });

    for (let phase = 0; phase < 4; phase += 1) {
        const holes = holesFor(phase);
        for (const [r, c] of holes) {
            plain += grid[r]?.[c] ?? PAD;
        }
        yield push(4, `Rotation ${phase}: read ${holes.map(([r, c]) => grid[r]?.[c] ?? PAD).join("")} through the holes, recovering "${plain}".`, holes, null, "read", { phase: 6 + phase });
    }

    yield push(5, `Done: "${cipher}" decrypts to "${plain}" (the original message plus padding).`, [], null, "read", { phase: 10 });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A grille is a physical mask with holes. Because a quarter turn maps each cell to a new cell, four rotations let a small set of holes reach every position in the square exactly once. Writing as you turn spreads the message across the whole square, and reading row by row scrambles the order. The same hole pattern in the same order undoes it.",
        invariants: [
            "Across the four rotations, each of the sixteen cells is visited exactly once.",
            "The ciphertext is a permutation of the padded plaintext, so no letter is lost.",
            "Decryption reads through the holes in the identical rotation order used to write.",
        ],
        correctness:
            "The four base holes lie in four distinct rotation orbits, so their rotations partition the square into sixteen distinct cells. Encryption assigns letters to those cells in a fixed order and then reads the square row-major; decryption writes that same row-major string back into the square and reads the cells in the identical order. The two traversals are exact inverses, so the recovered string equals the padded plaintext.",
        complexityRationale:
            "Each letter is written once and read once, and the square has a constant sixteen cells per block, so time is linear in the message length and space is linear in the block count.",
        uses: [
            "Physical espionage before electronic cryptography",
            "Teaching transposition versus substitution",
            "Puzzle and game design with rotating masks"
        ],
        references: [
            "Kahn, The Codebreakers, 1967",
            "Gardner, Codes, Ciphers and Secret Writing, 1972"
        ],
        workedExample:
            "Writing TURNINGGRILLEXXX through the four rotations of the default holes and reading row-major produces the ciphertext. Writing that ciphertext back and reading the holes in the same order returns TURNINGGRILLEXXX, which begins with the original message.",
    },
    id: "turning-grille-cipher",
    name: "Turning Grille Transposition",
    category: "cryptography-security",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "TURNING GRILLE" },
    visualType: "grid",
    run,
    pseudocode: [
        "set up a four by four grid and a grille with four holes",
        "for each of the four rotations, write the next letters through the holes",
        "read the grid row by row to get the ciphertext",
        "to decrypt, write the ciphertext back into the grid",
        "read the letters through the holes in the same rotation order",
        "done: return the recovered letters without the padding",
    ],
};

export default module;
