import type { Turn } from "./types";

async function speak(text: string, voice: string): Promise<Buffer> {
  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`,
    {
      method: "POST",
      headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY ?? "", "content-type": "application/json" },
      body: JSON.stringify({ text, model_id: "eleven_turbo_v2_5" }),
    }
  );
  if (!res.ok) throw new Error(`TTS error ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

// Same-format MP3 segments can be joined byte-for-byte, so no ffmpeg is needed.
export async function renderBreak(turns: Turn[]): Promise<Buffer> {
  const voices = { Alex: process.env.VOICE_ALEX ?? "", Sam: process.env.VOICE_SAM ?? "" };
  const parts = await Promise.all(turns.map((t) => speak(t.text, voices[t.host])));
  return Buffer.concat(parts);
}
