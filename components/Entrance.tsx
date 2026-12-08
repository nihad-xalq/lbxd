"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Signature } from "@/components/Signature";
import { USERNAME } from "@/lib/text";

export function Entrance() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  function enter(event: React.FormEvent) {
    event.preventDefault();
    const username = name.trim().toLowerCase().replace(/^@/, "");
    if (!USERNAME.test(username)) {
      setError("Letterboxd names are letters, numbers, and underscores.");
      return;
    }
    setError(null);
    router.push(`/u/${username}`);
  }

  return (
    <div className="salon entrance-page">
      <div className="aurora" aria-hidden="true">
        <span className="orb orb-a" />
        <span className="orb orb-b" />
        <span className="orb orb-c" />
      </div>
      <header className="bar">
        <span className="brand">myboxdmuseum</span>
        <span className="live-pill">Now playing</span>
      </header>
      <main className="entrance">
        <div className="entrance-copy">
          <p className="eyebrow">Your cinema sign</p>
          <h1>
            Your films,
            <br />
            <em>in lights.</em>
          </h1>
          <p className="lede">
            Type a Letterboxd name. Favorites, ratings, and the latest watches light up.
          </p>
          <form onSubmit={enter}>
            <label htmlFor="username">Letterboxd name</label>
            <div className="name-row">
              <input
                id="username"
                name="username"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder="username"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
              <button type="submit">Open</button>
            </div>
          </form>
          <ul className="hero-pills">
            <li>Favorite four</li>
            <li>Rating skyline</li>
            <li>Latest watches</li>
          </ul>
          {error ? (
            <p className="error" role="alert">
              {error}
            </p>
          ) : null}
        </div>
        {/* <div className="entrance-rail" aria-hidden="true">
          <span className="ghost lg">
            <span className="ghost-index">01</span>
            <span className="ghost-title">Faves</span>
          </span>
          <span className="ghost md">
            <span className="ghost-index">02</span>
            <span className="ghost-title">Ratings</span>
          </span>
          <span className="ghost sm">
            <span className="ghost-index">03</span>
            <span className="ghost-title">New</span>
          </span>
        </div> */}
      </main>
      <footer className="colophon">
        <Signature />
      </footer>
    </div>
  );
}
