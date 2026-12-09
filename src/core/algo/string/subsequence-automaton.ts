/**
 * subsequence-automaton.ts - Next-Occurrence Automaton for Subsequence Queries.
 *
 * A string can answer "is q a subsequence of text?" in O(|q|) after O(n*sigma)
 * preprocessing. Row i of the table stores, for every alphabet symbol, the
 * first position at or after i where that symbol occurs (or -1). The rows are
 * built from right to left: copy row i+1, then point text[i] at i. A query is
 * accepted by repeatedly jumping to the recorded position and moving one past
 * it.
 *
 *   Time:  O(n*sigma + total query length)
 *   Space: O(n*sigma)
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

function makeText(
    text: string,
    matched: Set<number>,
    current: number,
    query?: string,
    queryMatched = 0,
): VisualEntity[] {
    const main = makeCharacters(text, "text").map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (matched.has(index)) state = "sorted";
        else if (index === current) state = "active";
        return { ...char, state };
    });
    if (query === undefined) return main;
    const q = makeCharacters(query, "query").map((char, index) => ({
        ...char,
        state: (index < queryMatched ? "sorted" : index === queryMatched ? "comparing" : "idle") as EntityState,
    }));
    return [...main, ...q];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; queries?: unknown } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "abacab";
    const queries = Array.isArray(task.queries)
        ? task.queries.filter((q): q is string => typeof q === "string")
        : ["abc", "aab", "cab", "da"];
    const n = text.length;
    const alphabet = [...new Set(text.split(""))].sort();
    const column = new Map(alphabet.map((char, index) => [char, index]));
    const next: number[][] = Array.from({ length: n + 1 }, () => new Array(alphabet.length).fill(-1));
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeText(text, new Set(), -1),
        edges: [],
        description: `Build a next-occurrence automaton for "${text}" over the alphabet [${alphabet.join(", ")}].`,
        codeLineNumber: 0,
        layout: "text",
        meta: { text, alphabet: alphabet.join(""), table: next.map((row) => row.join(",")) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeText(text, new Set(), -1),
        edges: [],
        description: `Row ${n} is past the end of the text, so every symbol is missing there.`,
        codeLineNumber: 1,
        layout: "text",
        meta: { text, row: n, table: next.map((row) => row.join(",")) },
    };
    step += 1;

    for (let i = n - 1; i >= 0; i -= 1) {
        next[i] = [...(next[i + 1] ?? [])];
        const char = text[i] as string;
        const index = column.get(char);
        if (index !== undefined) next[i]![index] = i;
        yield {
            stepNumber: step,
            entities: makeText(text, new Set([i]), i),
            edges: [],
            description: `At position ${i} ('${char}'), copy row ${i + 1} and record that '${char}' is next seen at ${i}.`,
            codeLineNumber: 2,
            layout: "text",
            meta: { text, position: i, char, row: i, table: next.map((row) => row.join(",")) },
        };
        step += 1;
    }

    const accepted: string[] = [];
    const results: boolean[] = [];
    for (const query of queries) {
        yield {
            stepNumber: step,
            entities: makeText(text, new Set(), -1, query, 0),
            edges: [],
            description: `Query "${query}": start at position 0 and follow the links.`,
            codeLineNumber: 3,
            layout: "text",
            meta: { query, position: 0, accepted: accepted.slice() },
        };
        step += 1;

        let position = 0;
        let ok = true;
        const matched = new Set<number>();
        for (let j = 0; j < query.length; j += 1) {
            const char = query[j] as string;
            const index = column.get(char);
            const found = index === undefined ? -1 : (next[position]?.[index] ?? -1);
            if (found === -1) {
                ok = false;
                yield {
                    stepNumber: step,
                    entities: makeText(text, matched, position, query, j),
                    edges: [],
                    description: `No '${char}' at or after position ${position}, so "${query}" is not a subsequence.`,
                    codeLineNumber: 5,
                    layout: "text",
                    meta: { query, position, char, accepted: accepted.slice() },
                };
                step += 1;
                break;
            }
            matched.add(found);
            position = found + 1;
            yield {
                stepNumber: step,
                entities: makeText(text, matched, found, query, j + 1),
                edges: [],
                description: `Matched '${char}' at text position ${found}; continue from ${position}.`,
                codeLineNumber: 4,
                layout: "text",
                meta: { query, position, char, matched: [...matched].sort((a, b) => a - b), accepted: accepted.slice() },
            };
            step += 1;
        }

        if (ok) {
            accepted.push(query);
            results.push(true);
            yield {
                stepNumber: step,
                entities: makeText(text, matched, position, query, query.length),
                edges: [],
                description: `All ${query.length} character(s) of "${query}" matched, so it is a subsequence.`,
                codeLineNumber: 6,
                layout: "text",
                meta: { query, position, accepted: accepted.slice() },
            };
            step += 1;
        } else {
            results.push(false);
        }
    }

    yield {
        stepNumber: step,
        entities: makeText(text, new Set(), -1),
        edges: [],
        description: `Done: ${results.filter(Boolean).length} of ${queries.length} queries are subsequences [${accepted.join(", ")}].`,
        codeLineNumber: 7,
        layout: "text",
        meta: {
            text,
            accepted: accepted.slice(),
            results: results.map((value) => (value ? 1 : 0)),
        },
    };
}

const module: AlgorithmModule = {
    id: "subsequence-automaton",
    name: "Subsequence Automaton",
    category: "string",
    complexity: { time: "O(n*sigma + total query length)", space: "O(n*sigma)" },
    defaultInput: { text: "abacab", queries: ["abc", "aab", "cab", "da"] },
    visualType: "text",
    run,
    pseudocode: [
        "build a next-occurrence table for the text",
        "set the row after the end to all missing",
        "for i from n-1 down to 0: copy row i+1, then set entry text[i] to i",
        "for each query: start at position 0",
        "follow next-occurrence links for each query character",
        "if a link is missing, the query is not a subsequence",
        "if all characters matched, the query is a subsequence",
        "done: report the result for every query",
    ],
    education: {
        intuition:
            "To test whether q is a subsequence of text, scan text from left to right and grab each needed character at its first opportunity. The next-occurrence table precomputes that first opportunity for every position and symbol, so each query character costs a single lookup and jump instead of a rescan of the text.",
        invariants: [
            "Row i records the first occurrence of each symbol at or after position i.",
            "Rows are nondecreasing in i: moving right can only push an occurrence later or remove it.",
            "After matching j characters, the current position is one past the last matched index.",
        ],
        correctness:
            "Greedily taking the earliest occurrence of each query character is safe: if any embedding exists, the one that starts earliest leaves the most room for the rest. By induction on the query length, the automaton jump reproduces that earliest embedding, so a missing link means no embedding exists and a completed walk is a valid embedding.",
        complexityRationale:
            "There are n+1 rows of sigma entries, and each row is a copy of the next plus one assignment, so preprocessing is O(n*sigma). Each query character performs one table lookup, giving O(total query length) for all queries.",
        uses: [
            "Fast filtering in text search and database engines",
            "Embedding checks in protein and DNA motif matching",
            "Incremental validation of user input against a fixed document",
        ],
        references: [
            "Crochemore, Hancart, and Lecroq, Algorithms on Strings, Section on subsequence matching",
            "Baeza-Yates, Searching Subsequences, Theoretical Computer Science, 1991",
        ],
        workedExample:
            'For text "abacab", the query "abc" matches a at 0, b at 1, and c at 3, so it is accepted. The query "da" fails immediately because d never appears in the text.',
    },
};

export default module;
