/**
 * poplar-sort.ts – Poplar Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Poplar sort is a heapsort relative that replaces the binary heap with a
 * forest of perfect binary trees called poplars. A poplar of order k has
 * 2^k - 1 nodes stored contiguously in post-order: the left subtree, then the
 * right subtree, then the root, so the root is the last element of the
 * segment. A poplar heap is a sequence of poplars with strictly decreasing
 * sizes, except that the two rightmost may be equal. The heap is built by
 * appending singletons and fusing the two rightmost poplars whenever their
 * sizes match. Extraction repeatedly finds the largest root, swaps it to the
 * end of the unsorted region, restores the poplar with a sift, then splits the
 * last poplar into its two halves.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) worst case, with fewer comparisons on partly ordered data
 *   Space: O(1) auxiliary (the forest is encoded implicitly in the array)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A new singleton poplar is PINK (highlight).
 *   - A fused semipoplar is PURPLE (pivot) while its roots are compared.
 *   - Roots competing during extraction are YELLOW (comparing); the largest is
 *     PINK (highlight).
 *   - A displaced value flashes RED (swapped).
 *   - The finished suffix is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - In place: no auxiliary array is needed.
 *   - Not stable: the heap reorders equal keys.
 *   - Adaptive in comparisons: an already sorted array is already a valid
 *     poplar heap, so heap construction moves nothing.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT = [5, 1, 8, 3, 7, 2, 6, 4];

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The current array values, in display order.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of bars with unset positions for the layout engine.
 */
function makeBars(arr: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return arr.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

interface Poplar {
    begin: number;
    end: number;
    size: number;
}

/**
 * The Poplar Sort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [...DEFAULT_INPUT];
    const n = arr.length;
    const poplars: Poplar[] = [];

    let step = 0;
    let comparisons = 0;
    let swaps = 0;
    let boundary = n;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
    ): VisualFrame => {
        const painted = new Map<number, EntityState>();
        for (let i = boundary; i < n; i += 1) {
            painted.set(i, "sorted");
        }
        for (const [index, state] of states) {
            painted.set(index, state);
        }
        return {
            stepNumber: step++,
            entities: makeBars(arr, painted),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { comparisons, swaps, poplars: poplars.length },
        };
    };

    /** Restore heap order inside the poplar [a, b), whose root is b - 1. */
    function* sift(a: number, b: number, line: number): Generator<VisualFrame, void, unknown> {
        while (b - a > 2) {
            const m = (a + b) >> 1;
            let childBegin = m;
            let childEnd = b - 1;

            comparisons += 1;
            if ((arr[m - 1] as number) > (arr[b - 2] as number)) {
                childBegin = a;
                childEnd = m;
            }

            comparisons += 1;
            if ((arr[childEnd - 1] as number) > (arr[b - 1] as number)) {
                const child = arr[childEnd - 1] as number;
                const root = arr[b - 1] as number;
                arr[childEnd - 1] = root;
                arr[b - 1] = child;
                swaps += 1;
                yield frame(
                    new Map<number, EntityState>([
                        [childEnd - 1, "swapped"],
                        [b - 1, "comparing"],
                    ]),
                    `Sift: ${child} rises to the root and ${root} descends.`,
                    line,
                );
                a = childBegin;
                b = childEnd;
            } else {
                break;
            }
        }
    }

    yield frame(new Map(), "Initial array – build a poplar heap one element at a time.", 0);

    // ---------------------------------------------------------------------
    // Build phase.
    // ---------------------------------------------------------------------
    for (let i = 0; i < n; i += 1) {
        const count = poplars.length;
        if (
            count >= 2 &&
            (poplars[count - 1] as Poplar).size === (poplars[count - 2] as Poplar).size
        ) {
            const second = poplars[count - 2] as Poplar;
            const begin = second.begin;
            const end = i + 1;
            poplars.splice(count - 2, 2);
            poplars.push({ begin, end, size: end - begin });

            const fused = new Map<number, EntityState>();
            for (let j = begin; j < end; j += 1) {
                fused.set(j, "pivot");
            }
            yield frame(
                fused,
                `Fuse two poplars of size ${second.size} under the new root ${arr[i]}.`,
                2,
            );
            yield frame(
                fused,
                "Sift the fused semipoplar until its root is the largest in the segment.",
                3,
            );
            yield* sift(begin, end, 3);
        } else {
            poplars.push({ begin: i, end: i + 1, size: 1 });
            yield frame(
                new Map<number, EntityState>([[i, "highlight"]]),
                `Append ${arr[i]} as a one-element poplar.`,
                1,
            );
        }
    }

    // ---------------------------------------------------------------------
    // Extraction phase.
    // ---------------------------------------------------------------------
    while (poplars.length > 0) {
        const lastIndex = poplars.length - 1;
        const last = poplars[lastIndex] as Poplar;

        let biggest = lastIndex;
        for (let i = 0; i < lastIndex; i += 1) {
            comparisons += 1;
            const candidate = arr[(poplars[i] as Poplar).end - 1] as number;
            const champion = arr[(poplars[biggest] as Poplar).end - 1] as number;
            if (candidate > champion) {
                biggest = i;
            }
        }

        const roots = new Map<number, EntityState>();
        for (const poplar of poplars) {
            roots.set(poplar.end - 1, "comparing");
        }
        roots.set((poplars[biggest] as Poplar).end - 1, "highlight");
        yield frame(
            roots,
            `Find the largest root: poplar ${biggest} holds ${arr[(poplars[biggest] as Poplar).end - 1]}.`,
            4,
        );

        if (biggest !== lastIndex) {
            const bigRoot = (poplars[biggest] as Poplar).end - 1;
            const lastRoot = last.end - 1;
            const moved = arr[bigRoot] as number;
            arr[bigRoot] = arr[lastRoot] as number;
            arr[lastRoot] = moved;
            swaps += 1;
            yield frame(
                new Map<number, EntityState>([
                    [bigRoot, "swapped"],
                    [lastRoot, "swapped"],
                ]),
                `Swap the largest root ${moved} with the last root ${arr[bigRoot]}.`,
                5,
            );
            yield frame(
                new Map<number, EntityState>([[bigRoot, "comparing"]]),
                "Restore the poplar that lost its root.",
                6,
            );
            yield* sift((poplars[biggest] as Poplar).begin, (poplars[biggest] as Poplar).end, 6);
        } else {
            yield frame(
                new Map<number, EntityState>([[last.end - 1, "highlight"]]),
                "The last poplar already holds the largest root, so no swap is needed.",
                5,
            );
        }

        boundary = last.end - 1;

        if (last.size === 1) {
            poplars.pop();
            yield frame(
                new Map(),
                `Placed ${arr[boundary]} at ${boundary}; remove the singleton poplar.`,
                7,
            );
        } else {
            const half = last.size >> 1;
            const begin1 = last.begin;
            const begin2 = begin1 + half;
            poplars.pop();
            poplars.push({ begin: begin1, end: begin2, size: half });
            poplars.push({ begin: begin2, end: begin2 + half, size: half });
            yield frame(
                new Map<number, EntityState>([
                    [begin1, "highlight"],
                    [begin2, "highlight"],
                ]),
                `Placed ${arr[boundary]} at ${boundary}; split the poplar into two halves of size ${half}.`,
                7,
            );
        }
    }

    const done = new Map<number, EntityState>();
    for (let i = 0; i < n; i += 1) {
        done.set(i, "sorted");
    }
    yield frame(done, `Done: sorted with ${comparisons} comparisons and ${swaps} swaps.`, 8);
}

/** The Poplar Sort module, registered with the engine. */
const module: AlgorithmModule = {
    id: "poplar-sort",
    name: "Poplar Sort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(1)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start: build a poplar heap from the array",
        "append the next value as a one-element poplar",
        "if the two rightmost poplars have equal size: fuse them under a new root",
        "sift the semipoplar: swap the root with its larger child root until ordered",
        "sort phase: find the poplar whose root is the maximum",
        "swap that root with the root of the last poplar",
        "sift the poplar that lost its root to restore heap order",
        "remove the placed maximum; split the last poplar into two equal halves",
        "done: the array is sorted",
    ],
    education: {
        intuition:
            "A heap does not have to be one binary tree. Poplar sort keeps a forest of perfect binary trees, each stored root-last so a sorted segment is automatically a valid poplar. New elements fuse with equal-sized neighbors, and extraction always removes the largest root in the forest.",
        invariants: [
            "Every poplar is a max-heap: its root is at least as large as every node in its segment.",
            "Poplar sizes read left to right are strictly decreasing, except that the two rightmost may be equal.",
            "Elements at or beyond the boundary are in final sorted position.",
        ],
        correctness:
            "Each element of the unsorted region belongs to exactly one poplar, so the maximum over all poplar roots is the maximum of the region. Swapping it to the region's last position fixes that position permanently. Sifting the affected poplar restores the heap property, and splitting the last poplar preserves the forest invariants. Induction on the shrinking region gives a fully sorted array.",
        complexityRationale:
            "Each sift walks one root-to-leaf path, which has O(log n) levels, and extraction performs one search over O(log n) roots plus one sift. With n extractions the total is O(n log n). Construction is amortized O(n) because most fusions sift over small poplars. The forest needs only O(log n) index descriptors, so the sort runs in place with O(1) auxiliary data beyond the input.",
        uses: [
            "Teaching heap variants and implicit data structures",
            "In-place sorting where comparisons are cheaper than writes",
            "Exploring how post-order layouts make sorted input heap-ready",
        ],
        references: [
            "Bron, C. and Hesselink, W. H., Smoothsort Revisited, Information Processing Letters 39, 1991",
            "Morwenn, poplar-heap implementation notes (open source, MIT)",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2.3 (heapsort)",
        ],
        workedExample:
            "For [5, 1, 8, 3] the build fuses 5 and 1 under 8, giving the poplar [5,1,8], then appends 3. Roots are 8 and 3, so 8 swaps to the end: [5,1,3,8]. Sifting the [5,1,3] poplar puts 5 at its root: [3,1,5,8]. The poplar then splits into two singletons, and further extractions place 3, 1, and 5, ending at [1,3,5,8].",
    },
};

export default module;
