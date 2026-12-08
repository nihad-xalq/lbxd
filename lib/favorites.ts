import { spawn, type ChildProcess } from "node:child_process";
import { access, mkdir, rm } from "node:fs/promises";
import https from "node:https";
import net from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { cacheLife } from "next/cache";
import type { ProfileFigures, Tally, Work } from "./types";
import { decodeEntities, filmKey, htmlToText, safeLink, safePoster } from "./text";

const BROWSERS = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
];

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

function readInsecure(url: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const request = https.get(
      url,
      {
        rejectUnauthorized: false,
        headers: {
          Accept: "text/html",
          "User-Agent": "myboxdmuseum/0.1 (Letterboxd profile reader)",
        },
      },
      (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("end", () => {
          resolve({ status: response.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8") });
        });
      },
    );
    request.on("error", reject);
  });
}

async function readProfile(url: string): Promise<{ status: number; body: string }> {
  try {
    const response = await fetch(url, {
      headers: {
        Accept: "text/html",
        "User-Agent": "myboxdmuseum/0.1 (Letterboxd profile reader)",
      },
      cache: "no-store",
    });
    return { status: response.status, body: await response.text() };
  } catch (error) {
    if (!tlsIntercept(error)) throw error;
    return readInsecure(url);
  }
}

function attribute(source: string, name: string): string {
  const match = source.match(new RegExp(`${name}="([^"]*)"|${name}='([^']*)'`));
  return decodeEntities(match?.[1] ?? match?.[2] ?? "");
}

function enlargePoster(url: string): string {
  return url.replace(/-0-\d+-0-\d+-crop(?=\.)/, "-0-500-0-750-crop");
}

function posterFor(id: string, slug: string): string | null {
  if (!/^\d+$/.test(id) || !/^[a-z0-9.+_-]+$/i.test(slug)) return null;
  const path = id.split("").join("/");
  return safePoster(
    `https://a.ltrbxd.com/resized/film-poster/${path}/${id}-${slug}-0-500-0-750-crop.jpg`,
  );
}

function resolvedPoster(item: string): string | null {
  const sources = [...item.matchAll(/<img[^>]+src="([^"]+)"/gi)].map((match) => decodeEntities(match[1]));
  const real = sources.find((src) => src.includes("ltrbxd.com") && !src.includes("empty-poster"));
  if (!real) return null;
  return safePoster(enlargePoster(real));
}

export function favoritesFromHtml(html: string): Work[] {
  const start = html.indexOf('id="favourites"');
  if (start < 0) return [];
  const end = html.indexOf("</section>", start);
  const block = html.slice(start, end > start ? end : start + 24000);
  const works: Work[] = [];

  for (const item of block.split(/<li[\s>]/).slice(1)) {
    if (works.length >= 4) break;
    const name = attribute(item, "data-item-name");
    const slug = attribute(item, "data-item-slug");
    const identity = attribute(item, "data-postered-identifier");
    if (!name || !slug) continue;
    const yearMatch = /^(.*)\s\((\d{4})\)$/.exec(name.trim());
    const title = (yearMatch?.[1] ?? name).trim();
    const year = yearMatch ? Number(yearMatch[2]) : null;
    const filmId = /film:(\d+)/.exec(identity)?.[1] ?? "";
    works.push({
      id: `fav-${slug}`,
      title,
      year: year != null && Number.isFinite(year) ? year : null,
      rating: null,
      liked: false,
      rewatch: false,
      watchedDate: null,
      loggedDate: null,
      review: null,
      posterUrl: resolvedPoster(item) ?? posterFor(filmId, slug),
      link: safeLink(`https://letterboxd.com/film/${slug}/`),
      tags: [],
    });
  }

  return works;
}

async function officialPoster(slug: string): Promise<string | null> {
  if (!/^[a-z0-9.+_-]+$/i.test(slug)) return null;
  try {
    const page = await readProfile(
      `https://letterboxd.com/film/${encodeURIComponent(slug)}/poster/std/500/`,
    );
    if (page.status !== 200 || page.body.includes("Just a moment")) return null;
    const parsed = JSON.parse(page.body) as { url?: unknown };
    const url = typeof parsed.url === "string" ? parsed.url : "";
    if (!url || url.includes("empty-poster")) return null;
    return safePoster(url);
  } catch {
    return null;
  }
}

async function withOfficialPosters(works: Work[]): Promise<Work[]> {
  return Promise.all(
    works.map(async (work) => {
      const slug = work.link?.match(/\/film\/([^/]+)\//)?.[1];
      if (!slug) return work;
      const poster = await officialPoster(slug);
      return poster ? { ...work, posterUrl: poster } : work;
    }),
  );
}

function withDiary(favorite: Work, diary: Work[]): Work {
  const slug = favorite.link?.match(/\/film\/([^/]+)\//)?.[1];
  const known = diary.find(
    (work) =>
      (slug && work.link?.includes(`/film/${slug}/`)) ||
      filmKey(work.title, work.year) === filmKey(favorite.title, favorite.year),
  );
  if (!known) return favorite;
  return {
    ...known,
    id: favorite.id,
    posterUrl: known.posterUrl ?? favorite.posterUrl,
  };
}

async function browserBin(): Promise<string | null> {
  for (const path of BROWSERS) {
    try {
      await access(path);
      return path;
    } catch {
      continue;
    }
  }
  return null;
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = address && typeof address === "object" ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

function stopBrowser(child: ChildProcess) {
  if (!child.pid) return;
  if (process.platform === "win32") {
    spawn("taskkill", ["/F", "/T", "/PID", String(child.pid)], { stdio: "ignore" });
    return;
  }
  child.kill();
}

async function favouritesHtml(url: string): Promise<string> {
  const bin = await browserBin();
  if (!bin) return "";
  const port = await freePort();
  const dir = join(tmpdir(), "salon-letterboxd-chrome");
  await mkdir(dir, { recursive: true });
  await Promise.all(
    ["SingletonLock", "SingletonCookie", "SingletonSocket"].map((name) =>
      rm(join(dir, name), { force: true }).catch(() => undefined),
    ),
  );
  const child = spawn(
    bin,
    [
      `--remote-debugging-port=${port}`,
      `--remote-allow-origins=*`,
      `--user-data-dir=${dir}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--disable-sync",
      "--window-position=-32000,-32000",
      "--window-size=900,700",
      url,
    ],
    { stdio: "ignore" },
  );

  try {
    let socketUrl = "";
    for (let attempt = 0; attempt < 40 && !socketUrl; attempt += 1) {
      await delay(300);
      try {
        const list = (await fetch(`http://127.0.0.1:${port}/json/list`).then((response) =>
          response.json(),
        )) as { type?: string; webSocketDebuggerUrl?: string }[];
        socketUrl = list.find((item) => item.type === "page" && item.webSocketDebuggerUrl)?.webSocketDebuggerUrl ?? "";
      } catch {
        socketUrl = "";
      }
    }
    if (!socketUrl) return "";

    const socket = new WebSocket(socketUrl);
    let sequence = 0;
    const pending = new Map<number, (value: { result?: { value?: string } }) => void>();
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data)) as {
        id?: number;
        result?: { result?: { value?: string } };
      };
      if (message.id == null) return;
      const waiter = pending.get(message.id);
      if (!waiter) return;
      pending.delete(message.id);
      waiter(message.result ?? {});
    });
    await new Promise<void>((resolve, reject) => {
      socket.addEventListener("open", () => resolve(), { once: true });
      socket.addEventListener("error", () => reject(new Error("The profile browser closed.")), { once: true });
    });

    const call = (method: string, params: Record<string, unknown>) => {
      const id = ++sequence;
      return new Promise<{ result?: { value?: string } }>((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error("The profile browser timed out."));
        }, 8000);
        pending.set(id, (value) => {
          clearTimeout(timer);
          resolve(value);
        });
        socket.send(JSON.stringify({ id, method, params }));
      });
    };

    let html = "";
    const deadline = Date.now() + 28000;
    while (Date.now() < deadline && !html) {
      await delay(500);
      const lastChance = deadline - Date.now() < 1500;
      const result = await call("Runtime.evaluate", {
        expression: `(() => {
          if ((document.title || "").includes("Just a moment")) return "";
          if (document.querySelector("#favourites [data-item-name]")) {
            return document.documentElement.outerHTML;
          }
          if (${lastChance ? "true" : "false"} && document.querySelector(".profile-statistic, .js-bio")) {
            return document.documentElement.outerHTML;
          }
          return "";
        })()`,
        returnByValue: true,
      });
      const value = result.result?.value ?? "";
      if (value.includes("data-item-name=") || (lastChance && value.includes("profile-statistic"))) html = value;
    }
    await call("Browser.close", {}).catch(() => undefined);
    socket.close();
    return html;
  } finally {
    stopBrowser(child);
  }
}

let gate: Promise<unknown> = Promise.resolve();

function oneAtATime<T>(job: () => Promise<T>): Promise<T> {
  const run = gate.then(job, job);
  gate = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function countOf(raw: string): number | null {
  const value = Number(raw.replace(/,/g, ""));
  return Number.isFinite(value) ? value : null;
}

function statistic(html: string, label: string): number | null {
  const match = html.match(
    new RegExp(
      `<span class="value">([\\d,]+)</span>\\s*<span class="definition[^"]*">${label}</span>`,
      "i",
    ),
  );
  return match ? countOf(match[1]) : null;
}

function headingCount(html: string, title: string): number | null {
  const at = html.search(new RegExp(`<h2[^>]*>[\\s\\S]{0,180}?${title}`, "i"));
  if (at < 0) return null;
  const chunk = html.slice(at, at + 900);
  const match = chunk.match(/class="(?:all-link|accessory)"[^>]*>\s*([\d,]+)\s*</);
  return match ? countOf(match[1]) : null;
}

export function figuresFromHtml(html: string): ProfileFigures {
  return {
    films: statistic(html, "Films"),
    thisYear: statistic(html, "This year"),
    diary: headingCount(html, "Diary"),
    ratings: headingCount(html, "Ratings"),
    reviews: null,
    watchlist: headingCount(html, "Watchlist"),
    lists: statistic(html, "Lists?"),
    following: statistic(html, "Following"),
    followers: statistic(html, "Followers"),
  };
}

function ratingMark(raw: string): string {
  const text = raw.trim().toLowerCase();
  if (text.startsWith("half")) return "½";
  const stars = (raw.match(/★/g) ?? []).length;
  const half = raw.includes("½");
  if (!stars) return half ? "½" : raw.trim();
  return half ? `${stars}½` : String(stars);
}

export function histogramFromHtml(html: string): Tally[] {
  const start = html.indexOf("ratings-histogram");
  if (start < 0) return [];
  const block = html.slice(start, start + 30000);
  const bars: Tally[] = [];
  for (const row of block.matchAll(/<tr class="column"[\s\S]*?<\/tr>/g)) {
    const chunk = row[0];
    const name = chunk.match(/<th[^>]*>([^<]+)<\/th>/);
    const count = chunk.match(/_sr-only">\s*(\d[\d,]*)/);
    if (!name || !count) continue;
    const value = countOf(count[1]);
    if (value == null) continue;
    bars.push({ label: ratingMark(decodeEntities(name[1])), count: value });
  }
  return bars;
}

export function bioFromHtml(html: string): string | null {
  const match = html.match(/class="[^"]*js-bio-content[^"]*"[\s\S]*?<p>([\s\S]*?)<\/p>/i);
  if (!match) return null;
  const text = htmlToText(match[1]);
  return text || null;
}

async function titledCount(username: string, path: string, label: string): Promise<number | null> {
  try {
    const page = await readProfile(`https://letterboxd.com/${encodeURIComponent(username)}/${path}`);
    if (page.status !== 200 || page.body.includes("Just a moment")) return null;
    const match = page.body.match(
      new RegExp(`title="([\\d,]+)(?:&nbsp;|&#160;|\\u00a0)\\s*${label}"`, "i"),
    );
    return match ? countOf(match[1]) : null;
  } catch {
    return null;
  }
}

async function readProfileBundle(username: string): Promise<{
  favorites: Work[];
  figures: ProfileFigures;
  bio: string | null;
  histogram: Tally[];
}> {
  "use cache";
  const posterSource = "official-poster-endpoint";
  void posterSource;
  const url = `https://letterboxd.com/${encodeURIComponent(username)}/`;
  let html = "";
  let challenged = true;
  const reviewsPromise = titledCount(username, "reviews/", "reviews");
  try {
    const direct = await readProfile(url);
    if (direct.status === 200 && !direct.body.includes("Just a moment")) {
      html = direct.body;
      challenged = false;
    }
  } catch {
    challenged = true;
  }
  if (challenged) {
    try {
      html = await oneAtATime(() => favouritesHtml(url));
    } catch {
      html = "";
    }
  }
  if (!html) throw new Error("The profile page did not load.");
  const figures = figuresFromHtml(html);
  figures.reviews = await reviewsPromise;
  const favorites = favoritesFromHtml(html);
  if (favorites.length) cacheLife("minutes");
  else cacheLife("seconds");
  return {
    favorites: await withOfficialPosters(favorites),
    figures,
    bio: bioFromHtml(html),
    histogram: histogramFromHtml(html),
  };
}

const profileReads = new Map<string, ReturnType<typeof readProfileBundle>>();

function readSharedProfile(username: string) {
  const current = profileReads.get(username);
  if (current) return current;
  const job = readProfileBundle(username).finally(() => {
    profileReads.delete(username);
  });
  profileReads.set(username, job);
  return job;
}

export async function loadProfile(
  username: string,
  diary: Work[],
): Promise<{ favorites: Work[]; figures: ProfileFigures; bio: string | null; histogram: Tally[] }> {
  const bundle = await readSharedProfile(username);
  return {
    ...bundle,
    favorites: bundle.favorites.map((work) => withDiary(work, diary)),
  };
}
