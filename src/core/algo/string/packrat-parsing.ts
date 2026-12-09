/**
 * packrat-parsing.ts - Packrat Parsing with Memoization.
 *
 * A packrat parser is a recursive-descent parser for a PEG grammar that caches
 * the result of every (rule, position) pair. Each pair is therefore computed at
 * most once, which turns the worst-case exponential backtracking of naive PEG
 * parsing into linear time in the input length (times the grammar size). The
 * memo table is the whole trick, and the frames show it filling up.
 *
 *   Time:  O(n * grammar size)
 *   Space: O(n * grammar size) for the memo table
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

type RuleName = "S" | "A";
type Item = { kind: "terminal"; char: string } | { kind: "rule"; rule: RuleName };
interface ParseResult {
    ok: boolean;
    end: number;
}

const GRAMMAR: Record<RuleName, Item[][]> = {
    S: [
        [{ kind: "rule", rule: "A" }, { kind: "rule", rule: "S" }],
        [{ kind: "rule", rule: "A" }],
    ],
    A: [
        [{ kind: "terminal", char: "a" }],
        [{ kind: "terminal", char: "x" }],
    ],
};

function makeText(text: string, pos: number): VisualEntity[] {
    return makeCharacters(text, "text").map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (index === pos) state = "comparing";
        else if (index < pos) state = "visited";
        return { ...char, state };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "axa";
    const memo = new Map<string, ParseResult>();
    let step = 0;

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"], pos: number): VisualFrame => {
        const result: VisualFrame = {
            stepNumber: step,
            entities: makeText(text, pos),
            edges: [],
            description,
            codeLineNumber,
            layout: "text",
            meta,
        };
        step += 1;
        return result;
    };

    const memoSummary = (): string[] =>
        [...memo.entries()].map(([key, value]) => `${key}:${value.ok ? `end=${value.end}` : "fail"}`);

    function* parse(rule: RuleName, pos: number): Generator<VisualFrame, ParseResult, unknown> {
        const key = `${rule}@${pos}`;
        yield frame(`Enter ${rule} at position ${pos} and consult the memo table.`, 1, { rule, pos, memo: memoSummary() }, pos);

        const cached = memo.get(key);
        if (cached) {
            yield frame(
                `Memo hit for ${key}: ${cached.ok ? `success ending at ${cached.end}` : "failure"}.`,
                2,
                { rule, pos, memo: memoSummary() },
                pos,
            );
            return cached;
        }

        const alternatives = GRAMMAR[rule];
        for (let a = 0; a < alternatives.length; a += 1) {
            const sequence = alternatives[a] as Item[];
            yield frame(`No memo entry; try alternative ${a + 1} of ${rule}.`, 3, { rule, pos, alternative: a + 1, memo: memoSummary() }, pos);

            let cursor = pos;
            let ok = true;
            for (const item of sequence) {
                if (item.kind === "terminal") {
                    const matched = text[cursor] === item.char;
                    yield frame(
                        matched
                            ? `Terminal '${item.char}' matches at position ${cursor}.`
                            : `Terminal '${item.char}' does not match at position ${cursor}.`,
                        4,
                        { rule, pos, cursor, terminal: item.char, matched, memo: memoSummary() },
                        cursor,
                    );
                    if (!matched) {
                        ok = false;
                        break;
                    }
                    cursor += 1;
                } else {
                    yield frame(`Call ${item.rule} at position ${cursor}.`, 4, { rule, pos, cursor, call: item.rule, memo: memoSummary() }, cursor);
                    const sub = yield* parse(item.rule, cursor);
                    if (!sub.ok) {
                        ok = false;
                        break;
                    }
                    cursor = sub.end;
                }
            }

            if (ok) {
                const result: ParseResult = { ok: true, end: cursor };
                memo.set(key, result);
                yield frame(`Alternative ${a + 1} succeeded; memoize ${key} -> end ${cursor}.`, 5, { rule, pos, memo: memoSummary() }, cursor);
                return result;
            }
        }

        const failure: ParseResult = { ok: false, end: pos };
        memo.set(key, failure);
        yield frame(`Every alternative of ${rule} failed at ${pos}; memoize failure.`, 6, { rule, pos, memo: memoSummary() }, pos);
        return failure;
    }

    yield frame(`Parse "${text}" with the PEG grammar S <- A S / A and A <- 'a' / 'x'.`, 0, { text }, 0);
    const top = yield* parse("S", 0);
    const accept = top.ok && top.end === text.length;
    yield frame(
        `Done: ${accept ? "accepted" : "rejected"} "${text}" (S ended at ${top.end}, length ${text.length}).`,
        7,
        { accept, end: top.end, length: text.length, memo: memoSummary() },
        Math.min(top.end, text.length),
    );
}

const module: AlgorithmModule = {
    id: "packrat-parsing",
    name: "Packrat Parsing",
    category: "string",
    complexity: { time: "O(n * grammar size)", space: "O(n * grammar size)" },
    defaultInput: { text: "axa" },
    visualType: "text",
    run,
    pseudocode: [
        "define a PEG grammar with rules S and A",
        "call parse(S, 0) and require that it consumes the whole input",
        "if the memo table already holds (rule, pos), return the stored result",
        "try the alternatives of the rule in order",
        "match terminal characters or recursively parse nonterminals",
        "on success: store the end position in the memo and return success",
        "on failure: store failure in the memo and return failure",
        "done: accept when S succeeds at 0 and ends at the input length",
    ],
    education: {
        intuition:
            "PEG parsers try alternatives in order and backtrack when one fails, which can redo the same work many times. Packrat parsing remembers the outcome of every rule at every position: the first time a pair is asked, it runs the rule and stores the result; every later ask is a dictionary lookup. The price is memory for the table, and the reward is that no pair is ever computed twice.",
        invariants: [
            "A memo entry, once written, never changes because parsing at a position depends only on the rule and the remaining input.",
            "Every successful result records the position just past the matched text.",
            "Recursive calls always start at a position at least as large as the caller's.",
        ],
        correctness:
            "By induction on the memo insertion order, each stored result equals what a fresh run of the rule would return, since the rule is deterministic and the input suffix is fixed. Returning a cached result is therefore indistinguishable from recomputing it, and the top-level parse mirrors an ordinary PEG parser exactly. The only difference is speed.",
        complexityRationale:
            "There are n+1 positions and a constant number of rules, so at most O(n) pairs are computed; each computation walks a constant-size grammar sequence plus the memo lookups of its subcalls, giving O(n) total work for a fixed grammar. The memo table stores one entry per pair, which is O(n) space.",
        uses: [
            "Parser generators for PEG-based languages",
            "Config file and protocol parsers that need predictable performance",
            "Incremental parsing with a persistent memo table",
        ],
        references: [
            "Ford, Packrat Parsing: a Practical Linear-Time Algorithm with Backtracking, 2002",
            "Ford, Parsing Expression Grammars: A Recognition-Based Syntactic Foundation, POPL 2004",
        ],
        workedExample:
            'For "axa" the parser walks S, calls A at 0 and 1, and at position 3 both A alternatives fail. When S backtracks and asks for A at the same positions again, the memo answers instantly, and the final frame reports acceptance with S ending at 3.',
    },
};

export default module;
