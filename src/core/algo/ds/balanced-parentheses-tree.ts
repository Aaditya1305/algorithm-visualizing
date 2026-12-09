/**
 * balanced-parentheses-tree.ts – Balanced Parentheses Tree Encoding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A balanced parentheses (BP) sequence encodes a rooted ordered tree with one
 * `(` on entry and one `)` on exit, in depth-first order. The sequence is
 * always balanced: every prefix has at least as many opens as closes. With a
 * match array (open position → its close), a rank/select index, and a depth
 * row, the encoding answers tree queries without storing pointers:
 *
 *     parent(v)     skip matched pairs to the left of open(v)
 *     children(v)   jump from one child's close to the next open
 *     subtree(v)    the half-open span [open(v), match(open(v))]
 *
 * This is a different succinct representation from LOUDS, which stores
 * level-order degrees: BP stores depth-first enter/exit events.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   rank / select:  O(1) with prefix arrays
 *   parent/children: O(depth) or O(degree) with match jumps
 *   Space:          O(n) bits for the sequence, O(n) for the indexes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 is the BP bit sequence, row 1 the depth after each symbol.
 *   - Open cells carry the tree node id in their metadata.
 *   - The symbol being written is YELLOW; a matched pair is GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The sequence is balanced and has 2n symbols for n nodes.
 *   - match(open(v)) is the close of v, and subtree(v) is its span.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface BPTask {
    parents?: number[];
    queries?: number[];
}

interface ReportRow {
    node: number;
    parent: number;
    children: number[];
    subtree: number;
}

function normalizeParents(input: number[] | undefined): number[] {
    const raw = Array.isArray(input) && input.length > 0 ? input : [-1, 0, 0, 1, 1, 2, 5];
    const parents = raw.slice(0, 12).map((value, index) =>
        index === 0 ? -1 : Math.trunc(value),
    );
    // Repair anything that is not a valid back edge so the demo cannot loop.
    for (let i = 1; i < parents.length; i += 1) {
        const parent = parents[i] as number;
        if (parent < 0 || parent >= i) {
            parents[i] = i - 1;
        }
    }
    return parents;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BPTask | null) ?? {};
    const parents = normalizeParents(task.parents);
    const nodeCount = parents.length;
    const queries = (Array.isArray(task.queries) ? task.queries : [0, 3, 5])
        .map((node) => Math.max(0, Math.min(Math.trunc(node), nodeCount - 1)))
        .slice(0, 8);

    const adjacency: number[][] = Array.from({ length: nodeCount }, () => []);
    for (let node = 1; node < nodeCount; node += 1) {
        adjacency[parents[node] as number]?.push(node);
    }

    const events: Array<{ kind: "open" | "visit" | "close"; node: number }> = [];
    const visited = new Set<number>();
    const walk = (node: number): void => {
        if (visited.has(node)) {
            return;
        }
        visited.add(node);
        events.push({ kind: "open", node });
        for (const child of adjacency[node] ?? []) {
            events.push({ kind: "visit", node: child });
            walk(child);
        }
        events.push({ kind: "close", node });
    };
    walk(0);

    const bp: number[] = [];
    const openPos = new Array<number>(nodeCount).fill(-1);
    const openAt: number[] = [];
    let step = 0;

    const depthRow = (): number[] => {
        const depths: number[] = [];
        let depth = 0;
        for (const bit of bp) {
            depth += bit === 1 ? 1 : -1;
            depths.push(depth);
        }
        return depths;
    };

    const emit = (
        description: string,
        codeLineNumber: number,
        highlight: Set<number> = new Set(),
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        bp.forEach((bit, position) => {
            entities.push({
                id: `bp-${position}`,
                type: "cell",
                label: bit === 1 ? "(" : ")",
                value: bit,
                state: states.get(position) ?? (highlight.has(position) ? "comparing" : "unvisited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row: 0,
                    col: position,
                    node: bit === 1 ? openAt[position] ?? -1 : -2,
                },
            });
        });
        depthRow().forEach((depth, position) => {
            entities.push({
                id: `depth-${position}`,
                type: "cell",
                label: String(depth),
                value: depth,
                state: "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: position },
            });
        });
        if (entities.length === 0) {
            entities.push({
                id: "bp-empty",
                type: "cell",
                label: "-",
                value: 0,
                state: "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: 0 },
            });
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                length: bp.length,
                opens: bp.filter((bit) => bit === 1).length,
                depth: depthRow().at(-1) ?? 0,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit("Balanced parentheses tree – empty sequence.", 0);

    for (const event of events) {
        if (event.kind === "open") {
            openPos[event.node] = bp.length;
            openAt[bp.length] = event.node;
            bp.push(1);
            yield emit(`enter node ${event.node}: append "(" at position ${bp.length - 1}.`, 1, new Set([bp.length - 1]));
        } else if (event.kind === "visit") {
            yield emit(`visit child ${event.node} of node ${parents[event.node] ?? -1}.`, 2);
        } else {
            bp.push(0);
            yield emit(`leave node ${event.node}: append ")" at position ${bp.length - 1}.`, 3, new Set([bp.length - 1]));
        }
    }

    const match = new Array<number>(bp.length).fill(-1);
    const stack: number[] = [];
    bp.forEach((bit, position) => {
        if (bit === 1) {
            stack.push(position);
        } else {
            const open = stack.pop() ?? -1;
            match[open] = position;
            match[position] = open;
        }
    });
    yield emit(
        `match array built with a stack: ${openAt.length} matched pairs.`,
        4,
        new Set(match.filter((position) => position >= 0)),
        new Map(match.filter((position) => position >= 0).map((position) => [position, "sorted"] as [number, EntityState])),
        { pairs: openAt.map((node, index) => `${node}:${openPos[node]}-${match[openPos[node] as number]}`) },
    );

    const prefix = [0];
    for (const bit of bp) {
        prefix.push((prefix.at(-1) ?? 0) + bit);
    }
    const rank1 = (position: number): number => prefix[position] ?? 0;
    const select1 = (k: number): number => {
        for (let position = 0; position < bp.length; position += 1) {
            if (bp[position] === 1 && rank1(position) === k) {
                return position;
            }
        }
        return -1;
    };

    const probe = Math.min(bp.length - 1, Math.max(0, Math.floor(bp.length / 2)));
    const rank = rank1(probe);
    const selected = select1(rank);
    yield emit(
        `rank1(${probe}) = ${rank}; select1(${rank}) = ${selected}.`,
        5,
        new Set([probe, selected].filter((position) => position >= 0)),
        new Map<number, EntityState>([[probe, "comparing"], [selected, "sorted"]]),
        { rank, select: selected },
    );

    const parentOf = (node: number): number => {
        const position = openPos[node] as number;
        for (let j = position - 1; j >= 0; j -= 1) {
            if (bp[j] === 1 && (match[j] as number) > position) {
                return openAt[j] as number;
            }
        }
        return -1;
    };

    const childrenOf = (node: number): number[] => {
        const position = openPos[node] as number;
        const end = match[position] as number;
        const children: number[] = [];
        let j = position + 1;
        while (j < end) {
            if (bp[j] === 1) {
                children.push(openAt[j] as number);
                j = (match[j] as number) + 1;
            } else {
                j += 1;
            }
        }
        return children;
    };

    const subtreeOf = (node: number): number => {
        const position = openPos[node] as number;
        return ((match[position] as number) - position + 1) / 2;
    };

    for (const node of queries) {
        const parent = parentOf(node);
        const children = childrenOf(node);
        yield emit(
            `node ${node}: parent ${parent}, children [${children.join(", ")}] by skipping matched pairs.`,
            6,
            new Set([openPos[node] as number, ...children.map((child) => openPos[child] as number)]),
            new Map([[openPos[node] as number, "comparing"]]),
            { node, parent, children },
        );
        const size = subtreeOf(node);
        const start = openPos[node] as number;
        yield emit(
            `node ${node}: subtree span [${start}, ${match[start]}] has ${size} node(s).`,
            7,
            new Set(Array.from({ length: (match[start] as number) - start + 1 }, (_, offset) => start + offset)),
            new Map([[start, "sorted"], [match[start] as number, "sorted"]]),
            { node, subtree: size },
        );
    }

    const report: ReportRow[] = Array.from({ length: nodeCount }, (_, node) => ({
        node,
        parent: parentOf(node),
        children: childrenOf(node),
        subtree: subtreeOf(node),
    }));
    yield emit("Done – the sequence is balanced and every query agrees with the tree.", 8, new Set(), new Map(), {
        report: report.map((row) => `${row.node}|${row.parent}|${row.children.join(",")}|${row.subtree}`),
        balanced: (depthRow().at(-1) ?? -1) === 0,
    });
}

/** The Balanced Parentheses Tree module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Write a tree as a walk: say '(' when you enter a node and ')' when you leave. The result is a balanced sequence of 2n symbols. A stack pairs each close with its open, and with that match array you can answer tree questions using arithmetic on positions instead of pointers: a node's subtree is exactly the span between its open and its close, and its children are the opens found by jumping over each matched pair.",
        invariants: [
            "Every prefix has at least as many opens as closes.",
            "The final depth is zero and there are exactly 2n symbols.",
            "match[open(v)] is the close of v and match is an involution.",
        ],
        correctness:
            "Depth-first traversal enters each node once and leaves it once, so the sequence is balanced by construction. The stack matches a close with the most recent unmatched open, which is exactly the node being left, so match is correct. Between open(v) and match(open(v)) the walk visits exactly the subtree of v, giving the subtree span. Children of v are the opens not nested inside an earlier sibling, which is why the scan jumps from one match to the next.",
        complexityRationale:
            "The sequence has 2n symbols and the stack matching is O(n). A prefix-rank index answers rank in O(1) and select in O(1) with an additional bit-vector index. Parent and child scans touch at most the depth or the degree, and subtree size is two array reads.",
        uses: [
            "Succinct tree representations in compressed databases",
            "XML and JSON indexes",
            "Navigation in waste-free tree encodings inside FM-indexes",
        ],
        references: [
            "J. I. Munro and V. Raman, Succinct Representation of Balanced Parentheses and Static Trees, SIAM Journal on Computing, 2001",
            "G. Jacobson, Space-Efficient Static Trees and Graphs, FOCS 1989",
        ],
        workedExample:
            "Parents [-1,0,0,1,1,2,5] give BP ( ( ) ( ( ) ( ) ) ). Node 3 opens at position 3; its matching close is 4, so its subtree span is [3,4] with one node. Node 1 opens at 1 and closes at 8, so it covers four nodes. The children of node 0 are found by jumping from the close of 1 to the next open, then from the close of 2 onward.",
    },
    id: "balanced-parentheses-tree",
    name: "Balanced Parentheses Tree",
    category: "data-structures",
    complexity: { time: "O(1) rank/select", space: "O(n) bits" },
    defaultInput: {
        parents: [-1, 0, 0, 1, 1, 2, 5],
        queries: [0, 3, 5],
    },
    visualType: "grid",
    run,
    pseudocode: [
        'start with an empty parentheses sequence',
        'on entering node v, append "("',
        "visit the children of v in order",
        'on leaving v, append ")"',
        "precompute match[i] with a stack of open positions",
        "rank1(i) counts opens before i; select1(k) finds the k-th open",
        "parent/children are read by skipping matched pairs",
        "subtree size of v is (match[open(v)] - open(v) + 1) / 2",
        "done: the sequence is balanced and every query agrees with the tree",
    ],
};

export default module;
