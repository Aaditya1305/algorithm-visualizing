/**
 * glossary.ts – Definitions of common algorithm terms.
 *
 * The glossary backs two features: GlossaryText.vue, which annotates prose
 * with inline definitions, and any future help or documentation surface that
 * needs a plain-language explanation of a term. Definitions are one sentence
 * each, written in American English, so they read cleanly inside a tooltip.
 *
 * Matching is whole-word and case-insensitive, and the longest term wins at
 * any given position ("priority queue" beats "queue"), which keeps the output
 * predictable for multi-word entries.
 */

/** One glossary entry: the display term and its one-sentence definition. */
export interface GlossaryEntry {
    /** Canonical spelling of the term, e.g. "dynamic programming". */
    term: string;
    /** One-sentence definition in American English. */
    definition: string;
}

/**
 * The glossary itself, ordered roughly from general concepts to data
 * structures and graph terminology. Keep the list sorted by theme rather than
 * alphabetically so related terms stay together when it is displayed.
 */
export const GLOSSARY: readonly GlossaryEntry[] = [
    {
        term: "algorithm",
        definition:
            "A finite sequence of well-defined steps that turns an input into a desired output.",
    },
    {
        term: "data structure",
        definition: "An arrangement of data that makes a particular set of operations efficient.",
    },
    {
        term: "time complexity",
        definition:
            "How the number of operations an algorithm performs grows as the input size grows.",
    },
    {
        term: "space complexity",
        definition: "How the memory an algorithm uses grows as the input size grows.",
    },
    {
        term: "big-O notation",
        definition:
            "Asymptotic notation describing an upper bound on growth, ignoring constants and lower-order terms.",
    },
    {
        term: "upper bound",
        definition: "A guarantee that a cost never exceeds some function of the input size.",
    },
    {
        term: "lower bound",
        definition: "A proof that no algorithm can solve a problem faster than some function.",
    },
    {
        term: "amortized",
        definition:
            "Describes a cost averaged over a sequence of operations, even when a single operation is expensive.",
    },
    {
        term: "invariant",
        definition:
            "A property that holds before and after every step of an algorithm, used to reason about correctness.",
    },
    {
        term: "optimal substructure",
        definition:
            "A property where an optimal solution is assembled from optimal solutions to smaller subproblems.",
    },
    {
        term: "overlapping subproblems",
        definition:
            "A property where the same smaller problem is solved many times, which makes caching worthwhile.",
    },
    {
        term: "dynamic programming",
        definition:
            "A technique that solves overlapping subproblems once, stores the results, and combines them.",
    },
    {
        term: "divide and conquer",
        definition:
            "A strategy that splits a problem into independent subproblems, solves them, and merges the results.",
    },
    {
        term: "memoization",
        definition:
            "Caching the results of expensive calls so a repeated subproblem is answered instantly.",
    },
    {
        term: "recursion",
        definition:
            "A technique where a function solves a problem by calling itself on smaller subproblems.",
    },
    {
        term: "base case",
        definition:
            "The smallest subproblem a recursive function handles directly without calling itself.",
    },
    {
        term: "backtracking",
        definition:
            "A search that builds candidates incrementally and abandons a branch as soon as it cannot succeed.",
    },
    {
        term: "branch and bound",
        definition:
            "A search that uses bounds to prune subtrees that cannot improve on the best solution found.",
    },
    {
        term: "greedy",
        definition:
            "An approach that makes the locally best choice at each step in the hope of a global optimum.",
    },
    {
        term: "heuristic",
        definition:
            "A rule of thumb that steers search toward promising solutions without guaranteeing optimality.",
    },
    {
        term: "admissible",
        definition:
            "Describes a search heuristic that never overestimates the remaining cost, so A* stays optimal.",
    },
    {
        term: "monotonic",
        definition:
            "Describes a quantity that never decreases (or never increases) as an algorithm progresses.",
    },
    {
        term: "pruning",
        definition: "Discarding search branches that provably cannot lead to a better solution.",
    },
    {
        term: "approximation algorithm",
        definition:
            "An algorithm that runs fast but guarantees a solution within a factor of the optimum.",
    },
    {
        term: "brute force",
        definition:
            "Exhaustively trying every candidate solution, which is correct but often slow.",
    },
    {
        term: "randomized",
        definition:
            "Describes an algorithm whose choices use randomness, analyzed by expected cost.",
    },
    {
        term: "deterministic",
        definition: "Describes an algorithm whose output is fully determined by its input.",
    },
    {
        term: "stable",
        definition:
            "Describes a sort that keeps equal elements in their original relative order.",
    },
    {
        term: "in-place",
        definition:
            "Describes an algorithm that rearranges data using only a constant amount of extra memory.",
    },
    {
        term: "pivot",
        definition:
            "The element chosen in quicksort or quickselect around which the remaining elements are partitioned.",
    },
    {
        term: "relaxation",
        definition:
            "Updating an estimated shortest-path distance when a cheaper route through an edge is found.",
    },
    {
        term: "shortest path",
        definition: "The path between two vertices whose total edge weight is minimal.",
    },
    {
        term: "spanning tree",
        definition:
            "A subset of edges that connects every vertex of a graph without forming a cycle.",
    },
    {
        term: "topological sort",
        definition:
            "A linear ordering of a directed acyclic graph in which every edge points forward.",
    },
    {
        term: "NP-hard",
        definition:
            "Describes a problem at least as hard as every problem in NP, so a polynomial-time solution is unlikely.",
    },
    {
        term: "NP-complete",
        definition: "Describes a decision problem that is both in NP and NP-hard.",
    },
    {
        term: "graph",
        definition:
            "A set of vertices connected by edges, used to model relationships and networks.",
    },
    {
        term: "directed graph",
        definition: "A graph whose edges have a direction from one vertex to another.",
    },
    {
        term: "weighted graph",
        definition: "A graph whose edges carry numeric costs, distances, or capacities.",
    },
    {
        term: "cycle",
        definition: "A path that starts and ends at the same vertex.",
    },
    {
        term: "tree",
        definition:
            "A connected acyclic graph in which any two vertices are joined by exactly one path.",
    },
    {
        term: "adjacency list",
        definition: "A graph representation that stores, for each vertex, the list of its neighbors.",
    },
    {
        term: "breadth-first search",
        definition: "A traversal that explores vertices level by level using a queue.",
    },
    {
        term: "depth-first search",
        definition:
            "A traversal that follows one branch as far as possible before backtracking.",
    },
    {
        term: "binary search",
        definition:
            "Finding a target in a sorted array by repeatedly halving the search interval.",
    },
    {
        term: "merge sort",
        definition:
            "A stable divide-and-conquer sort that splits the array, sorts each half, and merges them.",
    },
    {
        term: "quicksort",
        definition:
            "A divide-and-conquer sort that partitions around a pivot and recurses on each side.",
    },
    {
        term: "hash table",
        definition:
            "A structure that maps keys to values using a hash function for near-constant-time lookup.",
    },
    {
        term: "hashing",
        definition:
            "Mapping data of arbitrary size to fixed-size values for fast comparison and lookup.",
    },
    {
        term: "priority queue",
        definition:
            "An abstract data type that always returns the element with the highest or lowest priority.",
    },
    {
        term: "heap",
        definition:
            "A complete binary tree kept in an array that maintains a parent ordering for fast min or max access.",
    },
    {
        term: "stack",
        definition: "A last-in, first-out structure where the most recently added item leaves first.",
    },
    {
        term: "queue",
        definition: "A first-in, first-out structure where the oldest item leaves first.",
    },
    {
        term: "union-find",
        definition:
            "A structure that tracks disjoint sets and supports near-constant-time merge and membership queries.",
    },
    {
        term: "trie",
        definition:
            "A tree keyed by characters along its paths, used for fast prefix search and autocomplete.",
    },
    {
        term: "sliding window",
        definition:
            "A technique that maintains a moving subarray so work is reused between overlapping ranges.",
    },
    {
        term: "two pointers",
        definition:
            "A technique that walks two indices through a sequence to avoid a nested loop.",
    },
];

/** Lookup from lowercased term to its definition. */
const DEFINITIONS = new Map<string, string>(
    GLOSSARY.map((entry) => [entry.term.toLowerCase(), entry.definition]),
);

/**
 * A piece of an annotated string: either plain text or a recognized term with
 * its definition attached. Keeping this a discriminated union means the
 * renderer can switch on `kind` and stay fully type-safe.
 */
export type GlossarySegment =
    | { kind: "text"; text: string }
    | { kind: "term"; text: string; definition: string };

/** Characters that count as part of a word for boundary checks. */
const WORD_CHARACTER = /[A-Za-z0-9_]/;

/** Escape a literal string so it can be embedded in a regular expression. */
function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * One alternation of every term, longest first so multi-word entries win over
 * their prefixes. The `g` flag lets `matchAll` walk the whole string.
 */
const TERM_PATTERN = new RegExp(
    [...GLOSSARY]
        .sort((a, b) => b.term.length - a.term.length)
        .map((entry) => escapeRegExp(entry.term))
        .join("|"),
    "gi",
);

/**
 * Split a string into plain-text and glossary-term segments.
 *
 * Matching is case-insensitive and whole-word: a term only counts when the
 * characters on either side are not letters, digits, or underscores, so
 * "heap" is recognized in "a heap of items" but not inside "heaps". The
 * original casing of each match is preserved in the returned segment.
 *
 * @param text The prose to annotate.
 * @returns The ordered segments; joining their `text` reproduces the input.
 */
export function annotateGlossary(text: string): GlossarySegment[] {
    const segments: GlossarySegment[] = [];
    if (text === "") {
        return segments;
    }

    let cursor = 0;
    for (const match of text.matchAll(TERM_PATTERN)) {
        const matched = match[0];
        const start = match.index ?? 0;
        const end = start + matched.length;
        const before = start > 0 ? text[start - 1] : "";
        const after = end < text.length ? text[end] : "";

        // Reject matches that are only part of a longer word.
        if (
            (before !== "" && WORD_CHARACTER.test(before)) ||
            (after !== "" && WORD_CHARACTER.test(after))
        ) {
            continue;
        }

        const definition = DEFINITIONS.get(matched.toLowerCase());
        if (definition === undefined) {
            continue;
        }

        if (start > cursor) {
            segments.push({ kind: "text", text: text.slice(cursor, start) });
        }
        segments.push({ kind: "term", text: matched, definition });
        cursor = end;
    }

    if (cursor < text.length) {
        segments.push({ kind: "text", text: text.slice(cursor) });
    }
    return segments;
}
