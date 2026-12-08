/**
 * x-drop-alignment.ts - X-drop heuristic extension alignment.
 *
 * X-drop alignment grows an alignment from a seed along the dynamic-programming
 * matrix while remembering the best score seen so far. Any cell whose score
 * falls more than X below that best is abandoned, together with everything that
 * would extend from it, and the extension stops once a whole row is abandoned.
 * BLAST-style search engines use this heuristic to extend a hit cheaply
 * instead of filling the entire quadratic matrix.
 *
 *   Time:  O(n * m) worst case, much less when pruning is aggressive
 *   Space: O(n * m) for the displayed matrix
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const NEG = Number.NEGATIVE_INFINITY;
const MATCH = 1;
const MISMATCH = -1;
const GAP = 1;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: string; b?: string; x?: number } | null) ?? {};
    const a = typeof task.a === "string" ? task.a : "GATTACA";
    const b = typeof task.b === "string" ? task.b : "GCATGCU";
    const xDrop = Math.max(0, Math.trunc(task.x ?? 3));
    const n = a.length;
    const m = b.length;

    const raw: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(NEG));
    const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(NEG));
    const computed: boolean[][] = Array.from({ length: n + 1 }, () => new Array<boolean>(m + 1).fill(false));
    const pruned: boolean[][] = Array.from({ length: n + 1 }, () => new Array<boolean>(m + 1).fill(false));

    dp[0][0] = 0;
    raw[0][0] = 0;
    computed[0][0] = true;
    for (let j = 1; j <= m; j += 1) {
        dp[0][j] = dp[0][j - 1] - GAP;
        raw[0][j] = dp[0][j];
        computed[0][j] = true;
    }
    for (let i = 1; i <= n; i += 1) {
        dp[i][0] = dp[i - 1][0] - GAP;
        raw[i][0] = dp[i][0];
        computed[i][0] = true;
    }

    let best = 0;
    let bestI = 0;
    let bestJ = 0;
    let prunedCount = 0;
    let stopped = false;
    let step = 0;

    const render = (ci: number, cj: number): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        for (let i = 0; i <= n; i += 1) {
            for (let j = 0; j <= m; j += 1) {
                let state: EntityState = "unvisited";
                if (pruned[i][j]) state = "error";
                else if (computed[i][j]) {
                    state = i === bestI && j === bestJ ? "sorted" : i === ci && j === cj ? "comparing" : "idle";
                }
                const score = raw[i][j];
                cells.push({
                    id: `cell-${i}-${j}`,
                    type: "cell" as const,
                    label: computed[i][j] && Number.isFinite(score) ? String(score) : "·",
                    value: computed[i][j] && Number.isFinite(score) ? score : 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: i, col: j },
                });
            }
        }
        return cells;
    };

    const frame = (
        entities: VisualEntity[],
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities,
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { rows: n + 1, cols: m + 1, x: xDrop, best, ...meta },
    });

    yield frame(render(0, 0), `Seed at (0, 0) with X = ${xDrop}; the border holds cumulative gap penalties.`, 0);

    outer: for (let i = 1; i <= n; i += 1) {
        let rowMax = NEG;
        for (let j = 1; j <= m; j += 1) {
            const diag = dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? MATCH : MISMATCH);
            const up = dp[i - 1][j] - GAP;
            const left = dp[i][j - 1] - GAP;
            const score = Math.max(diag, up, left);
            raw[i][j] = score;
            computed[i][j] = true;
            const isPruned = !Number.isFinite(score) || score < best - xDrop;
            const isBest = !isPruned && score > best;
            if (isPruned) {
                pruned[i][j] = true;
                prunedCount += 1;
            } else {
                dp[i][j] = score;
                rowMax = Math.max(rowMax, score);
            }
            const line = isBest ? 2 : isPruned ? 3 : 1;
            const description = isPruned
                ? `Cell (${i}, ${j}) scores ${Number.isFinite(score) ? score : "-inf"}, below best ${best} minus X.`
                : isBest
                  ? `Cell (${i}, ${j}) scores ${score}, a new best.`
                  : `Cell (${i}, ${j}) scores ${score} from diagonal, up, and left.`;
            yield frame(render(i, j), description, line, {
                best: isBest ? score : best,
                endpoint: isBest ? [i, j] : [bestI, bestJ],
            });
            if (isBest) {
                best = score;
                bestI = i;
                bestJ = j;
            }
        }
        if (rowMax < best - xDrop) {
            stopped = true;
            yield frame(render(i, m), `Row ${i} is entirely below best minus X; extension stops.`, 4);
            break outer;
        }
    }

    if (!stopped) {
        yield frame(render(n, m), `No row was fully pruned; extension reached the end of the matrix.`, 4);
    }

    yield frame(render(bestI, bestJ), `Best extension score ${best} at (${bestI}, ${bestJ}) after pruning ${prunedCount} cell(s).`, 5, {
        best,
        endpoint: [bestI, bestJ],
        pruned: prunedCount,
        stopped,
    });
}

const module: AlgorithmModule = {
    id: "x-drop-alignment",
    name: "X-Drop Alignment",
    category: "string",
    complexity: { time: "O(n * m) worst case", space: "O(n * m)" },
    defaultInput: { a: "GATTACA", b: "GCATGCU", x: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the first row and column with cumulative gap penalties",
        "fill each cell from its diagonal, upper, and left neighbors",
        "when a cell beats the best score, remember it as the new best",
        "prune any cell whose score is more than X below the best",
        "stop when every cell of a row is pruned",
        "done: report the best score and where it was found",
    ],
    education: {
        intuition:
            "A seed alignment is cheap to find but expensive to extend exactly. X-drop extension fills the dynamic-programming matrix outward from the seed and watches the best score so far; as soon as a region falls X below that best it cannot plausibly recover, so the whole region is discarded. This keeps the work concentrated around the diagonal where a good alignment lives.",
        invariants: [
            "The best score is the maximum over all cells kept so far.",
            "A pruned cell is never used as a predecessor again.",
            "Every kept cell holds the exact best score of an alignment ending there.",
        ],
        correctness:
            "Without pruning the recurrence is the standard local-extension dynamic program, so the maximum over all cells is the best alignment score from the seed. Pruning only removes cells below best minus X, so the reported score is always achievable and never exceeds the unpruned optimum. With X large enough that nothing is pruned, the heuristic degenerates to the exact recurrence.",
        complexityRationale:
            "The full matrix has (n+1)(m+1) cells and each is filled in constant time, giving the quadratic worst case. Pruning removes cells and their descendants, so in practice only a band around good alignments is explored; the displayed matrix still uses quadratic memory.",
        uses: [
            "Extending BLAST and FASTA hits into full alignments",
            "Gapped extension in genome search pipelines",
            "Teaching heuristic pruning inside exact dynamic programs",
        ],
        references: [
            "Zhang, Berman, Miller and Webb, Aligning protein sequences with the X-drop algorithm, 1997",
            "Altschul, Gish, Miller, Myers and Lipman, Basic local alignment search tool, Journal of Molecular Biology 215 (1990)",
        ],
        workedExample:
            '"GATTACA" versus "GCATGCU" with X = 3: the recurrence rewards the matching G at the start and punishes the gaps after it. Cells whose scores sink below the running best by more than three are marked pruned, and the best cell found before the band collapses is reported.',
    },
};

export default module;
