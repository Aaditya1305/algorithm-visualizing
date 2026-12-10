/**
 * tree-reconciliation.ts - Gene and Species Tree Reconciliation
 *
 * A gene tree is reconciled with a species tree by mapping every gene node to
 * a species node: leaves are fixed to their host, and a child may only map
 * inside its parent's species subtree. The dynamic program minimizes
 * duplication and loss costs, then reconstructs the cheapest mapping.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface ReconciliationInput {
    speciesParentMap?: Record<string, string | null>;
    speciesIds?: string[];
    geneParentMap?: Record<string, string | null>;
    geneIds?: string[];
    hostMap?: Record<string, string>;
    duplicationCost?: number;
    lossCost?: number;
}

interface Children {
    map: Map<string, string[]>;
}

function buildChildren(parentMap: Map<string, string | null>, ids: string[]): Children {
    const map = new Map<string, string[]>();
    for (const id of ids) {
        map.set(id, []);
    }
    for (const [child, parent] of parentMap) {
        if (parent && map.has(parent)) {
            map.get(parent)?.push(child);
        }
    }
    return { map };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ReconciliationInput | null) ?? {};
    const speciesParentMap = new Map<string, string | null>(
        Object.entries(
            task.speciesParentMap ?? { S1: "S0", S2: "S0", S3: "S1", S4: "S1" },
        ),
    );
    const speciesIds = task.speciesIds ?? ["S0", "S1", "S2", "S3", "S4"];
    const geneParentMap = new Map<string, string | null>(
        Object.entries(task.geneParentMap ?? { G1: "G0", G2: "G0", G3: "G1", G4: "G1" }),
    );
    const geneIds = task.geneIds ?? ["G0", "G1", "G2", "G3", "G4"];
    const hostMap: Record<string, string> = task.hostMap ?? { G2: "S3", G3: "S3", G4: "S4" };
    const duplicationCost = Math.max(0, task.duplicationCost ?? 1);
    const lossCost = Math.max(0, task.lossCost ?? 1);

    const speciesChildren = buildChildren(speciesParentMap, speciesIds).map;
    const geneChildren = buildChildren(geneParentMap, geneIds).map;
    const speciesRoot = speciesIds.find((id) => !speciesParentMap.get(id)) ?? speciesIds[0] ?? "";
    const geneRoot = geneIds.find((id) => !geneParentMap.get(id)) ?? geneIds[0] ?? "";

    const speciesOrder: string[] = [];
    const depth = new Map<string, number>();
    const walkSpecies = (id: string, d: number): void => {
        speciesOrder.push(id);
        depth.set(id, d);
        for (const child of speciesChildren.get(id) ?? []) {
            walkSpecies(child, d + 1);
        }
    };
    if (speciesRoot !== "") {
        walkSpecies(speciesRoot, 0);
    }
    for (const id of speciesIds) {
        if (!speciesOrder.includes(id)) {
            walkSpecies(id, 0);
        }
    }
    const preorder = new Map<string, number>();
    speciesOrder.forEach((id, index) => preorder.set(id, index));

    const isAncestor = (a: string, b: string): boolean => {
        let cursor: string | null = b;
        while (cursor !== null) {
            if (cursor === a) {
                return true;
            }
            cursor = speciesParentMap.get(cursor) ?? null;
        }
        return false;
    };
    const distance = (a: string, b: string): number => {
        let cursor: string | null = a;
        let up = 0;
        while (cursor !== null && !isAncestor(cursor, b)) {
            cursor = speciesParentMap.get(cursor) ?? null;
            up += 1;
        }
        return cursor === null ? Infinity : up + (depth.get(b) ?? 0) - (depth.get(cursor) ?? 0);
    };
    const branchOf = (s: string, t: string): string | null => {
        for (const child of speciesChildren.get(s) ?? []) {
            if (isAncestor(child, t)) {
                return child;
            }
        }
        return t === s ? s : null;
    };
    const speciation = (s: string, t1: string, t2: string): boolean => {
        const b1 = branchOf(s, t1);
        const b2 = branchOf(s, t2);
        return b1 !== null && b2 !== null && b1 !== b2 && b1 !== s && b2 !== s;
    };

    const geneOrder: string[] = [];
    const walkGene = (id: string): void => {
        geneOrder.push(id);
        for (const child of geneChildren.get(id) ?? []) {
            walkGene(child);
        }
    };
    if (geneRoot !== "") {
        walkGene(geneRoot);
    }
    for (const id of geneIds) {
        if (!geneOrder.includes(id)) {
            walkGene(id);
        }
    }
    const genePostorder = [...geneOrder].reverse();

    const dp = new Map<string, Map<string, number>>();
    const choice = new Map<string, Map<string, [string, string] | null>>();

    const nodes = makeTreeNodes(speciesParentMap, speciesIds);
    const edges = makeTreeEdges(speciesParentMap, speciesIds);

    let step = 0;
    const emit = (
        states: Record<string, EntityState>,
        description: string,
        codeLineNumber: number,
        labels?: Map<string, string>,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => {
                const id = node.id.replace("node-", "");
                return {
                    ...node,
                    label: labels?.get(id) ?? id,
                    state: states[id] ?? "idle",
                };
            }),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
        step += 1;
        return frame;
    };

    const allStates = (state: EntityState): Record<string, EntityState> => {
        const result: Record<string, EntityState> = {};
        for (const id of speciesIds) {
            result[id] = state;
        }
        return result;
    };

    if (speciesIds.length === 0 || geneIds.length === 0) {
        yield emit({}, "Empty gene or species tree - reconciliation cost is 0.", 0, undefined, {
            totalCost: 0,
        });
        return;
    }

    yield emit({}, `Root the species tree at ${speciesRoot} and the gene tree at ${geneRoot}.`, 0, undefined, {
        speciesRoot,
        geneRoot,
    });

    const hostStates: Record<string, EntityState> = {};
    for (const id of speciesIds) {
        hostStates[id] = Object.values(hostMap).includes(id) ? "comparing" : "idle";
    }
    yield emit(hostStates, `Gene leaves are fixed to hosts: ${Object.entries(hostMap).map(([g, s]) => `${g}->${s}`).join(", ")}.`, 0, undefined, {
        hosts: hostMap,
    });

    for (const gene of genePostorder) {
        const kids = geneChildren.get(gene) ?? [];
        yield emit({}, `Process gene node ${gene} in postorder.`, 1, undefined, { gene });
        const row = new Map<string, number>();
        const rowChoice = new Map<string, [string, string] | null>();
        if (kids.length === 0) {
            const host = hostMap[gene];
            for (const s of speciesIds) {
                row.set(s, s === host ? 0 : Infinity);
            }
        } else {
            const [c1, c2] = kids;
            const row1 = dp.get(c1 as string) ?? new Map<string, number>();
            const row2 = dp.get(c2 as string) ?? new Map<string, number>();
            for (const s of speciesOrder) {
                let best = Infinity;
                let bestPair: [string, string] | null = null;
                for (const t1 of speciesIds) {
                    if (!isAncestor(s, t1) || !Number.isFinite(row1.get(t1) ?? Infinity)) {
                        continue;
                    }
                    for (const t2 of speciesIds) {
                        if (!isAncestor(s, t2) || !Number.isFinite(row2.get(t2) ?? Infinity)) {
                            continue;
                        }
                        const dup = speciation(s, t1, t2) ? 0 : duplicationCost;
                        const losses =
                            Math.max(0, distance(s, t1) - 1) + Math.max(0, distance(s, t2) - 1);
                        const cost =
                            (row1.get(t1) as number) +
                            (row2.get(t2) as number) +
                            dup +
                            losses * lossCost;
                        if (
                            cost < best ||
                            (cost === best &&
                                bestPair !== null &&
                                (preorder.get(t1) ?? 0) + (preorder.get(t2) ?? 0) <
                                    (preorder.get(bestPair[0]) ?? 0) + (preorder.get(bestPair[1]) ?? 0))
                        ) {
                            best = cost;
                            bestPair = [t1, t2];
                        }
                    }
                }
                row.set(s, best);
                rowChoice.set(s, bestPair);
                if (Number.isFinite(best)) {
                    const states: Record<string, EntityState> = {};
                    for (const id of speciesIds) {
                        states[id] = id === s ? "active" : Number.isFinite(row.get(id) ?? Infinity) ? "visited" : "idle";
                    }
                    const labels = new Map<string, string>();
                    for (const id of speciesIds) {
                        const value = row.get(id);
                        labels.set(id, `${id}:${value === undefined || !Number.isFinite(value) ? "inf" : value}`);
                    }
                    yield emit(
                        states,
                        `At species ${s}, target ${bestPair?.[0]} and ${bestPair?.[1]} cost ${best}.`,
                        2,
                        labels,
                        { gene, species: s, best, dup: speciation(s, bestPair?.[0] ?? s, bestPair?.[1] ?? s) ? 0 : duplicationCost },
                    );
                }
            }
        }
        dp.set(gene, row);
        choice.set(gene, rowChoice);
        const finite = speciesIds.filter((s) => Number.isFinite(row.get(s) ?? Infinity));
        const summaryStates: Record<string, EntityState> = {};
        for (const id of speciesIds) {
            summaryStates[id] = finite.includes(id) ? "visited" : "idle";
        }
        const summaryLabels = new Map<string, string>();
        for (const id of speciesIds) {
            const value = row.get(id);
            summaryLabels.set(id, `${id}:${value === undefined || !Number.isFinite(value) ? "inf" : value}`);
        }
        yield emit(
            summaryStates,
            `${gene}: keep the cheapest pair per species; best is ${finite.map((s) => `${s}=${row.get(s)}`).join(", ") || "none"}.`,
            3,
            summaryLabels,
            { gene, row: Object.fromEntries(row) },
        );
    }

    const rootRow = dp.get(geneRoot) ?? new Map<string, number>();
    const rootCost = rootRow.get(speciesRoot) ?? Infinity;
    const rootLabels = new Map<string, string>();
    for (const id of speciesIds) {
        const value = rootRow.get(id);
        rootLabels.set(id, `${id}:${value === undefined || !Number.isFinite(value) ? "inf" : value}`);
    }
    yield emit(allStates("comparing"), `The gene root must sit at the species root: best cost ${rootCost}.`, 4, rootLabels, {
        rootCost,
    });

    const mapping = new Map<string, string>();
    const assign = (gene: string, species: string): void => {
        mapping.set(gene, species);
        const pair = choice.get(gene)?.get(species);
        const kids = geneChildren.get(gene) ?? [];
        if (pair && kids.length === 2) {
            assign(kids[0] as string, pair[0]);
            assign(kids[1] as string, pair[1]);
        }
    };
    assign(geneRoot, speciesRoot);
    for (const gene of geneIds) {
        if (!mapping.has(gene) && hostMap[gene]) {
            mapping.set(gene, hostMap[gene] as string);
        }
    }

    let duplications = 0;
    let losses = 0;
    for (const gene of geneIds) {
        const s = mapping.get(gene);
        const kids = geneChildren.get(gene) ?? [];
        if (s === undefined || kids.length !== 2) {
            continue;
        }
        const t1 = mapping.get(kids[0] as string) ?? s;
        const t2 = mapping.get(kids[1] as string) ?? s;
        if (!speciation(s, t1, t2)) {
            duplications += 1;
        }
        losses += Math.max(0, distance(s, t1) - 1) + Math.max(0, distance(s, t2) - 1);
    }
    const totalCost = duplications * duplicationCost + losses * lossCost;

    const finalLabels = new Map<string, string>();
    for (const id of speciesIds) {
        const genes = [...mapping.entries()].filter(([, s]) => s === id).map(([g]) => g);
        finalLabels.set(id, genes.length > 0 ? `${id}{${genes.join(",")}}` : id);
    }
    yield emit(allStates("sorted"), `Mapping complete: ${[...mapping.entries()].map(([g, s]) => `${g}->${s}`).join(", ")}; ${duplications} duplication(s), ${losses} loss(es), cost ${totalCost}.`, 5, finalLabels, {
        mapping: Object.fromEntries(mapping),
        duplications,
        losses,
        totalCost,
    });
}

const module: AlgorithmModule = {
    id: "tree-reconciliation",
    name: "Tree Reconciliation",
    category: "tree",
    complexity: { time: "O(|G| * |S|^2)", space: "O(|G| * |S|)" },
    defaultInput: {
        speciesParentMap: { S1: "S0", S2: "S0", S3: "S1", S4: "S1" },
        speciesIds: ["S0", "S1", "S2", "S3", "S4"],
        geneParentMap: { G1: "G0", G2: "G0", G3: "G1", G4: "G1" },
        geneIds: ["G0", "G1", "G2", "G3", "G4"],
        hostMap: { G2: "S3", G3: "S3", G4: "S4" },
        duplicationCost: 1,
        lossCost: 1,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root both trees and map gene leaves to hosts",
        "process gene nodes in postorder",
        "for each species, try every pair of child targets below it",
        "charge duplication and loss, keeping the cheapest pair",
        "keep the best root placement over all species",
        "reconstruct the mapping and count events",
    ],
    education: {
        intuition:
            "Reconciliation explains a gene tree inside a species tree. Speciation copies the species split, a duplication leaves two gene lineages in one species, and a lineage that skips a species costs a loss. The dynamic program tries every allowed species target for each gene node and keeps the cheapest assignment.",
        invariants: [
            "A gene leaf maps exactly to its host species.",
            "A gene child maps inside the species subtree of its parent.",
            "A gene node is a speciation only when its two children enter different species branches.",
        ],
        correctness:
            "For a fixed species s assigned to gene node g, the two child subtrees are independent once their targets t1 and t2 are chosen. The recurrence enumerates every pair of targets inside s, charges the duplication cost unless the pair uses two distinct species branches, charges one loss per skipped species edge, and adds the child optima. By induction in postorder each row is optimal. Reconstructing from the root follows the stored argmin, so the reported mapping attains the optimum.",
        complexityRationale:
            "There are |G| gene nodes and |S| species nodes. For each pair the recurrence tries |S| squared target pairs, so time is O(|G| * |S|^2). The DP table stores one number per pair, giving O(|G| * |S|) space.",
        uses: [
            "Studying gene duplication and loss in comparative genomics",
            "Host-parasite and biogeographic history reconstruction",
            "Validating species trees against gene family trees",
        ],
        references: [
            "Goodman, Czelusniak, Moore, Romero-Herrera, and Matsuda, Fitting the Gene Lineage into its Species Lineage, Systematic Zoology, 1979",
            "Bansal, Alm, and Kellis, Efficient Algorithms for the Reconciliation Problem with Gene Duplication, Horizontal Transfer and Loss, Bioinformatics, 2012",
        ],
        workedExample:
            "With hosts G2 at S3, G3 at S3, and G4 at S4, gene node G1 reconciles its children at S3 and S4 to species S1 with a speciation and no loss. Gene node G0 sees G1 at S1 and G2 at S3; both lie under S1, so G0 is a duplication when it maps to S0, and the skipped edge S1 to S3 adds one loss.",
    },
};

export default module;
