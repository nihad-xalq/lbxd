"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { forgetArchive, recallArchive, rememberArchive, subscribeArchive } from "@/lib/archive-store";
import { parseExport } from "@/lib/export";
import { Signature } from "./Signature";
import { MuseumView } from "./Museum";

export function ArchiveRoom() {
  const museum = useSyncExternalStore(subscribeArchive, recallArchive, () => null);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);

  async function ingest(file: File) {
    setError(null);
    setReading(true);
    try {
      rememberArchive(await parseExport(await file.arrayBuffer()));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The export could not be read.");
    } finally {
      setReading(false);
    }
  }

  if (museum) {
    return (
      <>
        <MuseumView museum={museum} />
        <div className="archive-tools">
          <button type="button" onClick={() => forgetArchive()}>
            Clear this archive
          </button>
        </div>
      </>
    );
  }

  return (
    <div className="salon entrance-page">
      <header className="bar">
        <Link className="brand" href="/">
          Salon
        </Link>
      </header>
      <main className="entrance">
        <div className="entrance-copy">
          <p className="eyebrow">The archive</p>
          <h1>Bring the whole collection.</h1>
          <p className="lede">
            Letterboxd will make a zip of your diary, reviews, likes, lists, and watchlist.
            Salon reads it here. Nothing is uploaded.
          </p>
          <label className="file file-large">
            {reading ? "Reading the archive…" : "Choose the zip"}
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
            On Letterboxd: Settings, Data, Export your data. A refresh of a very large
            archive may ask for the file again.
          </p>
          {error ? (
            <p className="error" role="alert">
              {error}
            </p>
          ) : null}
          <p className="aside">
            <a href="https://letterboxd.com/settings/data/" target="_blank" rel="noreferrer">
              Open the export page
            </a>
          </p>
        </div>
      </main>
      <footer className="colophon">
        <Signature />
      </footer>
    </div>
  );
}
