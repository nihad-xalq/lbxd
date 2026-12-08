import https from "node:https";
import { XMLParser } from "fast-xml-parser";
import type { FilmList, Museum, Work } from "./types";
import {
  asNumber,
  asString,
  listFromDescription,
  posterFrom,
  reviewFromDescription,
  safeAvatar,
  safeLink,
} from "./text";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  isArray: (name) => name === "item",
  trimValues: true,
});

function tlsIntercept(error: unknown): boolean {
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);
    const code = "code" in current ? String(current.code) : "";
    if (
      code === "SELF_SIGNED_CERT_IN_CHAIN" ||
      code === "UNABLE_TO_VERIFY_LEAF_SIGNATURE" ||
      code === "DEPTH_ZERO_SELF_SIGNED_CERT"
    ) {
      return true;
    }
    current = "cause" in current ? current.cause : undefined;
  }
  return false;
}

const FEED_HEADERS = {
  Accept: "application/rss+xml, application/xml, text/xml, */*",
  "User-Agent": "myboxdmuseum/0.1 (Letterboxd profile reader)",
};

function readInsecure(
  url: string,
  headers: Record<string, string>,
  redirects = 0,
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const request = https.get(url, { headers, rejectUnauthorized: false }, (response) => {
      const location = response.headers.location;
      if (location && response.statusCode && response.statusCode >= 300 && response.statusCode < 400 && redirects < 3) {
        response.resume();
        resolve(readInsecure(new URL(location, url).toString(), headers, redirects + 1));
        return;
      }
      const chunks: Buffer[] = [];
      response.on("data", (chunk: Buffer) => chunks.push(chunk));
      response.on("end", () => {
        resolve({ status: response.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8") });
      });
    });
    request.on("error", reject);
  });
}

async function readLetterboxd(
  url: string,
  headers: Record<string, string>,
): Promise<{ status: number; body: string }> {
  try {
    const response = await fetch(url, { headers, cache: "no-store" });
    return { status: response.status, body: await response.text() };
  } catch (error) {
    if (!tlsIntercept(error)) throw error;
    return readInsecure(url, headers);
  }
}

function avatarFromHtml(html: string): string | null {
  const at = html.indexOf("profile-mini-person");
  if (at < 0) return null;
  const slice = html.slice(at, at + 1200);
  const match = slice.match(/<img[^>]+src="([^"]+)"/i);
  if (!match) return null;
  return safeAvatar(match[1]);
}

export async function fetchAvatar(username: string): Promise<string | null> {
  const headers = {
    Accept: "text/html",
    "User-Agent": FEED_HEADERS["User-Agent"],
  };
  for (const path of ["films", "watchlist", "lists"]) {
    try {
      const { status, body } = await readLetterboxd(
        `https://letterboxd.com/${encodeURIComponent(username)}/${path}/`,
        headers,
      );
      if (status !== 200) continue;
      const avatar = avatarFromHtml(body);
      if (avatar) return avatar;
    } catch {
      continue;
    }
  }
  return null;
}

type Item = Record<string, unknown>;

function worksAndLists(items: Item[]): { works: Work[]; lists: FilmList[]; displayName: string } {
  const works: Work[] = [];
  const lists: FilmList[] = [];
  let displayName = "";

  for (const item of items) {
    const guid = asString(item.guid);
    const creator = asString(item.creator);
    if (!displayName && creator) displayName = creator;
    const description = asString(item.description);
    const link = safeLink(asString(item.link));

    if (guid.startsWith("letterboxd-list-")) {
      const parsed = listFromDescription(description);
      const title = asString(item.title).trim() || "Untitled list";
      lists.push({
        id: guid,
        title,
        description: parsed.description,
        link,
        films: parsed.films
          .filter((film) => film.title)
          .map((film) => ({ title: film.title, year: null, link: film.link })),
      });
      continue;
    }

    const title = asString(item.filmTitle).trim() || asString(item.title).trim();
    if (!title) continue;
    const rating = asNumber(item.memberRating);
    works.push({
      id: guid || link || `${title}-${works.length}`,
      title,
      year: asNumber(item.filmYear),
      rating,
      liked: /^yes$/i.test(asString(item.memberLike)),
      rewatch: /^yes$/i.test(asString(item.rewatch)),
      watchedDate: asString(item.watchedDate).trim() || null,
      loggedDate: null,
      review: reviewFromDescription(description),
      posterUrl: posterFrom(description),
      link,
      tags: [],
    });
  }

  return { works, lists, displayName };
}

export async function fetchDiary(username: string): Promise<Museum> {
  const url = `https://letterboxd.com/${encodeURIComponent(username)}/rss/`;
  let status: number;
  let body: string;
  try {
    ({ status, body } = await readLetterboxd(url, FEED_HEADERS));
  } catch {
    throw new Error("The diary could not be reached. Try again in a moment.");
  }

  if (status === 404) {
    throw new Error("No Letterboxd profile under that name.");
  }
  if (status !== 200 || !body.includes("<rss")) {
    throw new Error("Letterboxd did not return a diary.");
  }

  const parsed = parser.parse(body) as {
    rss?: { channel?: Record<string, unknown> };
  };
  const channel = parsed.rss?.channel;
  if (!channel) throw new Error("Letterboxd did not return a diary.");

  const items = Array.isArray(channel.item) ? (channel.item as Item[]) : [];
  const { works, lists, displayName } = worksAndLists(items);
  const channelTitle = asString(channel.title).replace(/^Letterboxd\s[-–—]\s+/i, "").trim();
  const name = displayName || channelTitle || username;
  const avatarUrl = await fetchAvatar(username).catch(() => null);

  return {
    username,
    displayName: name,
    source: "diary",
    profileUrl: `https://letterboxd.com/${encodeURIComponent(username)}/`,
    avatarUrl,
    bio: null,
    works,
    favorites: [],
    likes: works.filter((work) => work.liked),
    reviews: works.filter((work) => work.review),
    lists,
    waiting: [],
    watchedCount: null,
    figures: null,
    histogram: [],
  };
}
