import { describe, expect, it } from "vitest";
import { GLOSSARY, annotateGlossary } from "./glossary";

describe("glossary", () => {
    it("has unique terms and real definitions", () => {
        const terms = GLOSSARY.map((entry) => entry.term.toLowerCase());
        expect(new Set(terms).size).toBe(terms.length);
        for (const entry of GLOSSARY) {
            expect(entry.term.length).toBeGreaterThan(1);
            expect(entry.definition.length).toBeGreaterThan(10);
        }
    });

    it("returns no segments for empty text", () => {
        expect(annotateGlossary("")).toEqual([]);
    });

    it("keeps text without terms intact", () => {
        expect(annotateGlossary("just ordinary words")).toEqual([
            { kind: "text", text: "just ordinary words" },
        ]);
    });

    it("annotates a term and preserves the surrounding text", () => {
        const term = GLOSSARY[0]!.term;
        const segments = annotateGlossary(`before ${term} after`);
        expect(segments[0]).toEqual({ kind: "text", text: "before " });
        expect(segments[1]).toMatchObject({ kind: "term", text: term });
        expect(segments[2]).toEqual({ kind: "text", text: " after" });
    });

    it("matches case-insensitively but keeps the original spelling", () => {
        const term = GLOSSARY[0]!.term;
        const upper = term.toUpperCase();
        const segments = annotateGlossary(upper);
        expect(segments).toHaveLength(1);
        expect(segments[0]).toMatchObject({ kind: "term", text: upper });
    });

    it("does not match inside a longer word", () => {
        const compact = GLOSSARY[0]!.term.replace(/\s+/g, "");
        const segments = annotateGlossary(`x${compact}x`);
        expect(segments.every((segment) => segment.kind === "text")).toBe(true);
    });

    it("annotates every occurrence", () => {
        const term = GLOSSARY[0]!.term;
        const segments = annotateGlossary(`${term} and ${term}`);
        expect(segments.filter((segment) => segment.kind === "term")).toHaveLength(2);
    });
});
