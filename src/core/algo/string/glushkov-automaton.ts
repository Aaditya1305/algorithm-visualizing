/**
 * glushkov-automaton.ts - Glushkov (position) automaton from a regular expression.
 *
 * The Glushkov construction turns a regular expression into an epsilon-free
 * non-deterministic automaton whose states are the numbered positions of the
 * literal symbols. Computing which positions can come first, which can come
 * last, and which can follow which yields the transitions directly, with no
 * epsilon edges and no subset construction. It is the classic alternative to
 * Thompson's construction when an epsilon-free automaton is wanted.
 *
 *   Time:  O(regex length * positions)
 *   Space: O(positions^2) for the follow sets
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type NodeKind = "symbol" | "concat" | "union" | "star" | "plus" | "optional" | "epsilon";

interface Node {
    kind: NodeKind;
    id: number;
    ch: string;
    left: Node | null;
    right: Node | null;
    child: Node | null;
    position: number;
}

interface Transition {
    from: number;
    char: string;
    to: number;
}

function union(...sets: Array<Set<number>>): Set<number> {
    const out = new Set<number>();
    for (const set of sets) for (const value of set) out.add(value);
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { regex?: string } | null) ?? {};
    const regex = typeof task.regex === "string" ? task.regex : "(a|b)*abb";

    let cursor = 0;
    let nextId = 0;
    const make = (kind: NodeKind, extra: Partial<Node> = {}): Node => ({
        kind,
        id: nextId++,
        ch: "",
        left: null,
        right: null,
        child: null,
        position: 0,
        ...extra,
    });

    const parseExpr = (): Node => {
        let node = parseTerm();
        while (regex[cursor] === "|") {
            cursor += 1;
            node = make("union", { left: node, right: parseTerm() });
        }
        return node;
    };
    const parseTerm = (): Node => {
        const parts: Node[] = [];
        while (cursor < regex.length && regex[cursor] !== "|" && regex[cursor] !== ")") {
            parts.push(parseFactor());
        }
        if (parts.length === 0) return make("epsilon");
        return parts.reduce((left, right) => make("concat", { left, right }));
    };
    const parseFactor = (): Node => {
        let node = parseAtom();
        for (;;) {
            const ch = regex[cursor];
            if (ch === "*" || ch === "+" || ch === "?") {
                cursor += 1;
                node = make(ch === "*" ? "star" : ch === "+" ? "plus" : "optional", { child: node });
            } else break;
        }
        return node;
    };
    const parseAtom = (): Node => {
        const ch = regex[cursor];
        if (ch === "(") {
            cursor += 1;
            const inner = parseExpr();
            if (regex[cursor] === ")") cursor += 1;
            return inner;
        }
        if (ch === undefined) return make("epsilon");
        cursor += 1;
        return make("symbol", { ch });
    };

    const root = parseExpr();

    let positionCount = 0;
    const symbolAt = new Map<number, string>();
    const assign = (node: Node): void => {
        if (node.kind === "symbol") {
            positionCount += 1;
            node.position = positionCount;
            symbolAt.set(positionCount, node.ch);
            return;
        }
        if (node.left) assign(node.left);
        if (node.right) assign(node.right);
        if (node.child) assign(node.child);
    };
    assign(root);

    const postOrder = (node: Node, out: Node[]): Node[] => {
        if (node.left) postOrder(node.left, out);
        if (node.right) postOrder(node.right, out);
        if (node.child) postOrder(node.child, out);
        out.push(node);
        return out;
    };
    const nodes = postOrder(root, []);
    const preOrder = (node: Node, out: Node[]): Node[] => {
        out.push(node);
        if (node.left) preOrder(node.left, out);
        if (node.right) preOrder(node.right, out);
        if (node.child) preOrder(node.child, out);
        return out;
    };
    const allNodes = preOrder(root, []);

    const nullable = new Map<number, boolean>();
    const first = new Map<number, Set<number>>();
    const last = new Map<number, Set<number>>();
    const follow = new Map<number, Set<number>>();
    for (let position = 1; position <= positionCount; position += 1) follow.set(position, new Set<number>());

    let step = 0;
    const frame = (
        activeNode: Node | null,
        firstSet: Set<number>,
        lastSet: Set<number>,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const regexCells: VisualEntity[] = regex.split("").map((char, index) => ({
            id: `re-${index}`,
            type: "cell" as const,
            label: char,
            value: char,
            state: "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index },
        }));
        const astCells: VisualEntity[] = allNodes.map((node, index) => {
            const known = nullable.has(node.id);
            return {
                id: `ast-${node.id}`,
                type: "cell" as const,
                label: node.kind,
                value: node.kind,
                state: (node === activeNode ? "comparing" : known ? "sorted" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row: 1,
                    col: index,
                    first: [...(first.get(node.id) ?? [])].join(","),
                    last: [...(last.get(node.id) ?? [])].join(","),
                },
            };
        });
        const positionCells: VisualEntity[] = [];
        for (let position = 1; position <= positionCount; position += 1) {
            const inFirst = firstSet.has(position);
            const inLast = lastSet.has(position);
            positionCells.push({
                id: `pos-${position}`,
                type: "cell" as const,
                label: `${symbolAt.get(position) ?? "?"}${position}`,
                value: position,
                state: (inFirst && inLast ? "active" : inFirst ? "comparing" : inLast ? "highlight" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 2, col: position - 1, position },
            });
        }
        return {
            stepNumber: step++,
            entities: [...regexCells, ...astCells, ...positionCells],
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { rows: 3, cols: Math.max(regex.length, allNodes.length, positionCount), ...meta },
        };
    };

    yield frame(null, new Set(), new Set(), `Parsing the regular expression "${regex}" into a syntax tree.`, 0);
    yield frame(
        null,
        new Set(),
        new Set(),
        `Numbered ${positionCount} literal position(s) from left to right: ${[...symbolAt.entries()]
            .map(([position, char]) => `${char}${position}`)
            .join(", ") || "none"}.`,
        1,
    );

    for (const node of nodes) {
        let nodeFirst = new Set<number>();
        let nodeLast = new Set<number>();
        let nodeNullable = false;
        if (node.kind === "symbol") {
            nodeFirst = new Set([node.position]);
            nodeLast = new Set([node.position]);
        } else if (node.kind === "epsilon") {
            nodeNullable = true;
        } else if (node.kind === "concat" && node.left && node.right) {
            const leftNullable = nullable.get(node.left.id) ?? false;
            const rightNullable = nullable.get(node.right.id) ?? false;
            const leftFirst = first.get(node.left.id) ?? new Set<number>();
            const rightFirst = first.get(node.right.id) ?? new Set<number>();
            const leftLast = last.get(node.left.id) ?? new Set<number>();
            const rightLast = last.get(node.right.id) ?? new Set<number>();
            nodeNullable = leftNullable && rightNullable;
            nodeFirst = union(leftFirst, leftNullable ? rightFirst : new Set<number>());
            nodeLast = union(rightLast, rightNullable ? leftLast : new Set<number>());
            for (const position of leftLast) {
                const target = follow.get(position) ?? new Set<number>();
                for (const next of rightFirst) target.add(next);
            }
        } else if (node.kind === "union" && node.left && node.right) {
            nodeNullable = (nullable.get(node.left.id) ?? false) || (nullable.get(node.right.id) ?? false);
            nodeFirst = union(first.get(node.left.id) ?? new Set(), first.get(node.right.id) ?? new Set());
            nodeLast = union(last.get(node.left.id) ?? new Set(), last.get(node.right.id) ?? new Set());
        } else if (node.child) {
            const childNullable = nullable.get(node.child.id) ?? false;
            const childFirst = first.get(node.child.id) ?? new Set<number>();
            const childLast = last.get(node.child.id) ?? new Set<number>();
            nodeNullable =
                node.kind === "star" || node.kind === "optional" ? true : childNullable;
            nodeFirst = new Set(childFirst);
            nodeLast = new Set(childLast);
            if (node.kind === "star" || node.kind === "plus") {
                for (const position of childLast) {
                    const target = follow.get(position) ?? new Set<number>();
                    for (const next of childFirst) target.add(next);
                }
            }
        }

        nullable.set(node.id, nodeNullable);
        first.set(node.id, nodeFirst);
        last.set(node.id, nodeLast);

        yield frame(
            node,
            nodeFirst,
            nodeLast,
            `Node ${node.kind}#${node.id}: nullable=${nodeNullable}, first={${[...nodeFirst].join(",")}}, last={${[...nodeLast].join(",")}}.`,
            2,
            { node: node.kind, nodeId: node.id, nullable: nodeNullable },
        );
        if (node.kind === "concat" && node.left) {
            yield frame(
                node,
                nodeFirst,
                nodeLast,
                `Concatenation: every last position of the left side can be followed by a first position of the right side.`,
                3,
                { node: node.kind, nodeId: node.id },
            );
        }
        if (node.kind === "star" || node.kind === "plus" || node.kind === "optional") {
            yield frame(
                node,
                nodeFirst,
                nodeLast,
                `${node.kind}: a last position of the body can be followed by any first position of the body.`,
                4,
                { node: node.kind, nodeId: node.id },
            );
        }
    }

    const transitions: Transition[] = [];
    const rootFirst = first.get(root.id) ?? new Set<number>();
    for (const position of rootFirst) {
        transitions.push({ from: 0, char: symbolAt.get(position) ?? "", to: position });
    }
    for (let position = 1; position <= positionCount; position += 1) {
        for (const next of follow.get(position) ?? []) {
            transitions.push({ from: position, char: symbolAt.get(next) ?? "", to: next });
        }
    }
    const uniqueTransitions = transitions.filter(
        (transition, index) =>
            transitions.findIndex(
                (other) =>
                    other.from === transition.from && other.char === transition.char && other.to === transition.to,
            ) === index,
    );
    const accepting = [...(last.get(root.id) ?? new Set<number>())];
    if (nullable.get(root.id) ?? false) accepting.push(0);

    yield frame(
        null,
        rootFirst,
        new Set(),
        `Start state 0 has transitions ${uniqueTransitions
            .filter((transition) => transition.from === 0)
            .map((transition) => `${transition.char}->${transition.to}`)
            .join(", ")}.`,
        5,
        { transitions: uniqueTransitions.map((t) => ({ ...t })), start: 0, positions: positionCount },
    );
    yield frame(
        null,
        new Set(),
        new Set(accepting),
        `Accepting states are {${accepting.join(",")}}; the automaton has ${positionCount + 1} states and ${uniqueTransitions.length} transition(s).`,
        6,
        {
            transitions: uniqueTransitions.map((t) => ({ ...t })),
            start: 0,
            accepting,
            positions: positionCount,
            nullable: nullable.get(root.id) ?? false,
        },
    );
}

const module: AlgorithmModule = {
    id: "glushkov-automaton",
    name: "Glushkov Automaton",
    category: "string",
    complexity: { time: "O(|regex| * positions)", space: "O(positions^2)" },
    defaultInput: { regex: "(a|b)*abb" },
    visualType: "grid",
    run,
    pseudocode: [
        "parse the regular expression into a syntax tree",
        "number each literal symbol as a position",
        "compute nullable, firstpos, and lastpos bottom-up",
        "for a concatenation, add firstpos of the right child to followpos of each last position of the left",
        "for a star, add firstpos of the child to followpos of each of its last positions",
        "states are the positions; the start state's successors are firstpos of the root",
        "done: a position is accepting when it is in lastpos of the root",
    ],
    education: {
        intuition:
            "Every literal character in a regular expression is a place the matcher can be standing on. Glushkov's idea is to make those places the states of the automaton and read the structure of the expression to know which places can precede which. The result has no epsilon moves: each transition consumes exactly one character, so simulation is a plain walk over the follow relation.",
        invariants: [
            "firstpos of a node is the set of positions that can begin a match of that node.",
            "lastpos of a node is the set of positions that can end a match of that node.",
            "followpos(p) contains q exactly when some match can visit p and then q consecutively.",
            "A node is nullable when it can match the empty string.",
        ],
        correctness:
            "Structural induction on the syntax tree shows that firstpos, lastpos, and nullable describe exactly the possible first and last positions of every match. For concatenation a match can cross the boundary only from a last position of the left side to a first position of the right side, and for a repetition it can loop from a last position back to a first position; those are precisely the followpos edges added. A run of the automaton therefore corresponds one-to-one with a derivation of the expression, so it accepts exactly the language of the regex.",
        complexityRationale:
            "Each node merges sets of at most P positions, where P is the number of literals, so computing the annotations costs O(nodes * P). The follow sets together hold at most P squared entries, and the automaton has P + 1 states with at most that many transitions.",
        uses: [
            "Building epsilon-free automata for lexers",
            "Regular-expression matching with a direct NFA",
            "Teaching the position automaton construction",
        ],
        references: [
            "Glushkov, The abstract theory of automata, Russian Mathematical Surveys 16 (1961)",
            "Berry and Sethi, From regular expressions to deterministic automata, Theoretical Computer Science 48 (1986)",
        ],
        workedExample:
            'For (a|b)*abb the positions are a1 b2 a3 b4 b5. firstpos of the root is {1,2,3} and lastpos is {5}. followpos links 1 and 2 to {1,2,3}, 3 to {4}, and 4 to {5}, which yields the classic subset-construction example after determinization.',
    },
};

export default module;
