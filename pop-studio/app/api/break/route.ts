import { NextRequest, NextResponse } from "next/server";
import { writeBanter } from "@/lib/llm";
import { renderBreak } from "@/lib/tts";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const { prev, next } = await req.json();
    const turns = await writeBanter(prev, next);
    const audio = await renderBreak(turns);
    return NextResponse.json({ turns, audio: audio.toString("base64") });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
