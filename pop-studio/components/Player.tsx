"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Break, Freq, Track } from "@/lib/types";

declare global { interface Window { MusicKit: any } }

const FREQS: { id: Freq; label: string }[] = [
  { id: "every", label: "Every song" },
  { id: "three", label: "Every 3 songs" },
  { id: "chill", label: "Chill mode" },
];

type Phase = "idle" | "track" | "loading" | "break";

export default function Player() {
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [tracks, setTracks] = useState<Track[]>([]);
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>("idle");
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [freq, setFreq] = useState<Freq>("every");
  const [brk, setBrk] = useState<Break | null>(null);
  const [turn, setTurn] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mkReady, setMkReady] = useState(false);
  const [mkOn, setMkOn] = useState(false);

  const audio = useRef<HTMLAudioElement>(null);
  const mk = useRef<any>(null);
  const cache = useRef(new Map<number, Promise<Break | null>>());
  const live = useRef({ tracks, idx, phase, freq, brk });
  live.current = { tracks, idx, phase, freq, brk };
  const transcriptEnd = useRef<HTMLDivElement>(null);

  /* ---------- MusicKit (optional: full tracks after sign-in) ---------- */
  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const { token } = await (await fetch("/api/token")).json();
        if (!token) return;
        const s = document.createElement("script");
        s.src = "https://js-cdn.music.apple.com/musickit/v3/musickit.js";
        s.async = true;
        s.onload = async () => {
          const MK = window.MusicKit;
          const inst = await MK.configure({ developerToken: token, app: { name: "POP Studio", build: "1.0" } });
          if (dead) return;
          mk.current = inst;
          inst.addEventListener("playbackStateDidChange", (e: any) => {
            if (e.state === MK.PlaybackStates.completed && live.current.phase === "track" && inst.isAuthorized) trackEnded();
          });
          inst.addEventListener("playbackTimeDidChange", (e: any) => {
            if (live.current.phase === "track" && inst.isAuthorized && e.currentPlaybackDuration)
              setProgress(e.currentPlaybackTime / e.currentPlaybackDuration);
          });
          setMkReady(true);
          setMkOn(!!inst.isAuthorized);
        };
        document.body.appendChild(s);
      } catch { /* previews still work */ }
    })();
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connect = async () => {
    try { await mk.current.authorize(); setMkOn(!!mk.current.isAuthorized); }
    catch { setError("Apple Music sign-in was cancelled."); }
  };

  /* ---------- Banter ---------- */
  const wants = (n: number) => live.current.freq === "every" || (live.current.freq === "three" && n % 3 === 0);

  const getBreak = (n: number) => {
    if (!cache.current.has(n)) {
      const { tracks } = live.current;
      cache.current.set(
        n,
        fetch("/api/break", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ prev: tracks[n - 1] ?? null, next: tracks[n] }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => d && {
            turns: d.turns,
            audioUrl: URL.createObjectURL(new Blob([Uint8Array.from(atob(d.audio), (c) => c.charCodeAt(0))], { type: "audio/mpeg" })),
          })
          .catch(() => null)
      );
    }
    return cache.current.get(n)!;
  };

  /* ---------- Playback engine ---------- */
  const playTrack = useCallback(async (i: number) => {
    const t = live.current.tracks[i];
    if (!t) { setPhase("idle"); setPlaying(false); return; }
    live.current.idx = i; live.current.phase = "track";
    setIdx(i); setPhase("track"); setBrk(null); setProgress(0);
    if (i + 1 < live.current.tracks.length && wants(i + 1)) getBreak(i + 1); // prefetch while this song plays
    try {
      if (mk.current?.isAuthorized) {
        audio.current?.pause();
        await mk.current.setQueue({ song: t.id });
        await mk.current.play();
      } else if (t.preview && audio.current) {
        audio.current.src = t.preview;
        await audio.current.play();
      } else { trackEnded(); return; }
      setPlaying(true);
    } catch { setPlaying(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const playBreak = async (n: number) => {
    live.current.idx = n; live.current.phase = "break";
    setIdx(n); setPhase("loading"); setBrk(null); setProgress(0); setTurn(0);
    const b = await getBreak(n);
    if (!b) { playTrack(n); return; }
    setBrk(b); setPhase("break");
    audio.current!.src = b.audioUrl;
    try { await audio.current!.play(); setPlaying(true); } catch { setPlaying(false); }
  };

  function trackEnded() {
    const n = live.current.idx + 1;
    if (n >= live.current.tracks.length) { setPhase("idle"); setPlaying(false); return; }
    wants(n) ? playBreak(n) : playTrack(n);
  }

  const onAudioEnded = () => {
    if (live.current.phase === "break") playTrack(live.current.idx);
    else if (live.current.phase === "track") trackEnded();
  };

  const onTimeUpdate = () => {
    const a = audio.current!;
    if (!a.duration) return;
    const f = a.currentTime / a.duration;
    setProgress(f);
    const b = live.current.brk;
    if (live.current.phase === "break" && b) {
      const total = b.turns.reduce((s, t) => s + t.text.length, 0);
      let acc = 0, active = 0;
      for (let k = 0; k < b.turns.length; k++) { acc += b.turns[k].text.length / total; active = k; if (f <= acc) break; }
      setTurn(active);
    }
  };

  useEffect(() => { transcriptEnd.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [turn, brk]);

  const togglePlay = () => {
    const useMk = live.current.phase === "track" && mk.current?.isAuthorized;
    if (live.current.phase === "idle") return playTrackOrIntro(0);
    if (playing) { useMk ? mk.current.pause() : audio.current?.pause(); setPlaying(false); }
    else { useMk ? mk.current.play() : audio.current?.play(); setPlaying(true); }
  };

  const skip = () => {
    if (live.current.phase === "break" || live.current.phase === "loading") playTrack(live.current.idx);
    else { audio.current?.pause(); mk.current?.isAuthorized && mk.current.pause(); trackEnded(); }
  };

  const playTrackOrIntro = (i: number) => (i === 0 && wants(0) ? playBreak(0) : playTrack(i));

  const load = async (e: React.FormEvent) => {
    e.preventDefault(); setError(""); setBusy(true);
    try {
      const res = await fetch(`/api/playlist?url=${encodeURIComponent(url)}`);
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      cache.current.clear(); setTracks(d.tracks); setName(d.name); setIdx(0); setPhase("idle"); setBrk(null);
      live.current.tracks = d.tracks;
    } catch (err: any) { setError(err.message); }
    setBusy(false);
  };

  /* ---------- UI ---------- */
  const cur = tracks[idx];
  const host = phase === "break" && brk ? brk.turns[turn]?.host : null;
  const glow = host === "Alex" ? "#FFB020" : host === "Sam" ? "#5EEAD4" : "#3A2F4A";
  const upNext = tracks.map((t, i) => ({ t, i })).filter(({ i }) => i > (phase === "break" || phase === "loading" ? idx - 1 : idx)).slice(0, 8);

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-5 pb-32 pt-8">
      <audio ref={audio} onEnded={onAudioEnded} onTimeUpdate={onTimeUpdate} />
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-3xl font-extrabold tracking-tight">POP Studio</h1>
        <div className="flex items-center gap-3 text-sm text-mute">
          <span className="flex items-center gap-2">
            <span className={`h-2.5 w-2.5 rounded-full ${host ? "bg-red-500 shadow-[0_0_12px_#ef4444]" : "bg-line"}`} />
            {host ? "On air" : "Off air"}
          </span>
          {mkReady && (
            <button onClick={connect} disabled={mkOn} className="rounded-full border border-line px-3 py-1.5 hover:border-mute disabled:opacity-60">
              {mkOn ? "Apple Music connected" : "Connect Apple Music"}
            </button>
          )}
        </div>
      </header>

      <form onSubmit={load} className="mt-8 flex flex-col gap-3 sm:flex-row">
        <input
          value={url} onChange={(e) => setUrl(e.target.value)} required
          placeholder="Paste an Apple Music playlist link"
          className="flex-1 rounded-xl border border-line bg-panel px-4 py-3 outline-none placeholder:text-mute focus:border-alex"
        />
        <button disabled={busy} className="rounded-xl bg-alex px-6 py-3 font-semibold text-booth hover:brightness-110 disabled:opacity-60">
          {busy ? "Loading…" : "Load playlist"}
        </button>
      </form>
      {error && <p role="alert" className="mt-3 text-sm text-red-400">{error}</p>}

      {!tracks.length ? (
        <p className="mt-24 max-w-md font-display text-4xl font-bold leading-tight text-line">
          Paste a playlist and Alex and Sam will host it.
        </p>
      ) : (
        <div className="mt-10 grid gap-8 lg:grid-cols-[1.1fr_1fr]">
          <section>
            <p className="mb-3 text-sm text-mute">{name} · {tracks.length} songs</p>
            <motion.div animate={{ boxShadow: `0 0 90px -10px ${glow}88` }} transition={{ duration: 0.6 }} className="overflow-hidden rounded-3xl bg-panel">
              {cur && <img src={cur.art} alt={`${cur.album} cover`} className="aspect-square w-full object-cover" />}
            </motion.div>

            <div className="mt-6 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 className="truncate font-display text-3xl font-bold">{cur?.title}</h2>
                <p className="truncate text-mute">{cur?.artist} · {cur?.album}{cur?.year && ` (${cur.year})`}</p>
              </div>
              <div className="flex shrink-0 gap-2 text-sm">
                {(["Alex", "Sam"] as const).map((h) => (
                  <span key={h} className={`rounded-full border px-3 py-1 transition ${host === h ? (h === "Alex" ? "border-alex text-alex" : "border-sam text-sam") : "border-line text-mute"}`}>{h}</span>
                ))}
              </div>
            </div>

            <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={Math.round(progress * 100)}>
              <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${progress * 100}%`, background: host === "Sam" ? "#5EEAD4" : "#FFB020" }} />
            </div>
            <p className="mt-2 text-sm text-mute">
              {phase === "loading" ? "The hosts are getting their notes together…" : phase === "break" ? "Hosts talking" : phase === "track" ? (mkOn ? "Playing full track" : "Playing 30-second preview") : "Press play to start the show"}
            </p>
          </section>

          <section className="flex flex-col gap-6">
            <div className="h-72 overflow-y-auto rounded-2xl border border-line bg-panel p-5">
              {brk ? (
                <ul className="space-y-4">
                  <AnimatePresence initial={false}>
                    {brk.turns.map((t, k) => (
                      <motion.li key={k} animate={{ opacity: k === turn ? 1 : 0.4 }} className="leading-relaxed">
                        <span className={`mr-2 font-display font-bold ${t.host === "Alex" ? "text-alex" : "text-sam"}`}>{t.host}</span>
                        {t.text}
                        {k === turn && <div ref={transcriptEnd} />}
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
              ) : (
                <p className="text-mute">Transcripts appear here whenever the hosts take the mic.</p>
              )}
            </div>

            <div>
              <h3 className="mb-3 font-display text-lg font-bold">Up next</h3>
              <ul className="space-y-1">
                {upNext.map(({ t, i }) => (
                  <li key={t.id + i}>
                    <button onClick={() => playTrack(i)} className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-panel">
                      <img src={t.art.replace("800", "120").replace("800", "120")} alt="" className="h-11 w-11 rounded-lg object-cover" />
                      <span className="min-w-0">
                        <span className="block truncate">{t.title}</span>
                        <span className="block truncate text-sm text-mute">{t.artist}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>
      )}

      {tracks.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 border-t border-line bg-booth/90 backdrop-blur">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div className="flex items-center gap-3">
              <button onClick={togglePlay} aria-label={playing ? "Pause" : "Play"} className="grid h-12 w-12 place-items-center rounded-full bg-alex text-booth hover:brightness-110">
                {playing ? "❚❚" : "▶"}
              </button>
              <button onClick={skip} disabled={phase === "idle"} aria-label="Skip" className="rounded-full border border-line px-4 py-2 hover:border-mute disabled:opacity-40">Skip</button>
            </div>
            <div role="radiogroup" aria-label="Banter frequency" className="flex rounded-full border border-line p-1 text-sm">
              {FREQS.map((f) => (
                <button key={f.id} role="radio" aria-checked={freq === f.id} onClick={() => setFreq(f.id)}
                  className={`rounded-full px-4 py-1.5 transition ${freq === f.id ? "bg-line text-white" : "text-mute hover:text-white"}`}>
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
