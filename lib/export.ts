import JSZip from "jszip";
import Papa from "papaparse";
import type { FilmList, Museum, Work } from "./types";
import { decodeEntities, filmKey, safeLink } from "./text";

type Row = Record<string, string>;

function parseTable(text: string): Row[] {
  const clean = text.replace(/^\uFEFF/, "");
  const grid = Papa.parse<string[]>(clean, { header: false, skipEmptyLines: true }).data.filter(
    (row) => row.some((cell) => cell && cell.trim()),
  );
  const headerAt = grid.findIndex((row) => row.some((cell) => cell.trim().toLowerCase() === "name"));
  if (headerAt < 0) return [];
  const headers = grid[headerAt].map((cell) => cell.trim());
  return grid.slice(headerAt + 1).map((row) => {
    const record: Row = {};
    headers.forEach((header, index) => {
      record[header] = row[index] ?? "";
    });
    return record;
  });
}

function parseProfile(text: string): { username: string; displayName: string; bio: string } {
  const grid = Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), {
    header: false,
    skipEmptyLines: true,
  }).data.filter((row) => row.some((cell) => cell && cell.trim()));
  const fields = new Map<string, string>();
  if (grid.length >= 2 && grid[0].length > 2) {
    grid[0].forEach((header, index) => {
      fields.set(header.trim().toLowerCase(), (grid[1][index] ?? "").trim());
    });
  } else {
    for (const row of grid) {
      if (row[0]) fields.set(row[0].trim().toLowerCase(), (row[1] ?? "").trim());
    }
  }
  const username = fields.get("username") || "";
  const given = fields.get("given name") || "";
  const family = fields.get("family name") || "";
  return {
    username,
    displayName: [given, family].filter(Boolean).join(" ") || username,
    bio: fields.get("bio") || "",
  };
}

function cell(row: Row, name: string): string {
  return decodeEntities((row[name] ?? "").trim());
}

function yearOf(row: Row): number | null {
  const raw = cell(row, "Year");
  if (!raw) return null;
  const year = Number(raw);
  return Number.isFinite(year) ? year : null;
}

function ratingOf(row: Row): number | null {
  const raw = cell(row, "Rating");
  if (!raw) return null;
  const rating = Number(raw);
  return Number.isFinite(rating) ? rating : null;
}

function tagsOf(row: Row): string[] {
  return cell(row, "Tags")
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function workFromRow(row: Row, id: string, liked: boolean): Work | null {
  const title = cell(row, "Name");
  if (!title) return null;
  const review = cell(row, "Review");
  return {
    id,
    title,
    year: yearOf(row),
    rating: ratingOf(row),
    liked,
    rewatch: /^yes$/i.test(cell(row, "Rewatch")),
    watchedDate: cell(row, "Watched Date") || null,
    loggedDate: cell(row, "Date") || null,
    review: review || null,
    posterUrl: null,
    link: safeLink(cell(row, "Letterboxd URI")),
    tags: tagsOf(row),
  };
}

function keptPath(path: string): boolean {
  const normalized = path.replace(/\\/g, "/");
  if (normalized.startsWith("__MACOSX/") || normalized.includes("/__MACOSX/")) return false;
  return !/(^|\/)(deleted|orphaned)\//i.test(normalized);
}

export async function parseExport(file: ArrayBuffer): Promise<Museum> {
  const zip = await JSZip.loadAsync(file);
  const paths = Object.keys(zip.files).filter((path) => keptPath(path) && !zip.files[path].dir);

  const find = (pattern: RegExp) => paths.find((path) => pattern.test(path.replace(/\\/g, "/")));

  const read = async (path: string | undefined) => {
    if (!path) return "";
    return zip.files[path].async("string");
  };

  const diaryPath = find(/(^|\/)diary\.csv$/i);
  const reviewPath = paths.find((path) => {
    const normalized = path.replace(/\\/g, "/");
    return /(^|\/)reviews\.csv$/i.test(normalized) && !/\/likes\//i.test(normalized);
  });
  const likePath = find(/likes\/films\.csv$/i);
  const ratingPath = find(/(^|\/)ratings\.csv$/i);
  const watchedPath = find(/(^|\/)watched\.csv$/i);
  const waitPath = find(/(^|\/)watchlist\.csv$/i);
  const profilePath = find(/(^|\/)profile\.csv$/i);
  const listPaths = paths.filter((path) => /(^|\/)lists\/[^/]+\.csv$/i.test(path.replace(/\\/g, "/")));

  if (!diaryPath && !reviewPath && !likePath && !ratingPath) {
    throw new Error("This zip does not look like a Letterboxd export.");
  }

  const [diaryText, reviewText, likeText, ratingText, watchedText, waitText, profileText] =
    await Promise.all([
      read(diaryPath),
      read(reviewPath),
      read(likePath),
      read(ratingPath),
      read(watchedPath),
      read(waitPath),
      read(profilePath),
    ]);

  const profile = profileText
    ? parseProfile(profileText)
    : { username: "", displayName: "", bio: "" };

  const ratings = new Map<string, number>();
  for (const row of ratingText ? parseTable(ratingText) : []) {
    const title = cell(row, "Name");
    const rating = ratingOf(row);
    if (title && rating != null) ratings.set(filmKey(title, yearOf(row)), rating);
  }

  const reviewByUri = new Map<string, string>();
  const reviewByKey = new Map<string, string>();
  const reviews: Work[] = [];
  for (const [index, row] of (reviewText ? parseTable(reviewText) : []).entries()) {
    const work = workFromRow(row, `review-${index}`, false);
    if (!work?.review) continue;
    const known = ratings.get(filmKey(work.title, work.year));
    if (work.rating == null && known != null) work.rating = known;
    reviews.push(work);
    if (work.link) reviewByUri.set(work.link, work.review);
    const watched = work.watchedDate ?? "";
    reviewByKey.set(`${filmKey(work.title, work.year)}|${watched}`, work.review);
  }

  const likedKeys = new Set<string>();
  const likes: Work[] = [];
  for (const [index, row] of (likeText ? parseTable(likeText) : []).entries()) {
    const work = workFromRow(row, `like-${index}`, true);
    if (!work) continue;
    const known = ratings.get(filmKey(work.title, work.year));
    if (known != null) work.rating = known;
    likes.push(work);
    likedKeys.add(filmKey(work.title, work.year));
  }

  const works: Work[] = [];
  for (const [index, row] of (diaryText ? parseTable(diaryText) : []).entries()) {
    const work = workFromRow(row, `diary-${index}`, false);
    if (!work) continue;
    work.liked = likedKeys.has(filmKey(work.title, work.year));
    if (work.rating == null) {
      const known = ratings.get(filmKey(work.title, work.year));
      if (known != null) work.rating = known;
    }
    const attached =
      (work.link && reviewByUri.get(work.link)) ||
      reviewByKey.get(`${filmKey(work.title, work.year)}|${work.watchedDate ?? ""}`);
    if (attached) work.review = attached;
    works.push(work);
  }

  const diaryRating = new Map<string, number>();
  for (const work of works) {
    const key = filmKey(work.title, work.year);
    if (work.rating != null && !diaryRating.has(key)) diaryRating.set(key, work.rating);
  }
  for (const like of likes) {
    if (like.rating == null) {
      const known = diaryRating.get(filmKey(like.title, like.year));
      if (known != null) like.rating = known;
    }
  }

  for (const review of reviews) {
    review.liked = likedKeys.has(filmKey(review.title, review.year));
  }

  const lists: FilmList[] = [];
  for (const path of listPaths) {
    const base = path.split("/").pop()?.replace(/\.csv$/i, "") || "List";
    const rows = parseTable(await read(path));
    lists.push({
      id: path,
      title: base,
      description: null,
      link: null,
      films: rows.flatMap((row) => {
        const title = cell(row, "Name");
        if (!title) return [];
        return [{ title, year: yearOf(row), link: safeLink(cell(row, "Letterboxd URI")) }];
      }),
    });
  }

  const waiting: Work[] = [];
  for (const [index, row] of (waitText ? parseTable(waitText) : []).entries()) {
    const work = workFromRow(row, `wait-${index}`, false);
    if (work) waiting.push(work);
  }

  const watchedRows = watchedText ? parseTable(watchedText) : [];
  const username = profile.username || "archive";

  return {
    username,
    displayName: profile.displayName || "Your archive",
    source: "archive",
    profileUrl: profile.username
      ? `https://letterboxd.com/${encodeURIComponent(profile.username)}/`
      : "https://letterboxd.com/",
    avatarUrl: null,
    bio: profile.bio || null,
    works,
    favorites: [],
    likes,
    reviews,
    lists,
    waiting,
    watchedCount: watchedRows.length || null,
    figures: null,
    histogram: [],
  };
}
