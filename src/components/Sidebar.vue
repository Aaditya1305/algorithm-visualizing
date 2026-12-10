<script setup lang="ts">
/**
 * Sidebar.vue – The 280px left column holding search + the category tree.
 *
 * A fixed-width flex column: a header ("Algorithms"), the debounced search
 * box, the collapsible category tree, and a small footer of project links.
 * The tree automatically highlights whichever algorithm is currently loaded,
 * driven entirely by the store.
 */

import { computed, ref } from "vue";
import { useCatalog } from "@/composables/useCatalog";
import { recentIds } from "@/composables/useDiscovery";
import { readSidebarQuery, syncSidebarQuery } from "@/composables/useShare";
import { useVisualizerStore } from "@/stores/visualizer";
import CategoryTree from "./CategoryTree.vue";
import SearchBar from "./SearchBar.vue";
import RandomPicker from "./RandomPicker.vue";

const store = useVisualizerStore();
const { byId } = useCatalog();

/** The current search query, kept here so the tree can filter by it. */
const query = ref(readSidebarQuery());
const recent = computed(() =>
    recentIds.value.flatMap((id) => {
        const algorithm = byId.value.get(id);
        return algorithm ? [algorithm] : [];
    }).slice(0, 5),
);

function updateQuery(value: string): void {
    query.value = value;
    syncSidebarQuery(value);
}

const REPO_URL = "https://github.com/richie-rich90454/algorithm-visualizing";
</script>

<template>
    <aside class="sidebar">
        <h1 class="sidebar-title">Algorithms</h1>

        <!-- The search box emits an update event once the user pauses typing. -->
        <div class="sidebar-search">
            <SearchBar :initial-query="query" @update="updateQuery" />
        </div>

        <RandomPicker class="random-picker" @pick="(id: string) => store.loadAlgorithm(id)" />

        <!-- The tree re-renders whenever the query changes. -->
        <div class="sidebar-tree">
            <section v-if="recent.length" class="recent" aria-labelledby="recent-heading">
                <h2 id="recent-heading">Recently viewed</h2>
                <ul>
                    <li v-for="item in recent" :key="item.id">
                        <button type="button" @click="store.loadAlgorithm(item.id)">
                            {{ item.name }}
                        </button>
                    </li>
                </ul>
            </section>
            <CategoryTree :query="query" />
        </div>

        <footer class="sidebar-footer">
            <a :href="REPO_URL" target="_blank" rel="noopener noreferrer">GitHub</a>
            <a :href="`${REPO_URL}/stargazers`" target="_blank" rel="noopener noreferrer">Star</a>
            <a href="https://richie-rich90454.github.io/algorithm-visualizing/docs/" target="_blank" rel="noopener noreferrer">Docs</a>
            <a :href="`${REPO_URL}/issues/new/choose`" target="_blank" rel="noopener noreferrer">
                Report
            </a>
        </footer>
    </aside>
</template>

<style scoped>
.sidebar {
    width: 280px;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    height: 100%;
    background: var(--color-bg-sidebar);
    border-right: var(--border-width) solid var(--color-border-panel);
}

.sidebar-title {
    padding: var(--spacing-4) var(--spacing-4) var(--spacing-3);
    font-weight: 600;
    font-size: var(--font-size-heading);
}

.sidebar-search {
    padding: 0 var(--spacing-4) var(--spacing-3);
}

.random-picker {
    margin: 0 var(--spacing-4) var(--spacing-3);
}

.sidebar-tree {
    flex: 1;
    overflow-y: auto;
    padding: 0 var(--spacing-2) var(--spacing-4);
}

.sidebar-footer {
    flex-shrink: 0;
    display: flex;
    flex-wrap: wrap;
    gap: var(--spacing-3);
    padding: var(--spacing-2) var(--spacing-4);
    border-top: var(--border-width) solid var(--color-border-panel);
    font-size: 12px;
}

.recent {
    padding: var(--spacing-2);
}

.recent h2 {
    font-size: var(--font-size-base);
    margin-bottom: var(--spacing-1);
}

.recent ul {
    display: grid;
    gap: var(--spacing-1);
    list-style: none;
    margin: 0;
    padding: 0;
}

.recent button {
    width: 100%;
    text-align: left;
}

.sidebar-footer a {
    color: var(--color-text-secondary);
    text-decoration: none;
}

.sidebar-footer a:hover {
    color: var(--state-active-border);
    text-decoration: underline;
}
</style>
