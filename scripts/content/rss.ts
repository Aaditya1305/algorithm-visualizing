export interface FeedItem {
    title: string;
    link: string;
    description: string;
    date: string;
}

/** Escape the five XML entities used in RSS text nodes. */
export function escapeXml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

export function renderRssFeed(site: string, url: string, items: FeedItem[]): string {
    const entries = items
        .map(
            (item) => `        <item>
            <title>${escapeXml(item.title)}</title>
            <link>${escapeXml(item.link)}</link>
            <guid isPermaLink="true">${escapeXml(item.link)}</guid>
            <description>${escapeXml(item.description)}</description>
            <pubDate>${new Date(`${item.date}T00:00:00Z`).toUTCString()}</pubDate>
        </item>`,
        )
        .join("\n");
    return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
    <channel>
        <title>${escapeXml(site)}</title>
        <link>${escapeXml(url)}</link>
        <description>Learning paths and articles about algorithm visualization.</description>
        <language>en-us</language>
${entries}
    </channel>
</rss>
`;
}
