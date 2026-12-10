import { describe, expect, it } from "vitest";
import { buildXShareUrl, withStepParameters } from "./useShare";

it("changing or clearing a step preserves unrelated URL state", () => {
    const original = new URL("https://example.test/app/?q=bubble+sort&view=one&view=two#catalog");
    const stepped = withStepParameters(original, "bubble-sort", 7);
    expect(stepped.searchParams.get("algo")).toBe("bubble-sort");
    expect(stepped.searchParams.get("step")).toBe("7");
    expect(stepped.searchParams.get("q")).toBe("bubble sort");
    expect(stepped.searchParams.getAll("view")).toEqual(["one", "two"]);
    expect(stepped.hash).toBe("#catalog");
    expect(withStepParameters(stepped, null, 0).href).toBe(original.href);
});

describe("X share links", () => {
    it("encodes the algorithm URL and share text as separate parameters", () => {
        const url = "https://example.org/visualizer/?algo=heap-sort&step=4";
        const text = "Heap Sort + its example: A&B";
        const intent = new URL(buildXShareUrl(url, text));
        expect(intent.origin + intent.pathname).toBe("https://twitter.com/intent/tweet");
        expect([...intent.searchParams]).toEqual([["url", url], ["text", text]]);
    });
});
