export type Track = {
  id: string; title: string; artist: string; album: string;
  year: string; genre: string; art: string; preview?: string;
};
export type Turn = { host: "Alex" | "Sam"; text: string };
export type Break = { turns: Turn[]; audioUrl: string };
export type Freq = "every" | "three" | "chill";
