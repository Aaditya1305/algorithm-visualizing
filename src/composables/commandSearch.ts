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

/** Move the active result, or return undefined so other keys can edit the query. */
export function moveActiveResult(index: number, resultCount: number, key: string): number | undefined {
    const last = Math.max(0, resultCount - 1);
    switch (key) {
        case "Home": return 0;
        case "End": return last;
        case "PageUp": return Math.max(0, index - 10);
        case "PageDown": return Math.min(last, index + 10);
        case "ArrowUp": return Math.max(0, index - 1);
        case "ArrowDown": return Math.min(last, index + 1);
        default: return undefined;
    }
}
