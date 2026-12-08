<script setup lang="ts">
/**
 * WhyThisStep.vue – A plain-language explanation of the current frame.
 *
 * Given the current frame, the frame before it, and the module's pseudocode,
 * this panel answers three questions at a glance: what just happened (the
 * frame caption), which pseudocode line drove it (the highlighted line), and
 * what visibly changed (entity states that differ from the previous frame).
 *
 * It is purely read-only: the frames arrive as props from the parent, so the
 * component never touches the store and is trivial to test in isolation.
 */

import { computed } from "vue";
import type { EntityState, VisualFrame } from "@/types";

const props = defineProps<{
    /** The frame currently on screen, or null when nothing is loaded. */
    currentFrame: VisualFrame | null;
    /** The frame shown one step earlier, or null at the start of a run. */
    previousFrame: VisualFrame | null;
    /** The loaded module's pseudocode lines, indexed by `codeLineNumber`. */
    pseudocode: string[];
}>();

/** A state marker that also covers entities appearing or disappearing. */
type ChangeMark = EntityState | "new" | "removed";

/** One entity whose visual state changed between the two frames. */
interface EntityChange {
    /** Stable entity id, e.g. "bar-3". */
    id: string;
    /** State before the step, or "new" if the entity just appeared. */
    from: ChangeMark;
    /** State after the step, or "removed" if the entity disappeared. */
    to: ChangeMark;
}

/** Cap the table so a frame with hundreds of entities cannot flood the panel. */
const MAX_CHANGES = 60;

/** The caption for the current frame, with a calm fallback when it is empty. */
const description = computed(() => {
    const text = props.currentFrame?.description.trim();
    return text && text.length > 0 ? text : "This step has no description.";
});

/** The pseudocode line the current frame points at, if any. */
const highlightedLine = computed<{ number: number; text: string } | null>(() => {
    const index = props.currentFrame?.codeLineNumber;
    if (index === undefined) {
        return null;
    }
    const text = props.pseudocode[index];
    if (text === undefined) {
        return null;
    }
    return { number: index + 1, text };
});

/**
 * Entity state transitions since the previous frame.
 *
 * Entities present in both frames are compared by id; entities that only
 * exist in the current frame are marked "new", and ones that vanished are
 * marked "removed". Without a previous frame there is nothing to diff.
 */
const changes = computed<EntityChange[]>(() => {
    const current = props.currentFrame;
    const previous = props.previousFrame;
    if (!current || !previous) {
        return [];
    }

    const previousStates = new Map<string, EntityState>(
        previous.entities.map((entity) => [entity.id, entity.state]),
    );
    const currentIds = new Set(current.entities.map((entity) => entity.id));
    const result: EntityChange[] = [];

    for (const entity of current.entities) {
        const before = previousStates.get(entity.id);
        if (before === undefined) {
            result.push({ id: entity.id, from: "new", to: entity.state });
        } else if (before !== entity.state) {
            result.push({ id: entity.id, from: before, to: entity.state });
        }
    }

    for (const entity of previous.entities) {
        if (!currentIds.has(entity.id)) {
            result.push({ id: entity.id, from: entity.state, to: "removed" });
        }
    }

    return result;
});

/** Changes actually rendered, after the cap. */
const visibleChanges = computed(() => changes.value.slice(0, MAX_CHANGES));

/** How many changes the cap hid, for the trailing note. */
const hiddenChangeCount = computed(() => Math.max(0, changes.value.length - MAX_CHANGES));
</script>

<template>
    <div class="why-this-step panel">
        <h2 class="panel-title">Why this step</h2>

        <p v-if="!currentFrame" class="empty">No algorithm is loaded yet.</p>

        <template v-else>
            <p class="step-description">{{ description }}</p>

            <div v-if="highlightedLine" class="pseudocode-line">
                <span class="line-label">Pseudocode line {{ highlightedLine.number }}</span>
                <code class="line-text">{{ highlightedLine.text }}</code>
            </div>

            <h3 class="changes-title">What changed</h3>

            <p v-if="changes.length === 0" class="empty">
                No entity changed state in this step.
            </p>

            <table v-else class="changes-table">
                <caption class="changes-caption">
                    Entity state changes since the previous step
                </caption>
                <thead>
                    <tr>
                        <th scope="col">Entity</th>
                        <th scope="col">Before</th>
                        <th scope="col">After</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="change in visibleChanges" :key="change.id">
                        <th scope="row">{{ change.id }}</th>
                        <td>{{ change.from }}</td>
                        <td>{{ change.to }}</td>
                    </tr>
                </tbody>
            </table>

            <p v-if="hiddenChangeCount > 0" class="empty">
                and {{ hiddenChangeCount }} more changed entities
            </p>
        </template>
    </div>
</template>

<style scoped>
.why-this-step {
    padding: var(--spacing-4);
    background: var(--color-bg-controls);
}

.panel-title {
    font-size: var(--font-size-heading);
    font-weight: 600;
    margin-bottom: var(--spacing-3);
}

.step-description {
    margin-bottom: var(--spacing-3);
    color: var(--color-text-primary);
}

.pseudocode-line {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-bottom: var(--spacing-3);
    padding: var(--spacing-2);
    background: var(--state-highlight-bg);
    border-radius: var(--radius);
}

.line-label {
    font-size: 12px;
    color: var(--color-text-secondary);
}

.line-text {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 13px;
}

.changes-title {
    font-size: var(--font-size-base);
    margin-bottom: var(--spacing-1);
}

.changes-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 13px;
}

.changes-caption {
    text-align: left;
    font-size: 12px;
    color: var(--color-text-secondary);
    margin-bottom: var(--spacing-1);
}

.changes-table th,
.changes-table td {
    padding: 2px var(--spacing-2);
    border-bottom: var(--border-width) solid var(--color-border-panel);
    text-align: left;
    font-weight: 400;
}

.changes-table thead th {
    color: var(--color-text-secondary);
    font-weight: 500;
}

.changes-table tbody th {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    color: var(--color-text-primary);
}

.changes-table td {
    color: var(--color-text-secondary);
}

.empty {
    color: var(--color-text-secondary);
}
</style>
