"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import type { FilmList, Museum, Tally, Work } from "@/lib/types";
import { Signature } from "@/components/Signature";
import { formatDate, frameSize, USERNAME } from "@/lib/text";

type Room = {
  id: string;
  index: string;
  title: string;
  text: string;
};

export function MuseumView({
  museum,
  profilePending = false,
}: {
  museum: Museum;
  profilePending?: boolean;
}) {
  const [open, setOpen] = useState<Work | null>(null);
  const [fetchedAvatar, setFetchedAvatar] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const avatar = museum.avatarUrl || fetchedAvatar;

  useEffect(() => {
    if (museum.avatarUrl || museum.source !== "archive" || !USERNAME.test(museum.username)) return;
    let live = true;
    fetch(`/api/portrait/${museum.username}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { avatarUrl?: string | null } | null) => {
        if (live && data?.avatarUrl) setFetchedAvatar(data.avatarUrl);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [museum.avatarUrl, museum.source, museum.username]);

  useEffect(() => {
    document.title = `${museum.displayName} · Salon`;
  }, [museum.displayName]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const favorites = museum.favorites ?? [];
  const figures = museum.figures ?? null;
  const profileBase = museum.profileUrl.endsWith("/") ? museum.profileUrl : `${museum.profileUrl}/`;
  const rooms: Room[] = [];
  const push = (id: string, title: string, text: string) => {
    rooms.push({ id, index: String(rooms.length + 1).padStart(2, "0"), title, text });
  };

  const histogram = profilePending
    ? []
    : (museum.histogram ?? []).some((bar) => bar.count)
      ? (museum.histogram ?? [])
      : ratingsFromWorks(museum.works);
  const decadeBars = byDecade(museum.works);
  const seenBars = bySeen(museum.works);
  const showFigures =
    profilePending || histogram.some((bar) => bar.count) || decadeBars.length > 0 || seenBars.length > 0;

  if (showFigures) {
    push(
      "figures",
      "The figures",
      museum.source === "diary"
        ? "Ratings cover every film on the profile. Decades and dates are only the films in this hanging."
        : "Drawn from the diary in the export.",
    );
  }
  if (museum.works.length) {
    push(
      "hang",
      museum.source === "diary" ? "The current hang" : "The diary",
      museum.source === "diary"
        ? "Newest entries from the public feed. A like, or a rating of four and a half, takes a larger frame."
        : "Every diary entry in the export, by the year it was watched. Title plates stand in for posters.",
    );
  }
  if (museum.likes.length) {
    push(
      "liked",
      "Liked",
      museum.source === "diary"
        ? "Hearts from this same selection."
        : "Every film marked liked. Ratings come from the ratings file when it has one.",
    );
  }
  if (museum.reviews.length) {
    push(
      "writing",
      "The writing",
      museum.source === "diary"
        ? "Entries that carry a review, not only a date."
        : "Reviews from the export, in the order Letterboxd filed them.",
    );
  }
  if (museum.lists.length) {
    push(
      "lists",
      "Other exhibitions",
      museum.source === "diary"
        ? "Lists Letterboxd includes in the diary feed."
        : "Lists from the export, named as the files were named.",
    );
  }
  if (museum.waiting.length) {
    push("waiting", "The holding room", "Films still on the watchlist.");
  }

  const roomById = (id: string) => rooms.find((room) => room.id === id);

  return (
    <div className="salon">
      <header className="bar">
        <Link className="brand" href="/">
          Salon
        </Link>
        <nav className="rooms-nav" aria-label="Rooms">
          <a href="#foyer">Entrance</a>
          {favorites.length ? <a href="#favorites">Favorites</a> : null}
          {rooms.map((room) => (
            <a key={room.id} href={`#${room.id}`}>
              {room.title}
            </a>
          ))}
        </nav>
        {avatar ? (
          <a
            className="bar-portrait"
            href={museum.profileUrl}
            target="_blank"
            rel="noreferrer"
            aria-label={museum.displayName}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- Letterboxd already serves the portrait */}
            <img src={avatar} alt="" />
          </a>
        ) : null}
        <a className="external" href={museum.profileUrl} target="_blank" rel="noreferrer">
          Letterboxd
        </a>
      </header>

      <section className="foyer" id="foyer">
        {profilePending ? (
          <FavoritePlaceholders />
        ) : favorites.length ? (
          <div className="favorites" id="favorites">
            <p className="eyebrow">Favorite films</p>
            <div className="favorites-row">
              {favorites.map((work, index) => (
                <FavoriteCard key={work.id} work={work} index={index} onOpen={setOpen} />
              ))}
            </div>
          </div>
        ) : null}
        <div className="identity">
          {avatar ? (
            // eslint-disable-next-line @next/next/no-img-element -- Letterboxd already serves the portrait
            <img className="portrait" src={avatar} alt="" />
          ) : null}
          <div>
        <p className="eyebrow">{museum.source === "diary" ? "A public hanging" : "From the archive"}</p>
        <h1>{museum.displayName}</h1>
        <p className="lede">
          {museum.source === "diary"
            ? "The latest entries from a public diary, hung as they stand. The feed holds about fifty. The rest of a life in films is in the export."
            : "Hung from a Letterboxd export. The file was read in this browser and is not sent on."}
        </p>
        {museum.bio ? <p className="bio">{museum.bio}</p> : profilePending ? <p className="bio shimmer-line" /> : null}
        {profilePending ? (
          <dl className="counts" aria-busy="true" aria-label="Loading profile totals">
            {["Watched", "This year", "Reviews", "Watchlist"].map((label) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  <span className="shimmer-num" />
                </dd>
              </div>
            ))}
          </dl>
        ) : figures ? (
          <dl className="counts">
            <Figure label="Watched" value={figures.films} href={`${profileBase}films/`} />
            <Figure label="This year" value={figures.thisYear} href={`${profileBase}diary/for/${new Date().getFullYear()}/`} />
            <Figure label="Reviews" value={figures.reviews} href={`${profileBase}reviews/`} />
            <Figure label="Watchlist" value={figures.watchlist} href={`${profileBase}watchlist/`} />
          </dl>
        ) : null}
        <p className="eyebrow hang-note">{museum.source === "diary" ? "In this hanging" : "In the archive"}</p>
        <dl className="counts counts-hang">
          <Count label="On the wall" value={museum.works.length} href="#hang" />
          <Count label="Liked" value={museum.likes.length} href="#liked" />
          <Count label="Writing" value={museum.reviews.length} href="#writing" />
          {!figures && museum.watchedCount ? (
            <div>
              <dt>Watched</dt>
              <dd>{museum.watchedCount.toLocaleString("en-GB")}</dd>
            </div>
          ) : null}
        </dl>
        {museum.source === "diary" ? (
          <p className="aside">
            <Link href="/archive">Bring an export</Link>
            <span aria-hidden="true"> · </span>
            <a href="https://letterboxd.com/settings/data/" target="_blank" rel="noreferrer">
              Get it from Letterboxd
            </a>
          </p>
        ) : (
          <p className="aside">
            <Link href="/">Hang a public diary</Link>
          </p>
        )}
          </div>
        </div>
      </section>

      {showFigures ? (
        <RoomBlock room={roomById("figures")!}>
          <div className="charts">
            {profilePending ? (
              <figure className="chart-card chart-wide" aria-busy="true">
                <figcaption>
                  <h3>How the ratings fall</h3>
                  <p className="loading-status chart-loading-status">
                    <span className="loading-dot" aria-hidden="true" />
                    Fetching the profile
                  </p>
                </figcaption>
                <div className="chart-up chart-pending">
                  {[18, 8, 28, 40, 55, 36, 72, 48, 100, 22].map((height, index) => (
                    <span key={index} className="chart-pending-bar" style={{ height: `${height}%` }} />
                  ))}
                </div>
              </figure>
            ) : histogram.some((bar) => bar.count) ? (
              <figure className="chart-card chart-wide">
                <figcaption>
                  <h3>How the ratings fall</h3>
                  <p>{museum.histogram?.length ? "Every rated film." : "Ratings in this selection."}</p>
                </figcaption>
                <Upright bars={histogram} />
              </figure>
            ) : null}
            {decadeBars.length ? (
              <figure className="chart-card">
                <figcaption>
                  <h3>When they were made</h3>
                  <p>Release decades.</p>
                </figcaption>
                <Flat bars={decadeBars} />
              </figure>
            ) : null}
            {seenBars.length ? (
              <figure className="chart-card">
                <figcaption>
                  <h3>When they were seen</h3>
                  <p>{/^\d{4}$/.test(seenBars[0]?.label ?? "") ? "By year." : "By month."}</p>
                </figcaption>
                <Flat bars={seenBars} />
              </figure>
            ) : null}
          </div>
        </RoomBlock>
      ) : null}

      {museum.works.length ? (
        <RoomBlock room={roomById("hang")!}>
          {museum.source === "archive" ? (
            <YearHang works={museum.works} onOpen={setOpen} />
          ) : (
            <Wall label="Current hang">
              {museum.works.map((work) => (
                <Piece key={work.id} work={work} onOpen={setOpen} />
              ))}
            </Wall>
          )}
        </RoomBlock>
      ) : (
        <section className="room">
          <header className="room-head">
            <p className="room-index">01</p>
            <h2>An empty wall</h2>
            <p>Nothing in this diary has been logged yet.</p>
          </header>
        </section>
      )}

      {museum.likes.length ? (
        <RoomBlock room={roomById("liked")!}>
          <Wall label="Liked films">
            {museum.likes.map((work) => (
              <Piece key={work.id} work={work} onOpen={setOpen} />
            ))}
          </Wall>
        </RoomBlock>
      ) : null}

      {museum.reviews.length ? (
        <RoomBlock room={roomById("writing")!}>
          <div className="reading">
            {museum.reviews.map((work) => {
              const preview = reviewPreview(work.review);
              return (
                <article key={work.id} className="essay">
                  <button type="button" onClick={() => setOpen(work)}>
                    <span className="essay-still">
                      {work.posterUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- Letterboxd already serves a cropped poster
                        <img src={work.posterUrl} alt="" />
                      ) : (
                        <span className="essay-year">{work.year ?? "—"}</span>
                      )}
                    </span>
                    <span className="essay-body">
                      <span className="essay-title">{work.title}</span>
                      <Meta work={work} />
                      <span
                        className={
                          preview.marked
                            ? `excerpt${preview.short ? " excerpt-short" : ""}`
                            : `excerpt excerpt-mark${preview.short ? " excerpt-short" : ""}`
                        }
                      >
                        {preview.text}
                      </span>
                      {preview.truncated ? <span className="essay-more">Read the rest</span> : null}
                    </span>
                  </button>
                </article>
              );
            })}
          </div>
        </RoomBlock>
      ) : null}

      {museum.lists.length ? (
        <RoomBlock room={roomById("lists")!}>
          <Wall label="Lists">
            {museum.lists.map((list) => (
              <Vitrine key={list.id} list={list} />
            ))}
          </Wall>
        </RoomBlock>
      ) : null}

      {museum.waiting.length ? (
        <RoomBlock room={roomById("waiting")!}>
          <Wall label="Watchlist">
            {museum.waiting.map((work) => (
              <Piece key={work.id} work={work} onOpen={setOpen} />
            ))}
          </Wall>
        </RoomBlock>
      ) : null}

      <footer className="colophon">
        <p>
          Salon reads a public Letterboxd feed, or a zip you already downloaded. It is not
          Letterboxd.
        </p>
        <Signature />
      </footer>

      <dialog
        ref={dialogRef}
        className="label"
        aria-labelledby="label-title"
        onClose={() => setOpen(null)}
        onClick={(event) => {
          if (event.target === dialogRef.current) dialogRef.current?.close();
        }}
      >
        {open ? (
          <div className="label-sheet">
            <button type="button" className="close" aria-label="Close" onClick={() => dialogRef.current?.close()}>
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M3.2 3.2 12.8 12.8M12.8 3.2 3.2 12.8" />
              </svg>
            </button>
            {open.posterUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- Letterboxd already serves a cropped poster
              <img src={open.posterUrl} alt="" />
            ) : null}
            <p className="eyebrow">Wall label</p>
            <h3 id="label-title">{open.title}</h3>
            <Meta work={open} />
            {open.tags.length ? <p className="tags">{open.tags.join(" · ")}</p> : null}
            {open.review ? <p className="label-review">{open.review}</p> : <p className="quiet">No writing on this one.</p>}
            {open.link ? (
              <a className="external" href={open.link} target="_blank" rel="noreferrer">
                View on Letterboxd
              </a>
            ) : null}
          </div>
        ) : null}
      </dialog>
    </div>
  );
}

function Upright({ bars }: { bars: Tally[] }) {
  const peak = Math.max(...bars.map((bar) => bar.count), 1);
  return (
    <div className="chart-up" role="img" aria-label={bars.map((bar) => `${bar.label}: ${bar.count}`).join(", ")}>
      {bars.map((bar) => (
        <div key={bar.label} className="chart-col">
          <span className="chart-track">
            <span
              className={bar.count ? "chart-stack" : "chart-stack is-empty"}
              style={{ ["--h" as string]: `${(bar.count / peak) * 100}%` }}
            >
              {bar.count ? <span className="chart-count">{bar.count}</span> : null}
              <span className="chart-fill" />
            </span>
          </span>
          <span className="chart-label">{bar.label}</span>
        </div>
      ))}
    </div>
  );
}

function Flat({ bars }: { bars: Tally[] }) {
  const peak = Math.max(...bars.map((bar) => bar.count), 1);
  return (
    <div className="chart-flat" role="img" aria-label={bars.map((bar) => `${bar.label}: ${bar.count}`).join(", ")}>
      {bars.map((bar) => (
        <div key={bar.label} className="chart-row">
          <span className="chart-label">{bar.label}</span>
          <span className="chart-track">
            <span className="chart-fill" style={{ width: `${(bar.count / peak) * 100}%` }} />
          </span>
          <span className="chart-count">{bar.count}</span>
        </div>
      ))}
    </div>
  );
}

function mark(rating: number): string {
  const whole = Math.floor(rating);
  const half = rating % 1 !== 0;
  if (whole === 0) return "½";
  return half ? `${whole}½` : String(whole);
}

function ratingsFromWorks(works: Work[]): Tally[] {
  const steps = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];
  return steps.map((step) => ({
    label: mark(step),
    count: works.filter((work) => work.rating === step).length,
  }));
}

function byDecade(works: Work[]): Tally[] {
  const counts = new Map<number, number>();
  for (const work of works) {
    if (work.year == null) continue;
    const decade = Math.floor(work.year / 10) * 10;
    counts.set(decade, (counts.get(decade) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([decade, count]) => ({ label: `${decade}s`, count }));
}

function bySeen(works: Work[]): Tally[] {
  const counts = new Map<string, number>();
  for (const work of works) {
    const iso = work.watchedDate || work.loggedDate;
    const key = iso?.slice(0, 7);
    if (!key || !/^\d{4}-\d{2}$/.test(key)) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const months = [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  if (months.length > 14) {
    const years = new Map<string, number>();
    for (const [key, count] of months) {
      const year = key.slice(0, 4);
      years.set(year, (years.get(year) ?? 0) + count);
    }
    return [...years.entries()].map(([label, count]) => ({ label, count }));
  }
  return months.map(([key, count]) => {
    const date = new Date(Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 1));
    const label = new Intl.DateTimeFormat("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" }).format(date);
    return { label, count };
  });
}

function Figure({ label, value, href }: { label: string; value: number | null; href: string }) {
  if (value == null) return null;
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        <a href={href} target="_blank" rel="noreferrer">
          {value.toLocaleString("en-GB")}
        </a>
      </dd>
    </div>
  );
}

function Count({ label, value, href }: { label: string; value: number; href: string }) {
  if (!value) return null;
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        <a href={href}>{value.toLocaleString("en-GB")}</a>
      </dd>
    </div>
  );
}

function RoomBlock({ room, children }: { room: Room; children: ReactNode }) {
  return (
    <section className="room" id={room.id}>
      <header className="room-head">
        <p className="room-index">{room.index}</p>
        <h2>{room.title}</h2>
        <p>{room.text}</p>
      </header>
      {children}
    </section>
  );
}

function YearHang({ works, onOpen }: { works: Work[]; onOpen: (work: Work) => void }) {
  const groups = new Map<string, Work[]>();
  for (const work of works) {
    const year = (work.watchedDate || work.loggedDate || "").slice(0, 4) || "Undated";
    const list = groups.get(year) ?? [];
    list.push(work);
    groups.set(year, list);
  }
  const years = [...groups.keys()].sort((a, b) => {
    if (a === "Undated") return 1;
    if (b === "Undated") return -1;
    return Number(b) - Number(a);
  });

  return (
    <>
      {years.length > 1 ? (
        <nav className="year-index" aria-label="Years">
          {years.map((year) => (
            <a key={year} href={`#year-${year}`}>
              {year}
            </a>
          ))}
        </nav>
      ) : null}
      {years.map((year) => (
        <div key={year} className="year-wing" id={`year-${year}`}>
          <p className="year-mark">
            <span>{year}</span>
            <em>
              {groups.get(year)!.length.toLocaleString("en-GB")}{" "}
              {groups.get(year)!.length === 1 ? "film" : "films"}
            </em>
          </p>
          <Wall label={`${year} diary`}>
            {groups.get(year)!.map((work) => (
              <Piece key={work.id} work={work} onOpen={onOpen} />
            ))}
          </Wall>
        </div>
      ))}
    </>
  );
}

function Wall({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (direction: number) => {
    const wall = ref.current;
    if (!wall) return;
    wall.scrollBy({ left: direction * Math.max(wall.clientWidth * 0.72, 280), behavior: "smooth" });
  };

  return (
    <div className="wall-wrap">
      <div className="wall" ref={ref} tabIndex={0} aria-label={label}>
        {children}
      </div>
      <div className="wall-nav">
        <button type="button" onClick={() => scroll(-1)} aria-label={`Earlier on ${label}`}>
          ←
        </button>
        <button type="button" onClick={() => scroll(1)} aria-label={`Further along ${label}`}>
          →
        </button>
      </div>
    </div>
  );
}

function FavoritePlaceholders() {
  return (
    <div className="favorites" id="favorites" aria-busy="true" aria-live="polite">
      <p className="eyebrow">Favorite films</p>
      <div className="favorites-row">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="fav-card">
            <div className="fav-pending">
              <span className="fav-still shimmer" />
              <span className="fav-copy">
                <span className="shimmer-line" />
                <span className="shimmer-line short" />
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function FavoriteCard({
  work,
  index,
  onOpen,
}: {
  work: Work;
  index: number;
  onOpen: (work: Work) => void;
}) {
  const [broken, setBroken] = useState(false);
  return (
    <article className="fav-card">
      <button type="button" onClick={() => onOpen(work)}>
        <span className="fav-still">
          <span className="fav-index">{index + 1}</span>
          {work.posterUrl && !broken ? (
            // eslint-disable-next-line @next/next/no-img-element -- Letterboxd already serves a cropped poster
            <img src={work.posterUrl} alt="" onError={() => setBroken(true)} />
          ) : (
            <span className="fav-plate">{work.year ?? "—"}</span>
          )}
        </span>
        <span className="fav-copy">
          <span className="fav-title">{work.title}</span>
          {work.year ? <span className="fav-year">{work.year}</span> : null}
        </span>
      </button>
    </article>
  );
}

function Piece({ work, onOpen }: { work: Work; onOpen: (work: Work) => void }) {
  const size = frameSize(work);
  return (
    <article className={`piece piece-${size}`}>
      <button type="button" onClick={() => onOpen(work)}>
        <span className="mat">
          {work.posterUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- Letterboxd already serves a cropped poster
            <img src={work.posterUrl} alt="" />
          ) : (
            <span className="plate">
              <span className="plate-kicker">{work.year ?? ""}</span>
              <span className="plate-title">{work.title}</span>
            </span>
          )}
        </span>
        <span className="caption">
          <span className="caption-title">{work.title}</span>
          <Meta work={work} />
        </span>
      </button>
    </article>
  );
}

function Meta({ work }: { work: Work }) {
  const watched = formatDate(work.watchedDate);
  return (
    <span className="meta">
      {work.year ? <span>{work.year}</span> : null}
      {watched ? <span>{watched}</span> : null}
      {work.rewatch ? <span>Again</span> : null}
      {work.liked ? <span>Liked</span> : null}
      {work.rating == null && !watched && !work.liked ? null : <Stars rating={work.rating} />}
    </span>
  );
}

function Stars({ rating }: { rating: number | null }) {
  if (rating == null) return <span className="unrated">Unrated</span>;
  return (
    <span className="stars" aria-label={`${rating} out of 5`}>
      {[1, 2, 3, 4, 5].map((step) => {
        const fill = Math.min(1, Math.max(0, rating - (step - 1)));
        return <i key={step} style={{ ["--fill" as string]: String(fill) }} />;
      })}
    </span>
  );
}

function Vitrine({ list }: { list: FilmList }) {
  return (
    <article className="vitrine">
      <h3>{list.title}</h3>
      {list.description ? <p>{list.description}</p> : null}
      {list.films.length ? (
        <ol>
          {list.films.map((film, index) => (
            <li key={`${film.title}-${index}`}>
              {film.link ? (
                <a href={film.link} target="_blank" rel="noreferrer">
                  {film.title}
                </a>
              ) : (
                film.title
              )}
              {film.year ? <span>{film.year}</span> : null}
            </li>
          ))}
        </ol>
      ) : (
        <p className="quiet">The feed names the list and not its films.</p>
      )}
      {list.link ? (
        <a className="external" href={list.link} target="_blank" rel="noreferrer">
          Open the list
        </a>
      ) : null}
    </article>
  );
}

function reviewPreview(review: string | null): { text: string; truncated: boolean; short: boolean; marked: boolean } {
  if (!review) return { text: "", truncated: false, short: true, marked: true };
  const flat = review.replace(/\s+/g, " ").trim();
  const truncated = flat.length > 220;
  const text = truncated ? `${flat.slice(0, 217).trimEnd()}…` : flat;
  return {
    text,
    truncated,
    short: flat.length <= 96,
    marked: /^["“']/.test(flat),
  };
}
