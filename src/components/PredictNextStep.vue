<script setup lang="ts">
/**
 * PredictNextStep.vue – A one-question quiz built from the real frame buffer.
 *
 * Given the full run and the index currently on screen, it asks which caption
 * comes next and offers the true next caption plus up to three distractors
 * drawn from other frames of the same run. Everything is derived
 * deterministically: the nearest distinct captions are preferred as
 * distractors and a small hash decides their order, so the same step always
 * produces the same question.
 *
 * The component is read-only and prop-driven so it can be dropped into any
 * panel; it degrades gracefully at the last frame and on short runs.
 */

import { computed, ref, watch } from "vue";
import { recordQuizWin } from "@/composables/useDiscovery";
import type { VisualFrame } from "@/types";

const props = defineProps<{
    /** Every frame of the current run, in order. */
    frames: readonly VisualFrame[];
    /** Zero-based index of the frame currently displayed. */
    currentIndex: number;
}>();

/** One answer choice; exactly one option is correct. */
interface QuizOption {
    /** The caption text shown on the button. */
    text: string;
    /** Whether this option matches the next frame. */
    correct: boolean;
}

/** The assembled question for the current step. */
interface NextStepQuiz {
    /** The question shown above the choices. */
    prompt: string;
    /** Shuffled answer choices. */
    options: QuizOption[];
    /** Revealed after answering, right or wrong. */
    explanation: string;
}

/** Maximum number of wrong choices to offer. */
const MAX_DISTRACTORS = 3;

/**
 * A small stable hash, used to shuffle choices the same way every time.
 * Mirrors the helper in useLearning so the two quizzes feel consistent.
 */
function hash(text: string): number {
    let value = 0;
    for (let i = 0; i < text.length; i += 1) {
        value = (value * 31 + text.charCodeAt(i)) | 0;
    }
    return Math.abs(value);
}

/** A frame's caption, with a step-based fallback when the caption is empty. */
function captionOf(frame: VisualFrame): string {
    const text = frame.description.trim();
    return text.length > 0 ? text : `Step ${frame.stepNumber + 1}`;
}

/** The quiz for the current step, or null when no question can be built. */
const quiz = computed<NextStepQuiz | null>(() => {
    const current = props.frames[props.currentIndex];
    const next = props.frames[props.currentIndex + 1];
    if (!current || !next) {
        return null;
    }

    const correct = captionOf(next);

    // Nearest distinct captions make the most plausible wrong answers.
    const pool: string[] = [];
    const seen = new Set<string>([correct]);
    for (let offset = 1; offset < props.frames.length && pool.length < MAX_DISTRACTORS; offset += 1) {
        for (const index of [props.currentIndex + 1 - offset, props.currentIndex + 1 + offset]) {
            const frame = props.frames[index];
            if (!frame) {
                continue;
            }
            const text = captionOf(frame);
            if (seen.has(text)) {
                continue;
            }
            seen.add(text);
            pool.push(text);
            if (pool.length === MAX_DISTRACTORS) {
                break;
            }
        }
    }

    // A single-choice question is not a quiz; skip it.
    if (pool.length === 0) {
        return null;
    }

    const all = [correct, ...pool];
    const offset = hash(`${props.currentIndex}:${correct}`) % all.length;
    const ordered = all.map((_, index) => all[(index + offset) % all.length]);
    const options = ordered.map((text) => ({ text, correct: text === correct }));

    return {
        prompt: `After step ${current.stepNumber + 1}, what happens next?`,
        options,
        explanation: `Step ${next.stepNumber + 1} says: "${correct}"`,
    };
});

/** Index of the chosen option, or null before answering. */
const selected = ref<number | null>(null);

// A new step or a reloaded run starts a fresh question.
watch([() => props.currentIndex, () => props.frames], () => {
    selected.value = null;
});

/** Record the first answer; later clicks are ignored. */
function answer(index: number): void {
    if (selected.value !== null) {
        return;
    }
    selected.value = index;
    if (quiz.value?.options[index]?.correct) {
        recordQuizWin();
    }
}

/** Whether the recorded answer was the correct one. */
const isCorrect = computed(() => {
    if (selected.value === null || !quiz.value) {
        return false;
    }
    return quiz.value.options[selected.value]?.correct === true;
});

/** Class list for one option button, revealing the answer after a click. */
function optionClass(index: number): Record<string, boolean> {
    const revealed = selected.value !== null;
    const option = quiz.value?.options[index];
    return {
        chosen: selected.value === index,
        correct: revealed && option?.correct === true,
        incorrect: revealed && selected.value === index && option?.correct !== true,
    };
}

/** Why no question is shown, phrased for each degenerate case. */
const emptyMessage = computed(() => {
    if (props.frames.length === 0) {
        return "No frame sequence is loaded yet.";
    }
    if (!props.frames[props.currentIndex + 1]) {
        return "This is the last step, so there is nothing to predict.";
    }
    return "Not enough distinct steps to build a quiz.";
});
</script>

<template>
    <section class="predict-next-step panel">
        <h2 class="panel-title">Predict the next step</h2>

        <p v-if="!quiz" class="empty">{{ emptyMessage }}</p>

        <template v-else>
            <p class="prompt">{{ quiz.prompt }}</p>

            <div class="options" role="group" :aria-label="quiz.prompt">
                <button
                    v-for="(option, index) in quiz.options"
                    :key="option.text"
                    type="button"
                    :class="optionClass(index)"
                    :aria-pressed="selected === index"
                    :disabled="selected !== null"
                    @click="answer(index)"
                >
                    {{ option.text }}
                </button>
            </div>

            <p
                v-if="selected !== null"
                class="feedback"
                role="status"
                aria-live="polite"
            >
                <strong>{{ isCorrect ? "Correct." : "Not quite." }}</strong>
                {{ quiz.explanation }}
            </p>
        </template>
    </section>
</template>

<style scoped>
.predict-next-step {
    padding: var(--spacing-4);
    background: var(--color-bg-controls);
}

.panel-title {
    font-size: var(--font-size-heading);
    font-weight: 600;
    margin-bottom: var(--spacing-3);
}

.prompt {
    font-weight: 500;
    margin-bottom: var(--spacing-2);
}

.options {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-1);
}

.options button {
    text-align: left;
}

.options button:disabled {
    cursor: default;
    opacity: 0.75;
}

.options button.chosen {
    border-color: var(--state-active-border);
}

.options button.correct {
    border-color: var(--state-sorted-border);
    color: var(--state-sorted-border);
    opacity: 1;
}

.options button.incorrect {
    border-color: var(--state-swapped-border);
    color: var(--state-swapped-border);
    opacity: 1;
}

.feedback {
    margin-top: var(--spacing-2);
    color: var(--color-text-secondary);
}

.empty {
    color: var(--color-text-secondary);
}
</style>
