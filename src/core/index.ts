/**
 * index.ts – The algorithm registry.
 *
 * The registry is a central lookup table that maps kebab-case algorithm ids
 * (e.g. `"bubble-sort"`) to their metadata, plus a lazy loader per module.
 * The sidebar builds its category tree from `getAllAlgorithms()`, the store
 * resolves display metadata with `getAlgorithm()`, and fetches executable
 * code on demand with `loadAlgorithmModule()`.
 *
 * Metadata lives in the GENERATED `manifest.ts` (id, name, category,
 * complexity, defaultInput, visualType) so the production bundle ships the
 * gallery shell first: each algorithm's generator code becomes its own
 * code-split chunk, fetched only when the algorithm is opened. This keeps
 * the initial download small no matter how large the library grows.
 */

import type { AlgorithmModule } from "@/types";
import { LOADERS, MANIFEST, type AlgorithmMeta } from "./manifest";

/** Full module objects already fetched, so reopening is instant. */
const moduleCache = new Map<string, AlgorithmModule>();

/**
 * Id and category indexes over the manifest.
 *
 * The sidebar, store, and quiz code look algorithms up by id on every frame
 * and filter by category constantly; a linear scan over the manifest is
 * wasteful at 3,000 entries and twice as wasteful at 6,000. Built once at
 * startup because the manifest is immutable.
 */
const byId = new Map<string, AlgorithmMeta>(MANIFEST.map((meta) => [meta.id, meta]));
const byCategory = new Map<string, AlgorithmMeta[]>();
for (const meta of MANIFEST) {
    const list = byCategory.get(meta.category) ?? [];
    list.push(meta);
    byCategory.set(meta.category, list);
}

/**
 * Look up an algorithm's metadata by its kebab-case id.
 *
 * @param id The algorithm identifier, e.g. `"bubble-sort"`.
 * @returns The matching metadata, or `null` when unknown.
 */
export function getAlgorithm(id: string): AlgorithmMeta | null {
    return byId.get(id) ?? null;
}

/**
 * @param category A category slug such as `"sorting"`.
 * @returns The metadata for every algorithm in that category.
 */
export function getCategoryAlgorithms(category: string): AlgorithmMeta[] {
    return byCategory.get(category) ?? [];
}

/**
 * @returns Metadata for every registered algorithm, in alphabetical id order.
 */
export function getAllAlgorithms(): AlgorithmMeta[] {
    return MANIFEST;
}

/**
 * Fetch an algorithm's executable module, caching it for reopen visits.
 *
 * @param id The algorithm identifier, e.g. `"bubble-sort"`.
 * @returns The full module (including `run`), or `null` when unknown.
 */
export async function loadAlgorithmModule(id: string): Promise<AlgorithmModule | null> {
    const cached = moduleCache.get(id);
    if (cached) {
        return cached;
    }
    const loader = LOADERS[id];
    if (!loader) {
        return null;
    }
    const module = (await loader()).default;
    moduleCache.set(id, module);
    return module;
}

/**
 * Warm the code chunk for an algorithm without running it.
 *
 * Called on hover or focus in the sidebar so the click that follows feels
 * instant. Failures are ignored: a prefetch must never surface an error.
 *
 * @param id The algorithm identifier.
 */
export function prefetchAlgorithm(id: string): void {
    if (moduleCache.has(id) || !LOADERS[id]) {
        return;
    }
    void loadAlgorithmModule(id).catch(() => {
        // Prefetch is best-effort; the real load reports its own failure.
    });
}
