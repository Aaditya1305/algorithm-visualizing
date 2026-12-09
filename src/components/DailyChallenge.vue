<script setup lang="ts">
/**
 * DailyChallenge.vue – The algorithm of the day, the current streak, and
 * locally earned achievements.
 *
 * The daily pick is seeded from the local calendar date, so it is stable for
 * the whole day without any network call. Starting the challenge loads the
 * algorithm through the visualizer store and records the visit locally.
 */

import { computed } from "vue";
import { storeToRefs } from "pinia";
import { useVisualizerStore } from "@/stores/visualizer";
import { categoryLabel } from "@/composables/categories";
import { useCatalog } from "@/composables/useCatalog";
import { pickAlgorithmOfTheDay, useDiscovery } from "@/composables/useDiscovery";

const store = useVisualizerStore();
const { algorithmId } = storeToRefs(store);
const { algorithms, categories } = useCatalog();
const { streak, achievements, recordVisit } = useDiscovery();

/** Total entries the catalog will hold once every shard has landed. */
const catalogSize = computed(() =>
    categories.reduce((total, category) => total + category.count, 0),
);

/** The daily pick is only meaningful over the complete catalog. */
const daily = computed(() =>
    algorithms.value.length === catalogSize.value
        ? pickAlgorithmOfTheDay(algorithms.value)
        : null,
);

/** Whether the daily algorithm is already the one loaded. */
const isLoaded = computed(() => daily.value !== null && daily.value.id === algorithmId.value);

/** Open the daily algorithm and count the visit. */
function start(): void {
    const meta = daily.value;
    if (!meta) {
        return;
    }
    recordVisit(meta.id);
    void store.loadAlgorithm(meta.id);
}
</script>

<template>
    <section class="daily-challenge panel" aria-labelledby="daily-challenge-title">
        <h2 id="daily-challenge-title" class="panel-title">Daily challenge</h2>

        <p v-if="!daily" class="empty">Loading the catalog…</p>

        <template v-else>
            <p class="daily-name">{{ daily.name }}</p>
            <p class="daily-category">{{ categoryLabel(daily.category) }}</p>
            <button type="button" class="start-button" :disabled="isLoaded" @click="start">
                {{ isLoaded ? "Loaded" : "Start challenge" }}
            </button>
        </template>

        <p class="streak">
            Current streak: <strong>{{ streak }}</strong> {{ streak === 1 ? "day" : "days" }}
        </p>

        <h3 class="section-title">Achievements</h3>
        <ul class="achievements">
            <li
                v-for="item in achievements"
                :key="item.id"
                class="achievement"
                :class="{ earned: item.earned }"
            >
                <span class="achievement-label">{{ item.label }}</span>
                <span class="achievement-state">{{ item.earned ? "Earned" : "Locked" }}</span>
            </li>
        </ul>
    </section>
</template>

<style scoped>
.daily-challenge {
    padding: var(--spacing-4);
    background: var(--color-bg-controls);
}

.panel-title {
    font-size: var(--font-size-heading);
    font-weight: 600;
    margin-bottom: var(--spacing-3);
}

.daily-name {
    font-weight: 600;
}

.daily-category {
    margin-top: var(--spacing-1);
    color: var(--color-text-secondary);
}

.start-button {
    width: 100%;
    margin-top: var(--spacing-3);
}

.start-button:disabled {
    cursor: default;
    opacity: 0.6;
}

.streak {
    margin-top: var(--spacing-3);
    padding-top: var(--spacing-3);
    border-top: var(--border-width) solid var(--color-border-panel);
}

.section-title {
    font-size: var(--font-size-base);
    margin-top: var(--spacing-4);
    margin-bottom: var(--spacing-2);
}

.achievements {
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: var(--spacing-1);
}

.achievement {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--spacing-3);
    padding: var(--spacing-2);
    border: var(--border-width) solid var(--color-border-panel);
    border-radius: var(--radius);
    color: var(--color-text-secondary);
}

.achievement.earned {
    color: var(--color-text-primary);
    border-color: var(--state-active-border);
}

.achievement-state {
    font-size: var(--font-size-base);
    color: var(--color-text-secondary);
}

.achievement.earned .achievement-state {
    color: var(--state-sorted-border);
}

.empty {
    color: var(--color-text-secondary);
}
</style>
