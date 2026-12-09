/**
 * winnowing-fingerprint.ts - Winnowing document fingerprints.
 *
 * Hash every k-gram of the text, slide a window of w hashes over the hash
 * stream, and keep the minimum hash of each window (the rightmost one on ties).
 * The surviving hashes are a compact, position-aware fingerprint that still
 * guarantees any shared substring of the right length produces a shared
 * fingerprint, which is why the technique powers plagiarism detectors.
 *
 *   Time:  O(n·w) for n k-grams
 *   Space: O(n) for hashes and the selection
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

function hashGram(text: string, start: number, k: number): number {
    let hash = 0;
    for (let offset = 0; offset < k; offset += 1) {
        hash = (Math.imul(hash, 31) + text.charCodeAt(start + offset)) >>> 0;
    }
    return hash;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; k?: number; w?: number } | null) ?? {};
    const text = task.text ?? "the quick brown fox jumps over the lazy dog";
    const k = Math.max(1, Math.min(text.length, typeof task.k === "number" ? Math.trunc(task.k) : 5));
    const hashes: number[] = [];
    for (let start = 0; start + k <= text.length; start += 1) hashes.push(hashGram(text, start, k));

    const requestedW = typeof task.w === "number" ? Math.trunc(task.w) : 4;
    const w = Math.max(1, Math.min(Math.max(1, hashes.length), requestedW));
    const selected: { position: number; hash: number }[] = [];
    let windowStart = -1;
    let minPosition = -1;
    let step = 0;

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        text.split("").forEach((ch, index) => {
            const inWindow = windowStart >= 0 && index >= windowStart && index < windowStart + k;
            entities.push(cell(0, index, ch === " " ? "·" : ch, ch.charCodeAt(0), inWindow ? "comparing" : "idle"));
        });
        hashes.forEach((hash, start) => {
            const inWindow = windowStart >= 0 && start >= windowStart && start < windowStart + w;
            const state: EntityState = start === minPosition ? "path" : inWindow ? "comparing" : "idle";
            entities.push(cell(1, start, `${hash}`, hash, state));
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { k, w, selected: selected.map((entry) => ({ position: entry.position, hash: entry.hash })), ...meta },
        };
    };

    yield frame(`Fingerprint the text with k = ${k} and window w = ${w}.`, 0);
    step += 1;

    yield frame(`Hashed ${hashes.length} k-gram(s); the hash row is shown below the text.`, 1);
    step += 1;

    let lastPosition = -1;
    if (hashes.length >= w) {
        for (let start = 0; start + w <= hashes.length; start += 1) {
            windowStart = start;
            let best = Number.POSITIVE_INFINITY;
            let bestPosition = start;
            for (let index = start; index < start + w; index += 1) {
                const hash = hashes[index] ?? Number.POSITIVE_INFINITY;
                // Use <= so ties resolve to the rightmost position.
                if (hash <= best) {
                    best = hash;
                    bestPosition = index;
                }
            }
            minPosition = bestPosition;
            yield frame(`Window from ${start}: compare ${w} consecutive hashes.`, 2);
            step += 1;
            yield frame(`The smallest hash in this window is ${best} at ${bestPosition}.`, 3);
            step += 1;
            if (bestPosition !== lastPosition) {
                selected.push({ position: bestPosition, hash: best });
                lastPosition = bestPosition;
                yield frame(`${best} is new, so record it as a fingerprint.`, 4);
                step += 1;
            }
        }
    }

    windowStart = -1;
    minPosition = -1;
    yield frame(`Done: ${selected.length} fingerprint(s) selected.`, 5, {
        count: selected.length,
        positions: selected.map((entry) => entry.position),
    });
}

const module: AlgorithmModule = {
    id: "winnowing-fingerprint",
    name: "Winnowing Fingerprint",
    category: "string",
    complexity: { time: "O(n·w)", space: "O(n)" },
    defaultInput: { text: "the quick brown fox jumps over the lazy dog", k: 5, w: 4 },
    visualType: "grid",
    run,
    pseudocode: [
        "choose the k-gram length k and window size w",
        "hash every k-gram of the text",
        "slide a window of w consecutive hashes",
        "find the minimum hash in the window, rightmost on ties",
        "record it as a fingerprint if it is new",
        "done: return the selected fingerprints with positions",
    ],
    education: {
        intuition:
            "Instead of keeping every substring hash, winnowing keeps only the smallest hash in each window. If two documents share a long passage, some window is entirely inside that passage in both, and its minimum is guaranteed to be chosen in both, so the shared fingerprint survives.",
        invariants: [
            "Recorded positions are strictly increasing because only a changed minimum is kept.",
            "Every window's minimum hash value appears among the selected fingerprints.",
            "A window moves by one hash, so consecutive windows overlap in w − 1 entries.",
        ],
        correctness:
            "For each window the scan finds its minimum, using the rightmost index on ties. Any window that lies fully inside a common substring has the same contents in both documents and therefore the same minimum, which is recorded in both. That is the guarantee that winnowing does not miss long matches, while dropping repeats keeps the selection small.",
        complexityRationale:
            "There are about n k-grams, and each window scans w of them, so the selection costs O(n·w). Hashing each k-gram naively is O(n·k); both are linear in practice for fixed k and w. Storing hashes and selections is O(n).",
        uses: [
            "Plagiarism detection such as MOSS",
            "Near-duplicate document detection",
            "Code clone and copy-paste discovery",
        ],
        references: [
            "Schleimer, Wilkerson, and Aiken, Winnowing: Local Algorithms for Document Fingerprinting, SIGMOD 2003",
        ],
        workedExample:
            "With k = 5 and w = 4 over a short sentence, the first window covers hashes 0 to 3. If the smallest is at position 2, position 2 is recorded. The next window covers 1 to 4; if its smallest is at position 3, that new position is recorded too, and if it is still 2 nothing is added.",
    },
};

export default module;
