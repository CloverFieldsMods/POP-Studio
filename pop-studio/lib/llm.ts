import type { Track, Turn } from "./types";

const SYSTEM = `You write short radio-show banter between two co-hosts.
Alex: enthusiastic music historian. Shares trivia, sampling history, behind-the-scenes facts.
Sam: witty co-host. Reacts, asks questions, adds cultural context.
Rules: 4 to 6 alternating turns, 55-80 words total (about 25 seconds spoken). Natural, funny, no stage directions.
Only state facts you are confident about; if unsure, talk about the vibe instead of inventing details.
Say what just played, tease what comes next. Output ONLY a JSON array like [{"host":"Alex","text":"..."}].`;

export async function writeBanter(prev: Track | null, next: Track): Promise<Turn[]> {
  const desc = (t: Track) => `"${t.title}" by ${t.artist} (${t.album}, ${t.year}, ${t.genre})`;
  const user = prev
    ? `Just played: ${desc(prev)}\nUp next: ${desc(next)}`
    : `Opening the show. First track up: ${desc(next)}`;
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY ?? "",
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.LLM_MODEL || "claude-sonnet-4-5",
      max_tokens: 500, system: SYSTEM,
      messages: [{ role: "user", content: user }],
    }),
  });
  if (!res.ok) throw new Error(`LLM error ${res.status}`);
  const data = await res.json();
  const raw: string = data.content?.[0]?.text ?? "[]";
  const turns = JSON.parse(raw.replace(/```json|```/g, "").trim()) as Turn[];
  return turns.filter((t) => (t.host === "Alex" || t.host === "Sam") && t.text);
}
