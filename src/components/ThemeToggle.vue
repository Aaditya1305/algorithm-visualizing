<script setup lang="ts">
/** ThemeToggle.vue – Cycles light, dark, and high-contrast themes. */

import { computed } from "vue";
import { useTheme, type ThemeName } from "@/composables/useTheme";

const { theme, toggleTheme } = useTheme();

const NEXT: Record<ThemeName, ThemeName> = { light: "dark", dark: "contrast", contrast: "light" };
const LABEL: Record<ThemeName, string> = { light: "Light", dark: "Dark", contrast: "Contrast" };

const nextTheme = computed(() => NEXT[theme.value]);
const nextLabel = computed(() => LABEL[nextTheme.value]);
</script>

<template>
    <button
        type="button"
        class="theme-toggle"
        :aria-label="`Switch to ${nextLabel} theme`"
        :title="`Switch to ${nextLabel} theme`"
        @click="toggleTheme"
    >
        <svg
            v-if="theme === 'dark'"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            aria-hidden="true"
        >
            <circle cx="8" cy="8" r="3" />
            <path d="M8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3 3l1 1M12 12l1 1M13 3l-1 1M4 12l-1 1" />
        </svg>
        <svg
            v-else-if="theme === 'contrast'"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            aria-hidden="true"
        >
            <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.5" />
            <path d="M8 2a6 6 0 0 1 0 12z" fill="currentColor" />
        </svg>
        <svg
            v-else
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="currentColor"
            aria-hidden="true"
        >
            <path d="M13.5 9.5A5.5 5.5 0 0 1 6.5 2.5a5.5 5.5 0 1 0 7 7z" />
        </svg>
        <span class="theme-label">{{ nextLabel }}</span>
    </button>
</template>

<style scoped>
.theme-toggle {
    display: inline-flex;
    align-items: center;
    gap: var(--spacing-2);
    white-space: nowrap;
}
</style>
