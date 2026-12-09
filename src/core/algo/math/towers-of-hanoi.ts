/**
 * towers-of-hanoi.ts - The Tower of Hanoi puzzle solved by recursion.
 *
 * Move a stack of disks from one peg to another, one disk at a time, never
 * placing a larger disk on a smaller one. The recursive solution moves the top
 * n-1 disks out of the way, relocates the largest disk, then brings the smaller
 * stack back on top of it.
 *
 *   Time:  O(2^n) moves
 *   Space: O(n) recursion depth
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function diskCell(peg: number, level: number, size: number, state: EntityState): VisualEntity {
    return {
        id: `disk-${peg}-${level}`,
        type: "cell" as const,
        label: `${size}`,
        value: size,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: level, col: peg, peg, size },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const requested = typeof task.n === "number" && Number.isFinite(task.n) ? Math.trunc(task.n) : 3;
    const n = Math.max(1, Math.min(8, requested));

    // Each peg is a stack with the largest disk at index 0 and the top disk last.
    const pegs: number[][] = [Array.from({ length: n }, (_, i) => n - i), [], []];
    let moves = 0;
    let activePeg = -1;
    let activeSize = 0;
    let step = 0;

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        pegs.forEach((stack, peg) => {
            stack.forEach((size, level) => {
                const active = peg === activePeg && size === activeSize;
                entities.push(diskCell(peg, level, size, active ? "active" : "idle"));
            });
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { moves, n, pegs: pegs.map((stack) => stack.slice()), ...meta },
        };
    };

    yield frame(`Move ${n} disk(s) from peg A to peg C using peg B.`, 0);
    step += 1;

    function* solve(k: number, from: number, to: number, spare: number): Generator<VisualFrame, void, unknown> {
        if (k === 0) return;

        yield frame(`First move the top ${k - 1} disk(s) from peg ${from} onto peg ${spare}.`, 1);
        step += 1;
        yield* solve(k - 1, from, spare, to);

        const source = pegs[from];
        const target = pegs[to];
        if (!source || !target) return;
        const disk = source.pop();
        if (disk === undefined) return;
        target.push(disk);
        moves += 1;
        activePeg = to;
        activeSize = disk;
        yield frame(`Move disk ${disk} from peg ${from} to peg ${to}.`, 2);
        step += 1;

        yield frame(`Then move the ${k - 1} disk(s) from peg ${spare} onto peg ${to}.`, 3);
        step += 1;
        yield* solve(k - 1, spare, to, from);
    }

    yield* solve(n, 0, 2, 1);

    activePeg = -1;
    activeSize = 0;
    yield frame(`Done: all ${n} disk(s) are on peg C after ${moves} move(s).`, 4, { complete: true });
}

const module: AlgorithmModule = {
    id: "towers-of-hanoi",
    name: "Tower of Hanoi",
    category: "math",
    complexity: { time: "O(2^n)", space: "O(n)" },
    defaultInput: { n: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with all disks stacked on the source peg",
        "to move n disks, first move the top n−1 onto the spare peg",
        "then move the largest disk onto the target peg",
        "finally move the n−1 disks from the spare onto the target",
        "done: all disks are on the target peg",
    ],
    education: {
        intuition:
            "The largest disk can only move once the smaller ones are out of the way, and they can only sit on one peg at a time. The recursion captures exactly that: clear the top stack to the spare peg, move the big disk, then rebuild the stack on top of it.",
        invariants: [
            "Every peg holds disks in decreasing size from bottom to top at all times.",
            "A call to solve(k) moves exactly k disks and leaves the other pegs as it found them.",
            "After solve(k) returns, the k smallest disks occupy the target peg in order.",
        ],
        correctness:
            "Induct on k. For k = 0 nothing must move. For k > 0, the recursive calls handle the top k−1 disks legally by hypothesis, the largest disk moves to an empty or larger-topped peg, and the second call rebuilds the smaller stack on top of it. Every intermediate configuration keeps disks ordered, and the final configuration puts all k disks on the target.",
        complexityRationale:
            "The number of moves satisfies M(k) = 2·M(k−1) + 1 with M(0) = 0, giving M(k) = 2^k − 1, so time is exponential. Recursion depth is k, and each frame stores the peg state, giving O(n) space for the stack plus the frames.",
        uses: [
            "Teaching recursion and divide-and-conquer",
            "Benchmarking recursive call overhead",
            "Modeling disk-transfer and backup rotation schedules",
        ],
        references: [
            "Lucas, Récréations Mathématiques, 1883",
            "Graham, Knuth, and Patashnik, Concrete Mathematics, recurrence chapter",
        ],
        workedExample:
            "With three disks on peg A, move disk 1 to C, disk 2 to B, disk 1 back to B, disk 3 to C, disk 1 to A, disk 2 to C, and disk 1 to C. That is seven moves, exactly 2^3 − 1, and the stack is rebuilt in order on peg C.",
    },
};

export default module;
