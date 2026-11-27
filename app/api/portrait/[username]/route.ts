import { cacheLife } from "next/cache";
import { NextResponse } from "next/server";
import { fetchAvatar } from "@/lib/diary";
import { USERNAME } from "@/lib/text";

type PortraitRoute = { params: Promise<{ username: string }> };

export async function GET(_request: Request, context: PortraitRoute) {
  const { username } = await context.params;
  const name = username.trim().toLowerCase();
  if (!USERNAME.test(name)) return NextResponse.json({ avatarUrl: null });
  const avatarUrl = await cachedAvatar(name);
  return NextResponse.json({ avatarUrl });
}

async function cachedAvatar(username: string) {
  "use cache";
  cacheLife("hours");
  return fetchAvatar(username);
}
