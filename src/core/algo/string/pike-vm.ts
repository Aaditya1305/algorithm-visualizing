/**
 * pike-vm.ts - Pike VM regular expression simulation.
 *
 * The pattern is parsed into a small syntax tree and compiled to Thompson NFA
 * instructions: character tests, epsilon splits, jumps, and a final match
 * state. The simulation keeps an ordered list of active threads, one per NFA
 * state. Each text character advances the threads that match, epsilon closure
 * fills in the split and jump successors, and a match is reported as soon as a
 * thread reaches the match state. Thread order preserves the pattern's
 * alternation priority.
 *
 *   Time:  O(n·m) for text length n and pattern size m
 *   Space: O(m) for the instruction list and the thread lists
 *
 * Supported syntax: literals, '.', escaped characters, concatenation, '|',
 * '*', '+', '?', and parentheses.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Node =
    | { type: "char"; ch: string }
    | { type: "any" }
    | { type: "concat"; parts: Node[] }
    | { type: "alt"; options: Node[] }
    | { type: "star"; node: Node }
    | { type: "plus"; node: Node }
    | { type: "opt"; node: Node }
    | { type: "empty" };

type Op = "char" | "any" | "split" | "jump" | "match";

interface Instr {
    op: Op;
    ch?: string;
    out?: number;
    out1?: number;
    out2?: number;
}

function parse(pattern: string): Node {
    let i = 0;

    const parseAtom = (): Node => {
        const c = pattern[i];
        if (c === "(") {
            i += 1;
            const inner = parseAlt();
            if (pattern[i] === ")") i += 1;
            return inner;
        }
        if (c === ".") {
            i += 1;
            return { type: "any" };
        }
        if (c === "\\") {
            i += 1;
            const ch = pattern[i] ?? "\\";
            i += 1;
            return { type: "char", ch };
        }
        if (c === undefined) return { type: "empty" };
        i += 1;
        return { type: "char", ch: c };
    };

    const parseRepeat = (): Node => {
        let node = parseAtom();
        for (;;) {
            const c = pattern[i];
            if (c === "*") {
                node = { type: "star", node };
                i += 1;
            } else if (c === "+") {
                node = { type: "plus", node };
                i += 1;
            } else if (c === "?") {
                node = { type: "opt", node };
                i += 1;
            } else {
                return node;
            }
        }
    };

    const parseConcat = (): Node => {
        const parts: Node[] = [];
        while (i < pattern.length && pattern[i] !== "|" && pattern[i] !== ")") parts.push(parseRepeat());
        if (parts.length === 0) return { type: "empty" };
        if (parts.length === 1) return parts[0] as Node;
        return { type: "concat", parts };
    };

    const parseAlt = (): Node => {
        const options = [parseConcat()];
        while (pattern[i] === "|") {
            i += 1;
            options.push(parseConcat());
        }
        return options.length === 1 ? (options[0] as Node) : { type: "alt", options };
    };

    return parseAlt();
}

interface Program {
    code: Instr[];
    start: number;
    match: number;
}

function compile(node: Node): Program {
    const code: Instr[] = [];
    const emit = (instr: Instr): number => {
        code.push(instr);
        return code.length - 1;
    };
    const patch = (outs: number[], target: number): void => {
        for (const index of outs) {
            const instr = code[index];
            if (!instr) continue;
            if (instr.op === "split") {
                if (instr.out1 === -1) instr.out1 = target;
                else instr.out2 = target;
            } else {
                instr.out = target;
            }
        }
    };

    interface Frag {
        start: number;
        outs: number[];
    }

    const build = (current: Node): Frag => {
        switch (current.type) {
            case "char": {
                const index = emit({ op: "char", ch: current.ch, out: -1 });
                return { start: index, outs: [index] };
            }
            case "any": {
                const index = emit({ op: "any", out: -1 });
                return { start: index, outs: [index] };
            }
            case "empty": {
                const index = emit({ op: "jump", out: -1 });
                return { start: index, outs: [index] };
            }
            case "concat": {
                let frag = build(current.parts[0] as Node);
                for (let k = 1; k < current.parts.length; k += 1) {
                    const next = build(current.parts[k] as Node);
                    patch(frag.outs, next.start);
                    frag = { start: frag.start, outs: next.outs };
                }
                return frag;
            }
            case "alt": {
                let frag = build(current.options[0] as Node);
                for (let k = 1; k < current.options.length; k += 1) {
                    const next = build(current.options[k] as Node);
                    const split = emit({ op: "split", out1: frag.start, out2: next.start });
                    frag = { start: split, outs: [...frag.outs, ...next.outs] };
                }
                return frag;
            }
            case "star": {
                const split = emit({ op: "split", out1: -1, out2: -1 });
                const inner = build(current.node);
                code[split] = { op: "split", out1: inner.start, out2: -1 };
                patch(inner.outs, split);
                return { start: split, outs: [split] };
            }
            case "plus": {
                const inner = build(current.node);
                const split = emit({ op: "split", out1: inner.start, out2: -1 });
                patch(inner.outs, split);
                return { start: inner.start, outs: [split] };
            }
            case "opt": {
                const split = emit({ op: "split", out1: -1, out2: -1 });
                const inner = build(current.node);
                code[split] = { op: "split", out1: inner.start, out2: -1 };
                return { start: split, outs: [...inner.outs, split] };
            }
        }
    };

    const frag = build(node);
    const match = emit({ op: "match" });
    patch(frag.outs, match);
    return { code, start: frag.start, match };
}

/** Add a state and its epsilon closure to the thread list, in priority order. */
function addThread(list: number[], pc: number, seen: Set<number>, code: Instr[]): void {
    const stack = [pc];
    while (stack.length > 0) {
        const current = stack.pop() as number;
        if (seen.has(current)) continue;
        seen.add(current);
        const instr = code[current];
        if (!instr) continue;
        if (instr.op === "jump") {
            if (instr.out !== undefined) stack.push(instr.out);
        } else if (instr.op === "split") {
            // Push the lower-priority branch first so the higher one pops first.
            if (instr.out2 !== undefined) stack.push(instr.out2);
            if (instr.out1 !== undefined) stack.push(instr.out1);
        } else {
            list.push(current);
        }
    }
}

function cell(row: number, col: number, label: string, state: EntityState = "idle", value: string = label): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { pattern?: string; text?: string } | null) ?? {};
    const pattern = typeof task.pattern === "string" ? task.pattern : "a(b|c)*d";
    const text = typeof task.text === "string" ? task.text : "abcbcd";

    const program = compile(parse(pattern));
    const { code, start, match } = program;

    let step = 0;
    let position = -1;
    let threads: number[] = [];
    let nextThreads: number[] = [];
    let matchEnd = -1;

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        pattern.split("").forEach((ch, index) => {
            entities.push(cell(0, index, ch, "idle", ch));
        });
        text.split("").forEach((ch, index) => {
            const state: EntityState = index === position ? "comparing" : index < position ? "sorted" : "idle";
            entities.push(cell(1, index, ch, state, ch));
        });
        nextThreads.forEach((pc, index) => {
            const instr = code[pc];
            const label = instr ? `q${pc}:${instr.op}` : `q${pc}`;
            entities.push(cell(2, index, label, "highlight", String(pc)));
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                threads: nextThreads.slice(),
                matched: matchEnd >= 0,
                matchEnd,
                position,
                ...meta,
            },
        };
    };

    yield frame(`Compile the pattern "${pattern}" into ${code.length} NFA instructions.`, 0, {
        instructions: code.length,
        matchState: match,
    });
    step += 1;

    threads = [];
    addThread(threads, start, new Set<number>(), code);
    nextThreads = threads.slice();
    yield frame("Seed the thread list with the start state's epsilon closure.", 1);
    step += 1;

    if (threads.includes(match)) {
        matchEnd = 0;
        yield frame("The start closure already reaches the match state at position 0.", 6, { matchEnd });
        step += 1;
    }

    for (let i = 0; i < text.length && matchEnd < 0; i += 1) {
        position = i;
        yield frame(`Read text[${i}] = "${text[i]}".`, 2);
        step += 1;

        // Add the start thread for a match that begins here, after older threads.
        const seenStart = new Set(threads);
        addThread(threads, start, seenStart, code);
        nextThreads = threads.slice();
        yield frame(`Add the start state's epsilon closure; ${threads.length} thread(s) active.`, 3, {
            added: start,
        });
        step += 1;

        const advanced: number[] = [];
        for (const pc of threads) {
            const instr = code[pc];
            if (!instr) continue;
            if (instr.op === "char" && instr.ch === text[i] && instr.out !== undefined) advanced.push(instr.out);
            else if (instr.op === "any" && instr.out !== undefined) advanced.push(instr.out);
        }
        nextThreads = advanced;
        yield frame(
            advanced.length === 0
                ? `No thread matches "${text[i]}".`
                : `${advanced.length} thread(s) consume "${text[i]}".`,
            4,
        );
        step += 1;

        const next: number[] = [];
        const seenNext = new Set<number>();
        for (const pc of advanced) addThread(next, pc, seenNext, code);
        threads = next;
        nextThreads = next;
        yield frame(`Epsilon closure leaves ${next.length} thread(s).`, 5);
        step += 1;

        if (next.includes(match)) {
            matchEnd = i + 1;
            yield frame(`A thread reached the match state at text position ${matchEnd}.`, 6, { matchEnd });
            step += 1;
        }
    }

    yield frame(
        matchEnd >= 0 ? `Match found ending at position ${matchEnd}.` : "No match anywhere in the text.",
        7,
        { result: matchEnd >= 0 ? matchEnd : -1 },
    );
}

const module: AlgorithmModule = {
    id: "pike-vm",
    name: "Pike VM",
    category: "string",
    complexity: { time: "O(n·m)", space: "O(m)" },
    defaultInput: { pattern: "a(b|c)*d", text: "abcbcd" },
    visualType: "grid",
    run,
    pseudocode: [
        "compile the pattern into NFA states with split and match instructions",
        "start with an empty thread list",
        "for each position in the text:",
        "add the start state's epsilon closure to the thread list",
        "advance every thread whose character matches",
        "close the survivors over epsilon transitions",
        "stop when a thread reaches the match state",
        "report the match end position or no match",
    ],
    education: {
        intuition:
            "A Thompson NFA can be in many states at once, so the Pike VM tracks all of them together as an ordered list. Each text character advances the matching threads, epsilon closure follows split and jump instructions, and a single thread per state keeps the list small. Ordering the list like the pattern's alternatives preserves priority.",
        invariants: [
            "The thread list contains at most one thread per NFA state.",
            "Threads appear in the priority order induced by the pattern's alternations.",
            "Every thread in the list is reachable from a start state by reading the text consumed so far.",
        ],
        correctness:
            "Epsilon closure adds exactly the states reachable without consuming input, and the advance step follows exactly the character transitions that match the current input. By induction over the text, the thread list after each step contains all reachable states, so a thread at the match state exists exactly when the pattern matches the consumed prefix. Adding a start thread at every position makes the search unanchored.",
        complexityRationale:
            "There are m instructions, so each thread list has at most m entries and each closure visits each state once per step. With n text characters the total is O(n·m). The lists and the visited sets are O(m).",
        uses: [
            "Regular expression engines in text editors and grep",
            "Network intrusion detection pattern sets",
            "Lexers and input validators",
        ],
        references: [
            "Thompson, Regular Expression Search Algorithm, 1968",
            "Russ Cox, 'Regular Expression Matching Can Be Simple And Fast', 2007",
            "Pike, The Practice of Programming, regular expression chapter",
        ],
        workedExample:
            'For "a(b|c)*d" on "abcbcd", the start thread reads a, the star alternates between b and c, and the d thread reaches the match state at position 6, so the match ends at 6.',
    },
};

export default module;
