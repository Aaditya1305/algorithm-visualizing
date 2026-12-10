/**
 * tree-reconciliation.test.ts - Exhaustive mapping oracle, mapping validity,
 * frame shape, determinism, and termination for gene/species reconciliation.
 */

import { describe, expect, it } from "vitest";
import mod from "./tree-reconciliation";

interface ReconciliationInput {
    speciesParentMap: Record<string, string | null>;
    speciesIds: string[];
    geneParentMap: Record<string, string | null>;
    geneIds: string[];
    hostMap: Record<string, string>;
    duplicationCost: number;
    lossCost: number;
}

interface TreeSpec {
    parentMap: Record<string, string | null>;
    ids: string[];
    leaves: string[];
}

function buildChildren(parentMap: Record<string, string | null>, ids: string[]): Map<string, string[]> {
    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const [child, parent] of Object.entries(parentMap)) {
        if (parent && children.has(parent)) {
            children.get(parent)?.push(child);
        }
    }
    return children;
}

/** Independent oracle: enumerate every legal mapping of internal gene nodes. */
function bruteCost(input: ReconciliationInput): number {
    const speciesChildren = buildChildren(input.speciesParentMap, input.speciesIds);
    const geneChildren = buildChildren(input.geneParentMap, input.geneIds);
    const speciesRoot = input.speciesIds.find((id) => !input.speciesParentMap[id]) as string;
    const depth = new Map<string, number>();
    const root = input.speciesIds.find((id) => !input.speciesParentMap[id]) ?? input.speciesIds[0];
    const queue: string[] = [root as string];
    depth.set(root as string, 0);
    while (queue.length > 0) {
        const current = queue.shift() as string;
        for (const child of speciesChildren.get(current) ?? []) {
            depth.set(child, (depth.get(current) ?? 0) + 1);
            queue.push(child);
        }
    }
    const isAncestor = (a: string, b: string): boolean => {
        let cursor: string | null = b;
        while (cursor !== null) {
            if (cursor === a) {
                return true;
            }
            cursor = input.speciesParentMap[cursor] ?? null;
        }
        return false;
    };
    const distance = (a: string, b: string): number => {
        let cursor: string | null = a;
        let up = 0;
        while (cursor !== null && !isAncestor(cursor, b)) {
            cursor = input.speciesParentMap[cursor] ?? null;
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

    const geneRoot = input.geneIds.find((id) => !input.geneParentMap[id]) as string;
    const internal = input.geneIds.filter((id) => (geneChildren.get(id) ?? []).length > 0);
    let best = Infinity;
    const total = Math.pow(input.speciesIds.length, internal.length);
    for (let code = 0; code < total; code += 1) {
        const mapping = new Map<string, string>();
        for (const [leaf, host] of Object.entries(input.hostMap)) {
            mapping.set(leaf, host);
        }
        let rest = code;
        for (const gene of internal) {
            mapping.set(gene, input.speciesIds[rest % input.speciesIds.length] as string);
            rest = Math.floor(rest / input.speciesIds.length);
        }
        if (mapping.get(geneRoot) !== speciesRoot) {
            continue;
        }
        let legal = true;
        for (const [child, parent] of Object.entries(input.geneParentMap)) {
            if (parent && mapping.has(child) && mapping.has(parent)) {
                if (!isAncestor(mapping.get(parent) as string, mapping.get(child) as string)) {
                    legal = false;
                }
            }
        }
        if (!legal) {
            continue;
        }
        let duplications = 0;
        let losses = 0;
        for (const gene of internal) {
            const s = mapping.get(gene) as string;
            const kids = geneChildren.get(gene) ?? [];
            if (kids.length !== 2) {
                legal = false;
                break;
            }
            const t1 = mapping.get(kids[0] as string) as string;
            const t2 = mapping.get(kids[1] as string) as string;
            const b1 = branchOf(s, t1);
            const b2 = branchOf(s, t2);
            if (!(b1 !== null && b2 !== null && b1 !== b2 && b1 !== s && b2 !== s)) {
                duplications += 1;
            }
            losses += Math.max(0, distance(s, t1) - 1) + Math.max(0, distance(s, t2) - 1);
        }
        if (!legal) {
            continue;
        }
        best = Math.min(best, duplications * input.duplicationCost + losses * input.lossCost);
    }
    return best;
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

function randomBinaryTree(
    leafPrefix: string,
    internalPrefix: string,
    leafCount: number,
    random: () => number,
    counter: { n: number },
): TreeSpec {
    const leaves = Array.from({ length: leafCount }, (_, i) => `${leafPrefix}${i}`);
    const rec = (items: string[]): { root: string; parentMap: Record<string, string | null>; ids: string[] } => {
        if (items.length === 1) {
            return { root: items[0] as string, parentMap: {}, ids: [items[0] as string] };
        }
        const split = 1 + Math.floor(random() * (items.length - 1));
        const left = rec(items.slice(0, split));
        const right = rec(items.slice(split));
        const id = `${internalPrefix}${counter.n}`;
        counter.n += 1;
        return {
            root: id,
            parentMap: { ...left.parentMap, ...right.parentMap, [left.root]: id, [right.root]: id },
            ids: [id, ...left.ids, ...right.ids],
        };
    };
    const built = rec(leaves);
    return { parentMap: built.parentMap, ids: built.ids, leaves };
}

describe("Tree Reconciliation", () => {
    it("matches the exhaustive oracle on the default input", () => {
        const input = mod.defaultInput as ReconciliationInput;
        const frames = [...mod.run(input)];
        expect(frames[frames.length - 1]?.meta["totalCost"]).toBe(bruteCost(input));
    });

    it("matches the exhaustive oracle on random tree pairs", () => {
        const random = seeded(202604);
        for (let trial = 0; trial < 12; trial += 1) {
            const species = randomBinaryTree("sL", `sI${trial}_`, 2 + Math.floor(random() * 3), random, { n: 0 });
            const gene = randomBinaryTree("gL", `gI${trial}_`, 2 + Math.floor(random() * 3), random, { n: 0 });
            const hostMap: Record<string, string> = {};
            for (const leaf of gene.leaves) {
                hostMap[leaf] = species.ids[Math.floor(random() * species.ids.length)] as string;
            }
            const input: ReconciliationInput = {
                speciesParentMap: species.parentMap,
                speciesIds: species.ids,
                geneParentMap: gene.parentMap,
                geneIds: gene.ids,
                hostMap,
                duplicationCost: 1 + Math.floor(random() * 2),
                lossCost: 1 + Math.floor(random() * 2),
            };
            const frames = [...mod.run(input)];
            expect(frames[frames.length - 1]?.meta["totalCost"], `trial ${trial}`).toBe(bruteCost(input));
        }
    });

    it("returns a legal mapping whose events add up to the reported cost", () => {
        const input = mod.defaultInput as ReconciliationInput;
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1];
        const mapping = last?.meta["mapping"] as Record<string, string>;
        const speciesParentMap = input.speciesParentMap;
        const isAncestor = (a: string, b: string): boolean => {
            let cursor: string | null = b;
            while (cursor !== null) {
                if (cursor === a) {
                    return true;
                }
                cursor = speciesParentMap[cursor] ?? null;
            }
            return false;
        };
        for (const [leaf, host] of Object.entries(input.hostMap)) {
            expect(mapping[leaf]).toBe(host);
        }
        for (const [child, parent] of Object.entries(input.geneParentMap)) {
            if (parent) {
                expect(isAncestor(mapping[parent] as string, mapping[child] as string)).toBe(true);
            }
        }
        expect(last?.meta["totalCost"]).toBe(
            (last?.meta["duplications"] as number) * input.duplicationCost +
                (last?.meta["losses"] as number) * input.lossCost,
        );
    });

    it("every frame is well formed and every pseudocode line is used", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const usedLines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber as number).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
            usedLines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const entity of frame.entities) {
                expect(typeof entity.metadata["parentId"]).toBe("string");
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...usedLines].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
    });
});
