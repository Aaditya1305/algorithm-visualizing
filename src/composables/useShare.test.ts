import { describe, expect, it } from "vitest";
import { buildXShareUrl } from "./useShare";

describe("X share links", () => {
    it("encodes the algorithm URL and share text as separate parameters", () => {
        const url = "https://example.org/visualizer/?algo=heap-sort&step=4";
        const text = "Heap Sort + its example: A&B";
        const intent = new URL(buildXShareUrl(url, text));
        expect(intent.origin + intent.pathname).toBe("https://twitter.com/intent/tweet");
        expect([...intent.searchParams]).toEqual([["url", url], ["text", text]]);
    });
});
