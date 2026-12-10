/**
 * three-way-merge.ts - Line-based three-way merge (diff3 style).
 *
 * A three-way merge combines two edited copies of the same original. Matching
 * each side against the base gives a map from base lines to side lines. A base
 * line matched in both maps is unchanged and can be copied. Between such sync
 * points the two sides disagree with the base, and the merge decides whether
 * one side changed, both changed the same way, or they conflict.
 *
 *   Time:  O(n·m) for the two LCS tables on n base and m side lines
 *   Space: O(n·m) for the tables
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(row: number, col: number, label: string, state: EntityState = "idle", value: string = label): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label: label.length > 22 ? `${label.slice(0, 21)}…` : label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function splitLines(text: string): string[] {
    return text.length === 0 ? [] : text.split("\n");
}

function same(a: string[], b: string[]): boolean {
    return a.length === b.length && a.every((line, index) => line === b[index]);
}

/** Longest common subsequence matching: base index -> side index. */
function matchMap(base: string[], side: string[]): Map<number, number> {
    const n = base.length;
    const m = side.length;
    const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i -= 1) {
        for (let j = m - 1; j >= 0; j -= 1) {
            dp[i]![j] = base[i] === side[j]
                ? (dp[i + 1]![j + 1] ?? 0) + 1
                : Math.max(dp[i + 1]![j] ?? 0, dp[i]![j + 1] ?? 0);
        }
    }
    const map = new Map<number, number>();
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
        if (base[i] === side[j]) {
            map.set(i, j);
            i += 1;
            j += 1;
        } else if ((dp[i + 1]![j] ?? 0) >= (dp[i]![j + 1] ?? 0)) {
            i += 1;
        } else {
            j += 1;
        }
    }
    return map;
}

interface Region {
    base: string[];
    ours: string[];
    theirs: string[];
    kind: "stable" | "ours" | "theirs" | "same" | "conflict";
}

/** Compute the merge regions without any visualization. */
function regions(base: string[], ours: string[], theirs: string[]): Region[] {
    const mo = matchMap(base, ours);
    const mt = matchMap(base, theirs);
    const out: Region[] = [];
    let i = 0;
    let o = 0;
    let t = 0;
    while (i < base.length || o < ours.length || t < theirs.length) {
        if (i < base.length && mo.get(i) === o && mt.get(i) === t) {
            out.push({ base: [base[i]!], ours: [ours[o]!], theirs: [theirs[t]!], kind: "stable" });
            i += 1;
            o += 1;
            t += 1;
            continue;
        }
        let k = i + 1;
        while (k < base.length && !(mo.has(k) && mt.has(k))) k += 1;
        const ko = k < base.length ? (mo.get(k) ?? ours.length) : ours.length;
        const kt = k < base.length ? (mt.get(k) ?? theirs.length) : theirs.length;
        const b = base.slice(i, k);
        const os = ours.slice(o, ko);
        const ts = theirs.slice(t, kt);
        out.push({ base: b, ours: os, theirs: ts, kind: kindOf(b, os, ts) });
        i = k;
        o = ko;
        t = kt;
    }
    return out;
}

function kindOf(base: string[], ours: string[], theirs: string[]): Region["kind"] {
    if (same(ours, base)) return "theirs";
    if (same(theirs, base)) return "ours";
    if (same(ours, theirs)) return "same";
    return "conflict";
}

function render(region: Region): string[] {
    switch (region.kind) {
        case "stable":
            return region.base;
        case "ours":
            return region.ours;
        case "theirs":
            return region.theirs;
        case "same":
            return region.ours;
        case "conflict":
            return ["<<<<<<< ours", ...region.ours, "=======", ...region.theirs, ">>>>>>> theirs"];
    }
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as {
        base?: string;
        ours?: string;
        theirs?: string;
    } | null) ?? {};
    const base = splitLines(task.base ?? "title\ncolor red\nspacer one\nsize small\nspacer two\nprice ten\nspacer three\nnote old\nfooter");
    const ours = splitLines(task.ours ?? "title\ncolor blue\nspacer one\nsize small\nspacer two\nprice twelve\nspacer three\nnote new\nfooter");
    const theirs = splitLines(task.theirs ?? "title\ncolor red\nspacer one\nsize large\nspacer two\nprice eleven\nspacer three\nnote new\nfooter");

    let step = 0;
    const merged: string[] = [];
    let conflicts = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        range: { i: number; k: number; o: number; ko: number; t: number; kt: number },
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const rowOf = (lines: string[], row: number, from: number, to: number): void => {
            lines.forEach((line, index) => {
                const state: EntityState = index < from ? "sorted" : index < to ? "comparing" : "idle";
                entities.push(cell(row, index, line === "" ? "(blank)" : line, state, line));
            });
        };
        rowOf(base, 0, range.i, range.k);
        rowOf(ours, 1, range.o, range.ko);
        rowOf(theirs, 2, range.t, range.kt);
        merged.forEach((line, index) => {
            const conflictLine = line.startsWith("<<<<<<<") || line.startsWith("=======") || line.startsWith(">>>>>>>");
            entities.push(cell(3 + index, 0, line === "" ? "(blank)" : line, conflictLine ? "error" : "sorted", line));
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { merged: merged.slice(), conflicts, baseLines: base.length, oursLines: ours.length, theirsLines: theirs.length },
        };
    };

    const all = { i: 0, k: 0, o: 0, ko: 0, t: 0, kt: 0 };
    yield frame("Read the base, ours, and theirs versions line by line.", 0, all);
    step += 1;

    const list = regions(base, ours, theirs);
    let cursor = { i: 0, o: 0, t: 0 };
    for (const region of list) {
        const n = region.base.length;
        const no = region.ours.length;
        const nt = region.theirs.length;

        if (region.kind === "stable") {
            merged.push(...region.base);
            cursor = { i: cursor.i + n, o: cursor.o + no, t: cursor.t + nt };
            yield frame(`"${region.base[0] ?? ""}" is unchanged in both sides, so copy it.`, 1, {
                i: cursor.i - n, k: cursor.i, o: cursor.o - no, ko: cursor.o, t: cursor.t - nt, kt: cursor.t,
            });
            step += 1;
            continue;
        }

        const start = { ...cursor };
        const end = { i: cursor.i + n, o: cursor.o + no, t: cursor.t + nt };
        yield frame(`Find the next sync point; the changed span starts at base line ${start.i}.`, 2, {
            i: start.i, k: end.i, o: start.o, ko: end.o, t: start.t, kt: end.t,
        });
        step += 1;
        yield frame(`Slices: base ${n}, ours ${no}, theirs ${nt} line(s).`, 3, {
            i: start.i, k: end.i, o: start.o, ko: end.o, t: start.t, kt: end.t,
        });
        step += 1;

        const line =
            region.kind === "theirs" ? 4 : region.kind === "ours" ? 5 : region.kind === "same" ? 6 : 7;
        const description =
            region.kind === "theirs"
                ? "Ours equals the base, so keep the theirs edit."
                : region.kind === "ours"
                    ? "Theirs equals the base, so keep the ours edit."
                    : region.kind === "same"
                        ? "Both sides made the same edit, so keep one copy."
                        : "Both sides changed the span differently: emit a conflict block.";
        if (region.kind === "conflict") conflicts += 1;
        merged.push(...render(region));
        cursor = end;
        yield frame(description, line, {
            i: start.i, k: end.i, o: start.o, ko: end.o, t: start.t, kt: end.t,
        });
        step += 1;
    }

    yield frame(
        `Done: ${merged.length} merged line(s), ${conflicts} conflict(s).`,
        8,
        { i: base.length, k: base.length, o: ours.length, ko: ours.length, t: theirs.length, kt: theirs.length },
    );
}

const module: AlgorithmModule = {
    id: "three-way-merge",
    name: "Three-Way Merge",
    category: "string",
    complexity: { time: "O(n·m)", space: "O(n·m)" },
    defaultInput: {
        base: "title\ncolor red\nspacer one\nsize small\nspacer two\nprice ten\nspacer three\nnote old\nfooter",
        ours: "title\ncolor blue\nspacer one\nsize small\nspacer two\nprice twelve\nspacer three\nnote new\nfooter",
        theirs: "title\ncolor red\nspacer one\nsize large\nspacer two\nprice eleven\nspacer three\nnote new\nfooter",
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read base, ours, and theirs as line arrays",
        "copy a line unchanged when both sides still match base",
        "find the next line matched in both side diffs as a sync point",
        "take the base, ours, and theirs slices before that sync point",
        "if ours equals base, keep theirs",
        "else if theirs equals base, keep ours",
        "else if ours equals theirs, keep one copy",
        "otherwise emit a conflict block with both versions",
        "return the merged lines",
    ],
    education: {
        intuition:
            "Each side is a diff against the same original, so base lines that survive in both diffs anchor the output. Everything between two anchors was touched by at least one side, and comparing the three slices decides whether only one side moved, both moved identically, or they disagree.",
        invariants: [
            "Every emitted stable line appears unchanged in base, ours, and theirs.",
            "A region between sync points contains no base line matched in both side diffs.",
            "When one side equals the base slice, the other side's slice is emitted verbatim.",
        ],
        correctness:
            "The match maps come from longest common subsequences, so each mapped pair is a genuine equality. Copying a line matched at the current indices in both maps is therefore safe. For a changed span, if ours equals base only theirs changed, and symmetrically for theirs; if the slices are equal both sides agree; otherwise no single version is consistent with both edits, so a conflict block preserves both. Advancing to the sync point keeps the indices aligned for the next region.",
        complexityRationale:
            "Two LCS tables of size (base+1)×(side+1) dominate the work, giving O(n·m) time and space per side. Walking the regions is linear in the number of lines.",
        uses: [
            "Version control merges",
            "Collaborative document editing",
            "Synchronizing configuration files",
        ],
        references: [
            "Hunt, McIlroy, and Stone, An Algorithm for Differential File Comparison, 1976",
            "Khong and Song, 'Three-Way Merge Algorithms', diff3 documentation",
        ],
        workedExample:
            "With base 'a\\nb\\nc', ours 'a\\nB\\nc', and theirs 'a\\nb\\nC', the first line is stable, the middle region is changed only by ours, and the last only by theirs, so the merge is 'a\\nB\\nC'. If both had changed b differently, that region would become a conflict block.",
    },
};

export default module;
