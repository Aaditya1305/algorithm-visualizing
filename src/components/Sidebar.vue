<script setup lang="ts">
/**
 * Sidebar.vue – The 280px left column holding search + the category tree.
 *
 * A fixed-width flex column: a header ("Algorithms"), the debounced search
 * box, the collapsible category tree, and a small footer of project links.
 * The tree automatically highlights whichever algorithm is currently loaded,
 * driven entirely by the store.
 */

import { ref } from "vue";
import { getAllAlgorithms } from "@/core";
import { useVisualizerStore } from "@/stores/visualizer";
import CategoryTree from "./CategoryTree.vue";
import SearchBar from "./SearchBar.vue";

const store = useVisualizerStore();

/** The current search query, kept here so the tree can filter by it. */
const query = ref("");

const REPO_URL = "https://github.com/richie-rich90454/algorithm-visualizing";

/** Open a random algorithm so exploration never dead-ends. */
function openRandom(): void {
    const all = getAllAlgorithms();
    if (all.length === 0) {
        return;
    }
    let index = Math.floor(Math.random() * all.length);
    if (typeof crypto !== "undefined" && crypto.getRandomValues) {
        const buffer = new Uint32Array(1);
        crypto.getRandomValues(buffer);
        index = buffer[0]! % all.length;
    }
    const meta = all[index];
    if (meta) {
        void store.loadAlgorithm(meta.id);
    }
}
</script>

<template>
    <aside class="sidebar">
        <h1 class="sidebar-title">Algorithms</h1>

        <!-- The search box emits an update event once the user pauses typing. -->
        <div class="sidebar-search">
            <SearchBar @update="(value: string) => (query = value)" />
        </div>

        <button type="button" class="random-button" @click="openRandom">
            Surprise me
        </button>

        <!-- The tree re-renders whenever the query changes. -->
        <div class="sidebar-tree">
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

.random-button {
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

.sidebar-footer a {
    color: var(--color-text-secondary);
    text-decoration: none;
}

.sidebar-footer a:hover {
    color: var(--state-active-border);
    text-decoration: underline;
}
</style>
