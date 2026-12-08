/**
 * commandSearch.ts – Pure filtering for the command palette.
 *
 * Kept separate from the component so the matching rules can be unit-tested
 * without a DOM: an algorithm matches when the query appears in its name, its
 * id, or its human-readable category label.
 */

import type { AlgorithmMeta } from "@/core/manifest";

/**
 * @param all Every algorithm in the manifest.
 * @param query Raw query text; case is ignored.
 * @param limit Maximum number of results to return.
 * @param label Maps a category slug to its display label.
 * @returns Matching algorithms, capped at `limit`.
 */
export function filterAlgorithms(
    all: AlgorithmMeta[],
    query: string,
    limit = 50,
    label: (category: AlgorithmMeta["category"]) => string = (category) => category,
): AlgorithmMeta[] {
    const q = query.trim().toLowerCase();
    if (!q) {
        return all.slice(0, limit);
    }
    return all
        .filter(
            (meta) =>
                meta.name.toLowerCase().includes(q) ||
                meta.id.includes(q) ||
                label(meta.category).toLowerCase().includes(q),
        )
        .slice(0, limit);
}
