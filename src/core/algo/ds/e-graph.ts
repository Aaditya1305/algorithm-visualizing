/**
 * e-graph.ts - E-Graph (Equality Saturation)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An e-graph compactly represents many equivalent expressions at once. It
 * combines a union-find over equivalence classes with a hash-consed table of
 * e-nodes, each an operator applied to child classes. When two classes are
 * merged, any e-nodes that become identical are merged too, and that can
 * cascade: this is congruence closure. The result is a partition of all terms
 * into classes that are provably equal.
 *
 * E-graphs are the core of equality-saturation compilers and of modern
 * rewrite-based optimizers.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Merge + rebuild:  O(n²) here per closure round, near-linear with indexing
 *   Space:            O(n) classes and e-nodes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each class is a node labeled with its member terms.
 *   - E-nodes are directed edges from a parent class to a child class.
 *   - The class just merged is YELLOW (comparing); settled classes are GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Merging is monotone: classes only ever grow.
 *   - Two e-nodes with the same operator and equal children must be equal.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Term = string | { op: string; args: Term[] };

function parseTerm(raw: unknown): Term {
    if (typeof raw === "string") return raw;
    if (Array.isArray(raw) && raw.length > 0 && typeof raw[0] === "string") {
        return { op: raw[0], args: raw.slice(1).map(parseTerm) };
    }
    return "?";
}

function renderTerm(term: Term): string {
    return typeof term === "string" ? term : `${term.op}(${term.args.map(renderTerm).join(",")})`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { terms?: unknown[]; merges?: unknown[] } | null) ?? {};
    const rawTerms =
        Array.isArray(task.terms) && task.terms.length > 0
            ? task.terms
            : ["a", "b", "c", ["f", "a"], ["f", "b"], ["g", "a"], ["g", "b"], ["h", ["f", "a"]]];
    const terms = rawTerms.slice(0, 12).map(parseTerm);
    const merges: Array<[string, string]> = Array.isArray(task.merges)
        ? task.merges
              .filter((p): p is [string, string] => Array.isArray(p) && p.length >= 2 && typeof p[0] === "string" && typeof p[1] === "string")
              .slice(0, 6)
        : [["a", "b"]];

    const parent: number[] = [];
    const enodes: Array<{ op: string; children: number[]; cls: number }> = [];
    const hashcons = new Map<string, number>();
    const termClass = new Map<string, number>();
    let step = 0;
    let mergeCount = 0;
    let rounds = 0;

    const find = (value: number): number => {
        let x = value;
        while ((parent[x] ?? x) !== x) x = parent[x] ?? x;
        return x;
    };

    const union = (a: number, b: number): boolean => {
        const ra = find(a);
        const rb = find(b);
        if (ra === rb) return false;
        if (ra < rb) parent[rb] = ra;
        else parent[ra] = rb;
        return true;
    };

    const signature = (op: string, children: number[]): string =>
        `${op}(${children.map(find).join(",")})`;

    const addTerm = (term: Term): number => {
        if (typeof term === "string") {
            const existing = termClass.get(term);
            if (existing !== undefined) return find(existing);
            const id = parent.length;
            parent.push(id);
            termClass.set(term, id);
            return id;
        }
        const kids = term.args.map(addTerm);
        const sig = signature(term.op, kids);
        const hit = hashcons.get(sig);
        if (hit !== undefined) return find(hit);
        const id = parent.length;
        parent.push(id);
        enodes.push({ op: term.op, children: kids, cls: id });
        hashcons.set(sig, id);
        termClass.set(renderTerm(term), id);
        return id;
    };

    for (const term of terms) addTerm(term);

    const grouped = (): Map<number, string[]> => {
        const map = new Map<number, string[]>();
        for (const [term, id] of termClass) {
            const rep = find(id);
            const list = map.get(rep);
            if (list) list.push(term);
            else map.set(rep, [term]);
        }
        return map;
    };

    const blocks = (): string[] => {
        const groups = grouped();
        return [...groups.values()]
            .map((members) => [...members].sort().join(","))
            .sort((a, b) => a.localeCompare(b));
    };

    const entities = (active: number | null): VisualEntity[] => {
        const groups = grouped();
        return [...groups.keys()]
            .sort((a, b) => a - b)
            .map((rep) => {
                const members = [...(groups.get(rep) ?? [])].sort();
                return {
                    id: `class-${rep}`,
                    type: "node" as const,
                    label: `{${members.join(",")}}`,
                    value: rep,
                    state: active === rep ? ("comparing" as const) : ("sorted" as const),
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { class: rep, size: members.length },
                };
            });
    };

    const edgeList = (): VisualEdge[] => {
        const out: VisualEdge[] = [];
        enodes.forEach((enode, index) => {
            enode.children.forEach((child, position) => {
                out.push({
                    id: `enode-${index}-${position}`,
                    sourceId: `class-${find(enode.cls)}`,
                    targetId: `class-${find(child)}`,
                    label: enode.op,
                    state: "idle",
                    directed: true,
                });
            });
        });
        return out;
    };

    const frame = (
        description: string,
        line: number,
        phase: string,
        active: number | null,
    ): VisualFrame => ({
        stepNumber: step,
        entities: entities(active),
        edges: edgeList(),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: { classes: blocks(), merges: mergeCount, rounds, phase },
    });

    yield frame(
        `Hash-consed ${terms.length} terms into ${parent.length} classes.`,
        0,
        "init",
        null,
    );
    step += 1;

    yield frame(
        `Merge queue: ${merges.map(([a, b]) => `(${a} = ${b})`).join(", ")}.`,
        1,
        "queue",
        null,
    );
    step += 1;

    for (const [left, right] of merges) {
        const ca = termClass.get(left);
        const cb = termClass.get(right);
        if (ca === undefined || cb === undefined) continue;
        union(ca, cb);
        mergeCount += 1;
        const active = find(ca);
        yield frame(`Union the classes of ${left} and ${right}.`, 2, "union", active);
        step += 1;

        let changed = true;
        while (changed) {
            rounds += 1;
            changed = false;
            yield frame(`Rebuild: recompute every e-node signature with class representatives.`, 3, "rebuild", active);
            step += 1;

            const seen = new Map<string, number>();
            for (const enode of enodes) {
                const sig = signature(enode.op, enode.children);
                const rep = find(enode.cls);
                const previous = seen.get(sig);
                if (previous === undefined) {
                    seen.set(sig, rep);
                } else if (find(previous) !== rep) {
                    union(previous, rep);
                    changed = true;
                    mergeCount += 1;
                    yield frame(
                        `Congruent e-nodes ${sig} force another merge of two classes.`,
                        4,
                        "congruence",
                        find(rep),
                    );
                    step += 1;
                }
            }

            yield frame(
                `Round ${rounds} finished: ${changed ? "collisions remain, repeat" : "no collisions remain"}.`,
                5,
                "check",
                active,
            );
            step += 1;
        }
    }

    yield frame(
        `Done: ${blocks().length} equivalence classes after ${mergeCount} merges.`,
        6,
        "done",
        null,
    );
}

/** The e-graph module, registered with the engine. */
const module: AlgorithmModule = {
    id: "e-graph",
    name: "E-Graph (Equality Saturation)",
    category: "data-structures",
    complexity: { time: "O(n²) closure", space: "O(n)" },
    defaultInput: {
        terms: ["a", "b", "c", ["f", "a"], ["f", "b"], ["g", "a"], ["g", "b"], ["h", ["f", "a"]]],
        merges: [["a", "b"]],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "create a class for every distinct term and hash-cons composite terms",
        "record the terms to be merged as equivalent",
        "for each pair (a, b) to merge: union their classes",
        "rebuild signatures of all e-nodes using class representatives",
        "whenever two e-nodes share a signature, merge their classes",
        "repeat the rebuild until no new merges occur",
        "done: each class is an equivalence class of congruent terms",
    ],
    education: {
        intuition:
            "Instead of choosing one representative expression, an e-graph keeps every equivalent form alive. Classes hold terms known to be equal, and e-nodes record how operators combine classes. Merging two classes can make previously different e-nodes identical, which forces more merges, so the structure saturates all consequences of the equalities it is given.",
        invariants: [
            "All terms in one class are equal by the recorded merges and congruence.",
            "Two e-nodes with the same operator and equal child classes belong to one class.",
            "Classes only grow: a merge never splits a class.",
        ],
        correctness:
            "Union-find maintains that merged terms are equal. Congruence is the rule that equal arguments give equal results, so if two e-nodes agree on operator and on the classes of all children they must be equal, and merging them is sound. Repeating until no signature repeats reaches a fixed point: at that point every consequence of the initial equalities has been applied, so each class contains exactly terms provably equal in the congruence closure.",
        complexityRationale:
            "Each merge can trigger a full scan of the e-nodes, and the number of merges is at most the number of classes, giving the O(n²) bound of this straightforward rebuild. Hash-consing and worklists reduce it to near-linear in practice. The parent array, e-node table, and hash table each hold O(n) entries.",
        uses: [
            "Equality-saturation compilers such as egg",
            "Congruence closure in SMT solvers",
            "Optimizing tensor and database query plans",
        ],
        references: [
            "Nelson and Oppen, Fast Decision Procedures Based on Congruence Closure, JACM 1980",
            "Willsey et al., egg: Fast and Extensible Equality Saturation, POPL 2021",
        ],
        workedExample:
            "Given a = b, plus terms f(a), f(b), g(a), g(b), the direct merge puts a and b in one class. Rebuilding sees f(a) and f(b) now share the signature f(class), so they merge; the same happens for g. A later merge of f(a) with c would then pull c into the f class and trigger further congruence.",
    },
};

export default module;
