<script setup lang="ts">
/**
 * ControlsBar.vue – The playback strip under the visualizer.
 *
 * Centers the playback controls and the current step's copy-link button.
 */

import { ref } from "vue";
import { buildShareUrl, copyText } from "@/composables/useShare";
import { useVisualizerStore } from "@/stores/visualizer";
import PlayPauseButton from "./PlayPauseButton.vue";
import ResetButton from "./ResetButton.vue";
import SpeedSlider from "./SpeedSlider.vue";
import StepCounter from "./StepCounter.vue";

const store = useVisualizerStore();
const copyStatus = ref("");

async function copyStepLink(): Promise<void> {
    copyStatus.value = "";
    const copied = await copyText(buildShareUrl(store.algorithmId, store.stepIndex));
    copyStatus.value = copied ? "Step link copied." : "Could not copy the step link.";
}
</script>

<template>
    <div class="controls-bar">
        <PlayPauseButton />
        <StepCounter />
        <button
            type="button"
            class="step-link"
            :disabled="!store.currentFrame || store.isLoading"
            @click="copyStepLink"
        >
            Copy step link
        </button>
        <span class="step-link-status" role="status">{{ copyStatus }}</span>
        <SpeedSlider />
        <ResetButton />
    </div>
</template>

<style scoped>
.controls-bar {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--spacing-5);
    min-height: 56px;
    flex-shrink: 0;
    background: var(--color-bg-controls);
    border-top: var(--border-width) solid var(--color-border-panel);
}

.step-link {
    min-height: 32px;
    white-space: nowrap;
}

.step-link-status {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
}

@media (max-width: 600px) {
    .controls-bar {
        flex-wrap: wrap;
        gap: var(--spacing-2);
        padding: var(--spacing-2);
    }
}
</style>
