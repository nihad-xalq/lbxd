import { Suspense } from "react";
import { connection } from "next/server";
import { cacheLife } from "next/cache";
import type { Metadata } from "next";
import { MuseumView } from "@/components/Museum";
import { NotFoundView } from "@/components/NotFoundView";
import { Skeleton } from "@/components/Skeleton";
import { fetchDiary } from "@/lib/diary";
import { loadProfile } from "@/lib/favorites";
import type { Museum } from "@/lib/types";
import { USERNAME } from "@/lib/text";

type UsernamePage = { params: Promise<{ username: string }> };

export async function generateMetadata(props: UsernamePage): Promise<Metadata> {
  const { username } = await props.params;
  return { title: username };
}

export default function Page(props: UsernamePage) {
  return (
    <>
      <Suspense fallback={null}>
        <DynamicMarker />
      </Suspense>
      <Suspense fallback={<Skeleton />}>
        <Hanging params={props.params} />
      </Suspense>
    </>
  );
}

async function DynamicMarker() {
  await connection();
  return null;
}

async function Hanging({ params }: { params: Promise<{ username: string }> }) {
  const { username: raw } = await params;
  const username = raw.trim().toLowerCase();
  if (!USERNAME.test(username)) {
    return <Missing message="That name cannot be a Letterboxd diary." />;
  }
  const result = await loadDiary(username);
  if (!result.ok) return <Missing message={result.message} name={username} />;
  return (
    <Suspense fallback={<MuseumView museum={result.museum} profilePending />}>
      <WithProfile museum={result.museum} />
    </Suspense>
  );
}

async function WithProfile({ museum }: { museum: Museum }) {
  const profile = await loadProfile(museum.username, museum.works).catch(() => null);
  return (
    <MuseumView
      museum={{
        ...museum,
        bio: profile?.bio ?? null,
        favorites: profile?.favorites ?? [],
        watchedCount: profile?.figures.films ?? museum.watchedCount,
        figures: profile?.figures ?? null,
        histogram: profile?.histogram ?? [],
      }}
    />
  );
}

async function loadDiary(username: string) {
  "use cache";
  try {
    const museum = await fetchDiary(username);
    cacheLife("minutes");
    return {
      ok: true as const,
      museum: {
        ...museum,
        favorites: museum.favorites ?? [],
        figures: museum.figures ?? null,
        histogram: museum.histogram ?? [],
      },
    };
  } catch (error) {
    cacheLife("seconds");
    return {
      ok: false as const,
      message: error instanceof Error ? error.message : "The diary could not be read.",
    };
  }
}

function Missing({ message, name }: { message: string; name?: string }) {
  return (
    <NotFoundView
      eyebrow="Not on the sign"
      title={name ? `${name} isn't up there.` : "This screen is dark."}
      text={message}
    />
  );
}
