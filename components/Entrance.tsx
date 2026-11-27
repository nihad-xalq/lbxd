"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Signature } from "@/components/Signature";
import { rememberArchive } from "@/lib/archive-store";
import { parseExport } from "@/lib/export";
import { USERNAME } from "@/lib/text";

const EXAMPLE = "weristnihad";

export function Entrance() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);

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

  async function ingest(file: File) {
    setError(null);
    setReading(true);
    try {
      const museum = await parseExport(await file.arrayBuffer());
      rememberArchive(museum);
      router.push("/archive");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The export could not be read.");
    } finally {
      setReading(false);
    }
  }

  return (
    <div className="salon entrance-page">
      <header className="bar">
        <span className="brand">Salon</span>
        <a className="external" href="/archive">
          Archive
        </a>
      </header>
      <main className="entrance">
        <div className="entrance-copy">
          <p className="eyebrow">A museum of a diary</p>
          <h1>
            Hang a <em>diary.</em>
          </h1>
          <p className="lede">
            Type a Letterboxd name. The latest films, likes, and writing go up on the wall.
            A full collection comes from the export, read here and kept here.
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
              <button type="submit">Enter</button>
            </div>
          </form>
          <p className="aside">
            <a href={`/u/${EXAMPLE}`}>See a public diary</a>
          </p>
          <div
            className={dragging ? "drop drop-hot" : "drop"}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              const file = event.dataTransfer.files?.[0];
              if (file) void ingest(file);
            }}
          >
            <p>{reading ? "Reading the archive…" : "Or drop a Letterboxd export."}</p>
            <label className="file">
              Choose the zip
              <input
                type="file"
                accept=".zip,application/zip"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void ingest(file);
                }}
              />
            </label>
            <p className="quiet">
              Settings, then Data, then Export your data. The zip stays in this browser.
            </p>
          </div>
          {error ? (
            <p className="error" role="alert">
              {error}
            </p>
          ) : null}
        </div>
        <div className="entrance-rail" aria-hidden="true">
          <span className="ghost lg" />
          <span className="ghost md" />
          <span className="ghost sm" />
        </div>
      </main>
      <footer className="colophon">
        <Signature />
      </footer>
    </div>
  );
}
