import React, { useEffect, useState } from "react";
import { AbsoluteFill, Audio, OffthreadVideo, staticFile, useCurrentFrame, delayRender, continueRender } from "remotion";

// The text layer of the pixel battle intro: everything the engine would have baked in (name plates, captions, counts, toll,
// callouts) comes from meta.json as exact positions, redrawn here crisp at 1080x1920; plus Hindi subtitles and the call to action.
const EN = '"Avenir Next Condensed","Avenir Next","Helvetica Neue",Arial,sans-serif';
const HI = '"Kohinoor Devanagari","Devanagari Sangam MN","Devanagari MT",sans-serif';
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const win = (t: number, t0: number, t1: number, f = 0.4) => Math.min(clamp((t - t0) / f), clamp((t1 - t) / f));
const rgb = (c: number[]) => `rgb(${c[0]},${c[1]},${c[2]})`;

const useData = (dir: string) => {
  const [d, set] = useState<any>(null);
  const [h] = useState(() => delayRender("data"));
  useEffect(() => {
    Promise.all([fetch(staticFile(`${dir}/meta.json`)).then((r) => r.json()), fetch(staticFile(`${dir}/scenario.json`)).then((r) => r.json())]).then(([m, sc]) => { set({ m, sc }); continueRender(h); });
  }, [h, dir]);
  return d;
};

// the narration, cut into short phrases; each word lights up as it is spoken (timed by its share of the line's characters)
const chunks = (text: string) => {
  const words = text.split(/\s+/).filter(Boolean), out: { w: string; i: number }[][] = []; let cur: { w: string; i: number }[] = [];
  words.forEach((w, i) => { cur.push({ w, i }); if (/[।,:!?]$/.test(w) || cur.length >= 5) { out.push(cur); cur = []; } });
  if (cur.length) out.push(cur);
  return out.map((c) => (c.length === 1 && out.length > 1 ? c : c));
};

export const Intro: React.FC<{ dir?: string }> = ({ dir = "intro" }) => {
  const frame = useCurrentFrame(), data = useData(dir);
  if (!data) return <AbsoluteFill style={{ background: "#000" }} />;
  const { m, sc } = data, S = 1080 / sc.meta.width, t = frame / sc.meta.fps, DUR = sc.meta.duration;
  const fm = m.fm[Math.min(frame, m.fm.length - 1)], tx: any[] = fm[4] ?? [], zi: number = fm[5] ?? 0, zoomed = (fm[3] ?? 1) > 1.02;
  const fade = Math.min(clamp(t / sc.meta.fadeIn), clamp((DUR - t) / sc.meta.fadeOut));
  const lines = sc.audio.lines;
  const line = lines.find((l: any) => t >= (l.words?.[0]?.[1] ?? l.t) - 0.2 && t <= (l.words?.at(-1)?.[2] ?? l.t + l.max) + 0.4);
  const cta = lines.find((l: any) => l.id === "cta");
  const ctaT = cta ? t - cta.t : -1, ctaO = cta ? win(t, cta.t, DUR - 0.8, 0.4) : 0, pop = (d: number) => { const u = clamp((ctaT - d) / 0.35); return 1 + 0.25 * Math.sin(u * Math.PI) * (1 - u) + (u < 1 ? u - 1 : 0); };
  // opening camera move: the board starts tilted back, seen from behind the Pandava end, and rises to the top-down view
  const TL = sc.meta.tilt, tu = TL ? clamp((t - TL.t0) / (TL.t1 - TL.t0)) : 1, ta = TL ? TL.from * (1 - tu * tu * (3 - 2 * tu)) : 0;
  const fe = TL ? 14 * ta / TL.from : 0;   // the board edge is feathered into the surrounding ground while the camera is tilted, so no box shows
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ background: "linear-gradient(#222c44 0%, #4a4a3c 18%, #3a4028 40%, #2a3420 100%)", perspective: 1700 }}>
      <AbsoluteFill style={{ transform: ta > 0.01 ? `rotateX(${ta}deg) scale(${1 + (TL.zoom ?? 0.9) * ta / TL.from})` : undefined, transformOrigin: "50% 100%" }}>
      {ta > 0.01 && <OffthreadVideo src={staticFile(`${dir}/notext.mp4`)} muted style={{ position: "absolute", left: "-150%", top: "-200%", width: "400%", height: "500%", objectFit: "fill", filter: "blur(28px) brightness(0.75)" }} />}{/* the ground carried on past the board, so the tilt never shows black */}
      <OffthreadVideo src={staticFile(`${dir}/notext.mp4`)} muted style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", objectFit: "fill", ...(fe > 0.2 ? { WebkitMaskImage: `linear-gradient(to right, transparent, #000 ${fe}%, #000 ${100 - fe}%, transparent), linear-gradient(to bottom, transparent, #000 ${fe * 0.6}%, #000 ${100 - fe * 0.6}%, transparent)`, WebkitMaskComposite: "source-in", maskComposite: "intersect" } : {}) }} />
      <Audio src={staticFile(`${dir}/audio.wav`)} />
      <AbsoluteFill style={{ opacity: fade }}>
        {tx.map((e, i) => {
          if (zoomed && i < zi) return null;
          if (e[0] === "r") {
            const [, x0, y0, x1, y1, c, a, kind] = e;
            return <div key={i} style={{ position: "absolute", left: x0 * S, top: y0 * S, width: (x1 - x0) * S, height: (y1 - y0) * S, background: kind === "toll" ? `rgba(8,6,16,${a})` : `rgba(8,6,16,${0.66 * a / Math.max(a, 0.001) * a})`, borderTop: kind === "cap" ? `3px solid ${rgb(c)}` : undefined, borderBottom: kind === "cap" ? `3px solid ${rgb(c)}` : undefined, opacity: kind === "cap" ? 1 : 1 }} />;
          }
          if (e[0] === "n") {   // an army count: larger numbers on a dark silhouette plate
            const [, str, x, y, c, a] = e;
            return <div key={i} style={{ position: "absolute", left: x * S, top: y * S, transform: "translate(-50%,-50%)", padding: `${1.6 * S}px ${4 * S}px`, borderRadius: 999, background: "rgba(6,5,12,0.74)", boxShadow: `0 0 ${3 * S}px ${0.8 * S}px rgba(6,5,12,0.6)`, border: `1px solid ${rgb(c)}`, opacity: a, font: `800 ${6.3 * S}px/1 ${EN}`, letterSpacing: "0.06em", color: rgb(c), whiteSpace: "nowrap" }}>{str}</div>;
          }
          if (e[0] === "p") {
            const [, s, x, y, c, a, sc = 1] = e, w = (s.length * 3.6 + 4) * S * sc, h = 7.5 * S * sc;
            return <div key={i} style={{ position: "absolute", left: x * S - w / 2, top: y * S - h / 2, width: w, height: h, boxSizing: "border-box", background: "rgba(10,8,20,0.8)", border: `${sc < 1 ? 1 : 2}px solid ${rgb(c)}`, borderRadius: 5, opacity: a, display: "flex", alignItems: "center", justifyContent: "center", font: `700 ${3.6 * S * 1.04 * sc}px/1 ${EN}`, letterSpacing: "0.04em", color: "#f8f1e3", whiteSpace: "nowrap" }}>{s}</div>;
          }
          const [, s, x, y, c, a, font, align] = e, big = font === "big", fs = big ? 8.4 * S * 0.95 : 4.6 * S * 0.98;
          return <div key={i} style={{ position: "absolute", left: x * S, top: y * S, transform: `translate(${align === "center" ? "-50%" : "0"},-50%)`, font: `700 ${fs}px/1 ${EN}`, letterSpacing: "0.08em", color: rgb(c), opacity: a, whiteSpace: "nowrap", textShadow: "0 2px 6px rgba(0,0,0,0.85)" }}>{s}</div>;
        })}
      </AbsoluteFill>
      </AbsoluteFill>
      </AbsoluteFill>
      {/* subtitles */}
      {line && (() => {
        const W: [string, number, number][] = line.words ?? [], cs = chunks(line.text);
        const started = W.reduce((n, w, k) => (t >= w[1] - 0.03 ? k : n), -1), cur = cs.find((c) => c.some((x: any) => x.i === Math.max(0, started))) ?? cs[0];
        const first = W[0]?.[1] ?? line.t, last = W[W.length - 1]?.[2] ?? line.t + line.max;
        const o = clamp((t - first + 0.15) / 0.15) * clamp((last + 0.35 - t) / 0.2);
        return (
          <div style={{ position: "absolute", left: 40, right: 40, top: 1640, textAlign: "center", opacity: o * fade }}>
            <span style={{ display: "inline-block", padding: "12px 26px 16px", background: "rgba(6,4,14,0.62)", borderRadius: 14, font: `700 58px/1.25 ${HI}`, color: "#fff6e4", textShadow: "0 3px 8px rgba(0,0,0,0.9)" }}>
              {cur.map((c: any) => <span key={c.i} style={{ color: t >= (W[c.i]?.[1] ?? 1e9) - 0.03 ? "#ffd86b" : "#fff6e4", marginRight: 14 }}>{c.w}</span>)}
            </span>
          </div>
        );
      })()}
      {/* call to action */}
      {cta && ctaT >= 0 && (
        <div style={{ position: "absolute", left: 0, right: 0, top: 420, display: "flex", justifyContent: "center", gap: 26, opacity: ctaO }}>
          {[["👍", "LIKE", "#2b6fe8", 0], ["🔔", "SUBSCRIBE", "#e8262b", 0.25], ["💬", "COMMENT", "#2f9e5a", 0.5]].map(([ic, tx2, col, d]: any) => (
            <div key={tx2} style={{ transform: `scale(${pop(d) * (tx2 === "SUBSCRIBE" ? 1 + 0.04 * Math.sin(t * 7) : 1)})`, padding: "18px 30px", borderRadius: 22, background: col, color: "#fff", font: `800 46px/1 ${EN}`, letterSpacing: "0.06em", boxShadow: "0 6px 20px rgba(0,0,0,0.5)", display: "flex", alignItems: "center", gap: 14 }}><span style={{ fontSize: 54 }}>{ic}</span>{tx2}</div>
          ))}
        </div>
      )}
    </AbsoluteFill>
  );
};
