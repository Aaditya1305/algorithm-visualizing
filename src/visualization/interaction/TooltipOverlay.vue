<script setup lang="ts">
/**
 * Displays a compact summary of the hovered entity inside the canvas.
 */

import { computed, ref, watch } from "vue";
import type { VisualEntity } from "@/types";

/** The hovered entity to describe; null hides the card. */
const props = defineProps<{
    entity: VisualEntity | null;
    mouseX: number;
    mouseY: number;
}>();

const OFFSET = 10;
const MAX_METADATA_ROWS = 5;
const card = ref<HTMLElement | null>(null);
const room = ref({ x: 0, y: 0 });

const metadata = computed(() =>
    Object.entries(props.entity?.metadata ?? {}).sort(([a], [b]) => a.localeCompare(b)),
);
const visibleMetadata = computed(() => metadata.value.slice(0, MAX_METADATA_ROWS));
const hiddenMetadata = computed(() => metadata.value.length - visibleMetadata.value.length);

watch(card, (element, _, onCleanup) => {
    const viewport = element?.parentElement;
    if (!element || !viewport) {
        return;
    }

    const measure = () => {
        room.value = {
            x: Math.max(0, viewport.clientWidth - element.offsetWidth),
            y: Math.max(0, viewport.clientHeight - element.offsetHeight),
        };
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    observer.observe(viewport);
    onCleanup(() => observer.disconnect());
}, { flush: "post" });

const cardStyle = computed(() => {
    const x = Math.max(0, Math.min(props.mouseX + OFFSET, room.value.x));
    const y = Math.max(0, Math.min(props.mouseY + OFFSET, room.value.y));
    return { left: `${x}px`, top: `${y}px` };
});
</script>

<template>
    <div v-if="entity" ref="card" class="tooltip" :style="cardStyle">
        <div class="tooltip-label">{{ entity.label }}</div>

        <dl class="tooltip-table">
            <dt>value</dt>
            <dd>{{ entity.value }}</dd>
            <dt>state</dt>
            <dd>{{ entity.state }}</dd>
            <template v-for="[key, value] in visibleMetadata" :key="key">
                <dt>{{ key }}</dt>
                <dd>{{ value }}</dd>
            </template>
        </dl>
        <p v-if="hiddenMetadata" class="tooltip-more">{{ hiddenMetadata }} more</p>
        <p v-else-if="!metadata.length" class="tooltip-more">No metadata</p>
    </div>
</template>

<style scoped>
.tooltip {
    position: absolute;
    z-index: 1;
    box-sizing: border-box;
    width: min(220px, 100%);
    max-height: 100%;
    overflow: hidden;
    padding: 8px;
    background: var(--color-bg-controls);
    border: 1px solid var(--color-border-panel);
    border-radius: 4px;
    box-shadow: none; /* flat design: no shadows */
    pointer-events: none; /* the card never blocks the canvas beneath it */
}

.tooltip-label {
    font-weight: 600;
    font-size: 14px;
    color: var(--color-text-primary);
    margin-bottom: 4px;
}

.tooltip-table {
    display: grid;
    grid-template-columns: minmax(0, auto) minmax(0, 1fr);
    gap: 2px 12px;
    margin: 0;
    font-size: 13px;
    line-height: 1.4;
}

.tooltip-table dt,
.tooltip-more {
    color: var(--color-text-secondary);
}

.tooltip-table dt,
.tooltip-table dd {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.tooltip-table dd {
    color: var(--color-text-primary);
    margin: 0;
}

.tooltip-more {
    margin: 4px 0 0;
    font-size: 13px;
}
</style>
