import React from "react";
import { continueRender, delayRender, staticFile } from "remotion";
import type { Tracks } from "./types";

const cache: Record<string, Promise<unknown>> = {};
const fetchJson = <T,>(url: string): Promise<T> => (cache[url] ??= fetch(url).then((r) => {
  if (!r.ok) throw new Error(`could not load ${url}: HTTP ${r.status}`);
  return r.json();
})) as Promise<T>;

/** Load JSON from the project's public dir (e.g. "tracks/walk.side.json") and hold the render until it is ready. */
export const useJson = <T,>(publicPath: string): T | null => {
  const [value, setValue] = React.useState<T | null>(null);
  const [handle] = React.useState(() => delayRender(`load ${publicPath}`));
  React.useEffect(() => {
    fetchJson<T>(staticFile(publicPath)).then((v) => { setValue(v); continueRender(handle); }).catch((e) => { throw e; });
  }, [publicPath]);
  return value;
};

export const useTracks = (publicPath: string): Tracks | null => useJson<Tracks>(publicPath);

/** Frame index into tracks for a clip started at `startFrame`: loops, or holds the last pose. */
export const frameIndex = (t: Tracks, frame: number, startFrame = 0, loop = false): number => {
  const f = Math.max(0, frame - startFrame);
  return loop ? f % t.frames : Math.min(f, t.frames - 1);
};
