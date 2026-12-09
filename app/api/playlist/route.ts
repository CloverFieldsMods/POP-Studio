import { NextRequest, NextResponse } from "next/server";
import type { Track } from "@/lib/types";

// Looks each "Artist - Title" line up in the free iTunes Search API (no key needed)
// to get album, year, genre, cover art and a 30-second preview.
async function lookup(line: string, i: number): Promise<Track> {
  const clean = line.replace(/^\s*\d+[.)]\s*/, "").trim();
  const parts = clean.split(/\s+[-–—]\s+/);
  const artist = parts.length > 1 ? parts[0] : "";
  const title = parts.length > 1 ? parts.slice(1).join(" - ") : parts[0];
  const r = await fetch(
    `https://itunes.apple.com/search?media=music&entity=song&limit=1&term=${encodeURIComponent(parts.join(" "))}`
  ).then((x) => x.json()).catch(() => null);
  const s = r?.results?.[0];
  return {
    id: String(i), title: s?.trackName ?? title, artist: s?.artistName ?? artist,
    album: s?.collectionName ?? "", year: (s?.releaseDate ?? "").slice(0, 4),
    genre: s?.primaryGenreName ?? "Music",
    art: (s?.artworkUrl100 ?? "").replace("100x100", "800x800"), preview: s?.previewUrl,
  };
}

export async function POST(req: NextRequest) {
  const { text } = await req.json();
  const lines = String(text ?? "").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 50);
  if (!lines.length) return NextResponse.json({ error: "Paste at least one song, one per line, like: Artist - Title" }, { status: 400 });
  const tracks = await Promise.all(lines.map(lookup));
  return NextResponse.json({ name: "Your playlist", tracks });
}
