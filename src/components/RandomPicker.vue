<script setup lang="ts">
/**
 * RandomPicker.vue – Pick a random algorithm from the catalog, the current
 * category, or the learner's bookmarks.
 *
 * The chosen id is emitted so the parent can load it through the store; this
 * component never touches another component's state. Recent picks are skipped
 * when possible via useDiscovery.
 */

import { computed, ref } from "vue";
import { storeToRefs } from "pinia";
import type { AlgorithmMeta } from "@/core/manifest";
import { useCatalog } from "@/composables/useCatalog";
import { useVisualizerStore } from "@/stores/visualizer";
import { bookmarks } from "@/composables/useLearning";
import { categoryLabel } from "@/composables/categories";
import { pickRandomAlgorithm, recentIds } from "@/composables/useDiscovery";

const emit = defineEmits<{
    pick: [id: string];
}>();

const store = useVisualizerStore();
const { algorithm } = storeToRefs(store);
const { algorithms, byId, ensureAll } = useCatalog();

type Scope = "all" | "category" | "bookmarks";

/** The scope the learner selected. */
const scope = ref<Scope>("all");

/** Category of the currently loaded algorithm, or null. */
const category = computed(() => algorithm.value?.category ?? null);

/** Scopes that have something to pick from right now. */
const scopes = computed<{ value: Scope; label: string }[]>(() => {
    const list: { value: Scope; label: string }[] = [{ value: "all", label: "Whole catalog" }];
    if (category.value) {
        list.push({ value: "category", label: `Current category: ${categoryLabel(category.value)}` });
    }
    if (bookmarks.value.length > 0) {
        list.push({ value: "bookmarks", label: `Bookmarks (${bookmarks.value.length})` });
    }
    return list;
});

/** The selected scope, downgraded to "all" when its source disappears. */
const activeScope = computed<Scope>(() =>
    scopes.value.some((option) => option.value === scope.value) ? scope.value : "all",
);

/** Keep the ref in sync with the native select. */
function onScopeChange(event: Event): void {
    scope.value = (event.target as HTMLSelectElement).value as Scope;
}

/** Emit a random id from the active scope, avoiding recent picks when possible. */
async function pick(): Promise<void> {
    await ensureAll();
    const pool: AlgorithmMeta[] =
        activeScope.value === "bookmarks"
            ? bookmarks.value
                  .map((id) => byId.value.get(id))
                  .filter((meta): meta is AlgorithmMeta => meta !== undefined)
            : algorithms.value;
    const meta = pickRandomAlgorithm(pool, {
        category: activeScope.value === "category" ? category.value : null,
        exclude: recentIds.value,
    });
    if (meta) {
        emit("pick", meta.id);
    }
}
</script>

<template>
    <div class="random-picker">
        <label class="scope-label" for="random-scope">Pick from</label>
        <select id="random-scope" class="scope-select" :value="activeScope" @change="onScopeChange">
            <option v-for="option in scopes" :key="option.value" :value="option.value">
                {{ option.label }}
            </option>
        </select>
        <button type="button" class="pick-button" @click="pick">Pick random</button>
    </div>
</template>

<style scoped>
.random-picker {
    display: flex;
    align-items: center;
    gap: var(--spacing-2);
    flex-wrap: wrap;
}

.scope-label {
    color: var(--color-text-secondary);
}

.scope-select {
    flex: 1 1 12rem;
    min-width: 0;
    padding: 6px 12px;
    font-family: var(--font-family);
    font-size: var(--font-size-base);
    color: var(--color-text-primary);
    background: var(--color-bg-canvas);
    border: var(--border-width) solid var(--state-idle-border);
    border-radius: var(--radius);
}

.scope-select:focus-visible {
    border-color: var(--state-active-border);
}

.pick-button {
    white-space: nowrap;
}
</style>
