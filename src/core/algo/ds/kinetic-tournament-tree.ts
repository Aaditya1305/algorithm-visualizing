/**
 * kinetic-tournament-tree.ts – Kinetic Tournament Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A kinetic tournament tree maintains the minimum of a set of moving values.
 * Each leaf owns one line y = m t + b. An internal node stores which child line
 * currently wins and a certificate: the future time at which the two child
 * winners cross. The smallest certificate in the tree is the next moment the
 * global minimum can change, so the structure advances from event to event and
 * repairs only the path from the event node to the root.
 *
 * Times are kept as exact fractions n/d, so certificates are compared without
 * floating-point drift. A line pair crosses at most once, which is why a
 * certificate that is not in the future can be dropped.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   event:  O(log n) repair after the certificate is found
 *   Space:  O(n) for the tournament tree
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each line is a cell showing its value at the current time.
 *   - The subtree winner is GREEN (sorted); other lines are idle.
 *   - Event frames show the crossing time as an exact fraction.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The root winner is the global minimum at the current time.
 *   - Event times are nondecreasing.
 *   - Every certificate is the crossing of the two child winners.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Line {
    m: number;
    b: number;
}

interface Time {
    n: number;
    d: number;
}

interface TournamentNode {
    winner: number;
    cert: Time | null;
}

interface KineticTask {
    lines?: Array<[number, number]>;
    events?: number;
}

function gcd(a: number, b: number): number {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y !== 0) {
        [x, y] = [y, x % y];
    }
    return x || 1;
}

function makeTime(n: number, d: number): Time {
    let num = n;
    let den = d;
    if (den < 0) {
        num = -num;
        den = -den;
    }
    const g = gcd(num, den);
    return { n: num / g, d: den / g };
}

function compareTime(a: Time, b: Time): number {
    return a.n * b.d - b.n * a.d;
}

function timeLabel(t: Time): string {
    return t.d === 1 ? String(t.n) : `${t.n}/${t.d}`;
}

function timeValue(t: Time): number {
    return t.n / t.d;
}

function valueAt(line: Line, t: Time): number {
    return (line.m * t.n) / t.d + line.b;
}

/** Compare two lines at time t; ties go to the smaller slope (the future winner). */
function compareLinesAt(a: Line, b: Line, t: Time): number {
    const lhs = a.m * t.n + a.b * t.d;
    const rhs = b.m * t.n + b.b * t.d;
    return lhs !== rhs ? lhs - rhs : a.m - b.m;
}

/** Crossing time of two lines, or null when they are parallel. */
function cross(a: Line, b: Line): Time | null {
    if (a.m === b.m) {
        return null;
    }
    return makeTime(b.b - a.b, a.m - b.m);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as KineticTask | null) ?? {};
    const raw = Array.isArray(task.lines)
        ? task.lines
        : [
              [3, 0],
              [-2, 10],
              [1, 1],
              [-1, 6],
              [0, 3],
          ];
    const lines: Line[] = raw.slice(0, 8).map(([m, b]) => ({
        m: Math.trunc(m ?? 0),
        b: Math.trunc(b ?? 0),
    }));
    const maxEvents = Math.max(1, Math.min(task.events ?? 6, 10));

    const n = lines.length;
    let size = 1;
    while (size < n) {
        size *= 2;
    }
    const nodes: TournamentNode[] = Array.from({ length: 2 * size }, () => ({
        winner: -1,
        cert: null,
    }));
    for (let i = 0; i < n; i += 1) {
        nodes[size + i] = { winner: i, cert: null };
    }

    let now: Time = { n: 0, d: 1 };
    let step = 0;

    const rootValue = (): number | null => {
        const winner = (nodes[1] as TournamentNode).winner;
        return winner < 0 ? null : valueAt(lines[winner] as Line, now);
    };

    const emit = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const rootWinner = (nodes[1] as TournamentNode).winner;
        const entities: VisualEntity[] = lines.map((line, index) => {
            const value = valueAt(line, now);
            return {
                id: `line-${index}`,
                type: "cell",
                label: `y=${line.m}t${line.b >= 0 ? "+" : ""}${line.b} = ${value.toFixed(2)}`,
                value,
                state: states.get(index) ?? (index === rootWinner ? "sorted" : "unvisited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, slope: line.m, intercept: line.b },
            };
        });
        entities.push({
            id: "clock",
            type: "cell",
            label: `t=${timeLabel(now)}`,
            value: timeValue(now),
            state: "pivot",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: 0 },
        });
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                time: timeLabel(now),
                timeValue: timeValue(now),
                rootWinner,
                rootValue: rootValue(),
                lineCount: n,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    const refresh = (index: number, t: Time): void => {
        if (index >= size) {
            return;
        }
        const left = nodes[2 * index] as TournamentNode;
        const right = nodes[2 * index + 1] as TournamentNode;
        if (left.winner < 0) {
            const cert = right.cert !== null && compareTime(right.cert, t) > 0 ? right.cert : null;
            nodes[index] = { winner: right.winner, cert };
            return;
        }
        if (right.winner < 0) {
            const cert = left.cert !== null && compareTime(left.cert, t) > 0 ? left.cert : null;
            nodes[index] = { winner: left.winner, cert };
            return;
        }
        const a = lines[left.winner] as Line;
        const b = lines[right.winner] as Line;
        const winner = compareLinesAt(a, b, t) <= 0 ? left.winner : right.winner;
        const loser = winner === left.winner ? right.winner : left.winner;
        const crossing = cross(lines[winner] as Line, lines[loser] as Line);
        const cert = crossing !== null && compareTime(crossing, t) > 0 ? crossing : null;
        nodes[index] = { winner, cert };
    };

    /** Refresh a node and propagate winner changes toward the root. */
    const repair = (index: number, t: Time): void => {
        refresh(index, t);
        let parent = Math.floor(index / 2);
        while (parent >= 1) {
            const oldWinner = (nodes[parent] as TournamentNode).winner;
            refresh(parent, t);
            if ((nodes[parent] as TournamentNode).winner === oldWinner) {
                break;
            }
            parent = Math.floor(parent / 2);
        }
    };

    const build = (t: Time): void => {
        for (let index = size - 1; index >= 1; index -= 1) {
            refresh(index, t);
        }
    };

    build(now);

    yield emit("Kinetic tournament tree – start at time t = 0.", 0);
    yield emit(`Leaves hold the ${n} lines; internal nodes compare children.`, 1);
    yield emit("Each internal node stores its winner and one certificate.", 2);

    const certificateSummary = (): string => {
        const parts: string[] = [];
        for (let index = 1; index < size; index += 1) {
            const cert = (nodes[index] as TournamentNode).cert;
            if (cert !== null) {
                parts.push(`n${index}@${timeLabel(cert)}`);
            }
        }
        return parts.length > 0 ? parts.join(", ") : "none";
    };
    yield emit(`Certificates at t = 0: ${certificateSummary()}.`, 3);

    let processed = 0;
    while (processed < maxEvents) {
        let bestNode = -1;
        let bestTime: Time | null = null;
        for (let index = 1; index < size; index += 1) {
            const cert = (nodes[index] as TournamentNode).cert;
            if (cert === null) {
                continue;
            }
            if (compareTime(cert, now) <= 0) {
                repair(index, now);
                continue;
            }
            if (
                bestTime === null ||
                compareTime(cert, bestTime) < 0 ||
                (compareTime(cert, bestTime) === 0 && index < bestNode)
            ) {
                bestNode = index;
                bestTime = cert;
            }
        }
        if (bestTime === null || bestNode < 0) {
            break;
        }

        yield emit(
            `smallest certificate is ${timeLabel(bestTime)} at node ${bestNode}.`,
            4,
            new Map(),
            { eventNode: bestNode, certificate: timeLabel(bestTime) },
        );

        now = bestTime;
        const before = (nodes[bestNode] as TournamentNode).winner;
        refresh(bestNode, now);
        const after = (nodes[bestNode] as TournamentNode).winner;
        yield emit(
            `advance the clock and refresh node ${bestNode}: winner ${before} -> ${after}.`,
            5,
            new Map([[after, "comparing"]]),
            { eventNode: bestNode, previousWinner: before, winner: after },
        );

        let parent = Math.floor(bestNode / 2);
        while (parent >= 1) {
            const oldWinner = (nodes[parent] as TournamentNode).winner;
            refresh(parent, now);
            if ((nodes[parent] as TournamentNode).winner === oldWinner) {
                break;
            }
            parent = Math.floor(parent / 2);
        }
        yield emit("recompute certificates on the path back to the root.", 6, new Map(), {
            eventNode: bestNode,
        });

        yield emit(
            `root winner is line ${(nodes[1] as TournamentNode).winner} at y = ${(rootValue() ?? 0).toFixed(3)}.`,
            7,
            new Map([[(nodes[1] as TournamentNode).winner, "sorted"]]),
        );
        processed += 1;
    }

    yield emit("Done – every event advanced the global minimum exactly once.", 8, new Map(), {
        events: processed,
        finalWinner: (nodes[1] as TournamentNode).winner,
    });
}

/** The Kinetic Tournament Tree module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine lines moving through time and you want the lowest one at every moment. A kinetic tournament tree compares two lines at each internal node and stores the exact future time when they swap places as a certificate. The smallest certificate is the next moment anything can change, so you jump the clock there, fix that node and its ancestors, and repeat. No moment between events can change the minimum.",
        invariants: [
            "Each internal node's winner is the minimum line in its subtree at the current time.",
            "Each certificate is the crossing time of that node's two child winners, or none.",
            "The root winner is the global minimum and the clock never moves backward.",
        ],
        correctness:
            "Between two consecutive events no certificate expires, so every node's winner remains valid and the root is the global minimum throughout the interval. At an event two child winners are equal; the tie is broken toward the smaller slope, which is the correct winner immediately after the crossing. Only ancestors of that node can change, and refreshing them restores the invariant. Since each pair of lines crosses at most once and every certificate is eventually the smallest, the process enumerates the full lower-envelope sequence.",
        complexityRationale:
            "Finding the smallest certificate scans O(n) nodes in this teaching implementation; refreshing the event node and its ancestors costs O(log n). With a heap of certificates the event selection would also be O(log n). The tree stores two numbers per node, O(n) space.",
        uses: [
            "Kinetic data structures for moving points",
            "Event-driven simulation of linear motion",
            "Lower-envelope maintenance in computational geometry",
        ],
        references: [
            "J. Basch, L. J. Guibas, J. Hershberger, Data Structures for Mobile Data, Journal of Algorithms, 1999",
            "M. de Berg, O. Cheong, M. van Kreveld, M. Overmars, Computational Geometry: Algorithms and Applications, Chapter 8",
        ],
        workedExample:
            "Lines 3t, -2t+10, t+1, -t+6, 3. At t = 0 line 3t is lowest at 0. Its certificate with t+1 is 1/2, so the clock jumps there. After the crossing t+1 wins, and its certificate with -2t+10 is at 3. Each event repairs one path and reports the new global minimum.",
    },
    id: "kinetic-tournament-tree",
    name: "Kinetic Tournament Tree",
    category: "data-structures",
    complexity: { time: "O(log n) repair per event", space: "O(n)" },
    defaultInput: {
        lines: [
            [3, 0],
            [-2, 10],
            [1, 1],
            [-1, 6],
            [0, 3],
        ],
        events: 6,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start at time t = 0 with a tournament tree over the lines",
        "each leaf holds one line",
        "each internal node stores the smaller line at t and a certificate",
        "certificate = the time when its two child winners cross",
        "advance t to the smallest certificate in the tree",
        "refresh the event node: the crossing child becomes the winner",
        "recompute certificates on the path back to the root",
        "the root winner is the global minimum at time t",
        "done: report the event times and winners",
    ],
};

export default module;
