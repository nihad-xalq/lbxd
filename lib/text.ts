const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
};

export function decodeEntities(value: string): string {
  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, body: string) => {
    if (body[0] === "#") {
      const code =
        body[1] === "x" || body[1] === "X"
          ? Number.parseInt(body.slice(2), 16)
          : Number.parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : all;
    }
    return NAMED[body.toLowerCase()] ?? all;
  });
}

export function htmlToText(html: string): string {
  const withBreaks = html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "");
  return decodeEntities(withBreaks)
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function posterFrom(html: string): string | null {
  const match = html.match(/<img[^>]+src="([^"]+)"/i);
  if (!match) return null;
  return safePoster(decodeEntities(match[1]));
}

export function reviewFromDescription(html: string): string | null {
  const withoutImage = html.replace(/<p>\s*<img[\s\S]*?<\/p>/gi, "");
  const text = htmlToText(withoutImage);
  if (!text || /^watched on /i.test(text)) return null;
  return text;
}

export function listFromDescription(html: string): {
  description: string | null;
  films: { title: string; link: string | null }[];
} {
  const paragraph = html.match(/<p>([\s\S]*?)<\/p>/i);
  const description = paragraph ? htmlToText(paragraph[1]) : "";
  const films = [...html.matchAll(/<li>\s*<a href="([^"]+)">([\s\S]*?)<\/a>/gi)].map(
    (match) => ({
      link: safeLink(decodeEntities(match[1])),
      title: htmlToText(match[2]),
    }),
  );
  return { description: description || null, films };
}

export function asString(value: unknown): string {
  if (typeof value === "string") return decodeEntities(value);
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (value && typeof value === "object" && "#text" in value) {
    return asString((value as { "#text": unknown })["#text"]);
  }
  return "";
}

export function asNumber(value: unknown): number | null {
  const raw = asString(value).trim();
  if (!raw) return null;
  const number = Number(raw);
  return Number.isFinite(number) ? number : null;
}

export function enlargeAvatar(url: string): string {
  const resized = url.replace(/-0-\d+-0-\d+-crop(?=\.)/, "-0-1000-0-1000-crop");
  if (resized !== url) return resized;
  try {
    const parsed = new URL(url);
    if (parsed.hostname === "secure.gravatar.com") {
      parsed.searchParams.set("size", "400");
      return parsed.toString();
    }
  } catch {
    return url;
  }
  return url;
}

export function safeAvatar(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(enlargeAvatar(decodeEntities(url)));
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname;
    if (host === "a.ltrbxd.com" || host === "s.ltrbxd.com" || host === "secure.gravatar.com") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function safePoster(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname;
    if (parsed.protocol !== "https:") return null;
    if (host === "ltrbxd.com" || host.endsWith(".ltrbxd.com")) return parsed.toString();
    if (host === "letterboxd.com" || host.endsWith(".letterboxd.com")) return parsed.toString();
    return null;
  } catch {
    return null;
  }
}

export function safeLink(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname;
    if (parsed.protocol !== "https:") return null;
    if (
      host === "letterboxd.com" ||
      host.endsWith(".letterboxd.com") ||
      host === "boxd.it" ||
      host.endsWith(".boxd.it")
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function frameSize(work: { rating: number | null; liked: boolean }): "lg" | "md" | "sm" {
  if (work.liked || (work.rating != null && work.rating >= 4.5)) return "lg";
  if (work.rating != null && work.rating >= 3.5) return "md";
  return "sm";
}

export function filmKey(title: string, year: number | null): string {
  return `${title.trim().toLowerCase()}|${year ?? ""}`;
}

export const USERNAME = /^[a-z0-9_]{1,30}$/;
