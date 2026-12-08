<script setup lang="ts">
/**
 * GlossaryText.vue – Prose with inline, accessible glossary definitions.
 *
 * Renders a plain string and wraps every recognized algorithm term in a
 * `<dfn>` that reveals its definition on hover or keyboard focus. The
 * definition is exposed to assistive technology through `aria-describedby`,
 * so a screen reader announces it even though it is only visually shown on
 * interaction. Nothing here uses `v-html`: the text is split into typed
 * segments by `annotateGlossary` and rendered through normal interpolation.
 */

import { computed, useId } from "vue";
import { annotateGlossary } from "@/composables/glossary";

const props = defineProps<{
    /** The prose to display and annotate. */
    text: string;
}>();

/** Unique-per-instance prefix so tooltip ids never collide on a page. */
const baseId = useId();

/** Ordered text and term segments for the current string. */
const segments = computed(() => annotateGlossary(props.text));
</script>

<template>
    <p class="glossary-text">
        <template v-for="(segment, index) in segments" :key="index">
            <span v-if="segment.kind === 'text'">{{ segment.text }}</span>
            <dfn
                v-else
                class="glossary-term"
                tabindex="0"
                :aria-describedby="`${baseId}-${index}`"
            >
                {{ segment.text }}<span
                    class="glossary-definition"
                    role="tooltip"
                    :id="`${baseId}-${index}`"
                    >{{ segment.definition }}</span
                >
            </dfn>
        </template>
    </p>
</template>

<style scoped>
.glossary-text {
    margin: 0;
    line-height: 1.6;
}

.glossary-term {
    position: relative;
    font-style: normal;
    text-decoration: underline dotted;
    text-underline-offset: 2px;
    cursor: help;
}

.glossary-term:focus-visible {
    outline: 2px solid var(--state-active-border);
    outline-offset: 2px;
    border-radius: 2px;
}

.glossary-definition {
    position: absolute;
    bottom: calc(100% + var(--spacing-1));
    left: 0;
    z-index: 20;
    width: max-content;
    max-width: min(18rem, 80vw);
    padding: var(--spacing-2);
    background: var(--color-bg-controls);
    color: var(--color-text-primary);
    border: var(--border-width) solid var(--color-border-panel);
    border-radius: var(--radius);
    font-size: 13px;
    font-weight: 400;
    line-height: 1.4;
    text-align: left;
    white-space: normal;
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
    transition: opacity 120ms ease;
}

.glossary-term:hover .glossary-definition,
.glossary-term:focus .glossary-definition,
.glossary-term:focus-within .glossary-definition {
    opacity: 1;
    visibility: visible;
}

@media (prefers-reduced-motion: reduce) {
    .glossary-definition {
        transition: none;
    }
}
</style>
