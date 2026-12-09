import { NextRequest, NextResponse } from "next/server";
import { developerToken } from "@/lib/appleToken";
import type { Track } from "@/lib/types";

export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get("url") ?? "";
  const m = url.match(/music\.apple\.com\/([a-z]{2})\/playlist\/(?:[^/]+\/)?(pl\.[\w-]+)/i);
  if (!m) return NextResponse.json({ error: "That doesn't look like an Apple Music playlist link." }, { status: 400 });
  try {
    const res = await fetch(
      `https://api.music.apple.com/v1/catalog/${m[1]}/playlists/${m[2]}?include=tracks`,
      { headers: { Authorization: `Bearer ${await developerToken()}` } }
    );
    if (!res.ok) return NextResponse.json({ error: "Apple Music couldn't find that playlist. Check that it's public." }, { status: 404 });
    const pl = (await res.json()).data[0];
    const tracks: Track[] = pl.relationships.tracks.data
      .filter((t: any) => t.type === "songs")
      .map((t: any) => ({
        id: t.id, title: t.attributes.name, artist: t.attributes.artistName,
        album: t.attributes.albumName, year: (t.attributes.releaseDate ?? "").slice(0, 4),
        genre: (t.attributes.genreNames ?? [])[0] ?? "Music",
        art: (t.attributes.artwork?.url ?? "").replace("{w}", "800").replace("{h}", "800"),
        preview: t.attributes.previews?.[0]?.url,
      }));
    return NextResponse.json({ name: pl.attributes.name, tracks });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
