/**
 * useCatalog.ts – Reactive view of the sharded algorithm catalog.
 *
 * The catalog loads one category at a time from `@/core`. Plain functions in
 * the core registry are synchronous but not reactive, so this composable
 * bumps a shared version ref whenever a shard lands and exposes computed
 * views that components can bind to.
 */

import { computed, ref, readonly } from "vue";
import { CATEGORY_INDEX } from "@/core/catalog";
import {
    ensureCatalog,
    getAllAlgorithms,
    isCategoryLoaded,
    loadCategory,
    onCatalogChange,
} from "@/core";

/** Incremented whenever a shard finishes loading. */
const version = ref(0);

onCatalogChange(() => {
    version.value += 1;
});

/** All loaded algorithms, sorted by id. */
const algorithms = computed(() => {
    version.value;
    return getAllAlgorithms();
});

/** Loaded algorithms indexed by id. */
const byId = computed(() => {
    version.value;
    return new Map(getAllAlgorithms().map((meta) => [meta.id, meta]));
});

/** Categories whose shard has landed. */
const loadedCategories = computed(() => {
    version.value;
    return CATEGORY_INDEX.filter((category) => isCategoryLoaded(category.id)).map(
        (category) => category.id,
    );
});

export function useCatalog() {
    /** Load every category; resolves immediately once done. */
    async function ensureAll(): Promise<void> {
        await ensureCatalog();
    }

    /** Load one category's metadata. */
    async function openCategory(id: string): Promise<void> {
        await loadCategory(id);
    }

    return {
        version: readonly(version),
        categories: CATEGORY_INDEX,
        algorithms,
        byId,
        loadedCategories,
        ensureAll,
        openCategory,
    };
}
