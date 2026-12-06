import React, { useEffect, useState } from "react";
import { AbsoluteFill, OffthreadVideo, staticFile, useCurrentFrame, delayRender, continueRender } from "remotion";

const EN = '"Avenir Next Condensed","Avenir Next","Helvetica Neue",Arial,sans-serif';
const HI = '"Kohinoor Devanagari","Devanagari Sangam MN","Devanagari MT",sans-serif';
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const win = (t: number, t0: number, t1: number, f = 0.4) => Math.min(clamp((t - t0) / f), clamp((t1 - t) / f));

const useData = () => {
  const [d, set] = useState<any>(null);
  const [h] = useState(() => delayRender("data"));
  useEffect(() => {
    Promise.all([fetch(staticFile("meta.json")).then((r) => r.json()), fetch(staticFile("scenario.json")).then((r) => r.json())]).then(([m, sc]) => { set({ m, sc }); continueRender(h); });
  }, [h]);
  return d;
};

const Plate: React.FC<{ S: number; x: number; y: number; text: string; color: string; o: number }> = ({ S, x, y, text, color, o }) => (
  <div style={{ position: "absolute", left: x * S, top: y * S, transform: "translate(-50%,-50%)", padding: "2px 7px 3px", font: `700 14px/1 ${EN}`, letterSpacing: "0.09em", color: "#f8f1e3", background: "rgba(12,10,22,0.82)", border: `1px solid ${color}`, borderRadius: 4, opacity: o, whiteSpace: "nowrap" }}>{text}</div>
);
const Txt: React.FC<{ x?: number; y: number; size: number; color?: string; o?: number; w?: number; sp?: number }> = ({ x = 540, y, size, color = "#fff1d0", o = 1, w = 700, sp = 0.08, children }) => (
  <div style={{ position: "absolute", left: x, top: y, transform: "translate(-50%,-50%)", font: `${w} ${size}px/1 ${EN}`, letterSpacing: `${sp}em`, color, opacity: o, whiteSpace: "nowrap", textShadow: "0 2px 6px rgba(0,0,0,0.7)" }}>{children}</div>
);

export const Day1: React.FC = () => {
  const frame = useCurrentFrame();
  const data = useData();
  if (!data) return <AbsoluteFill style={{ background: "#000" }} />;
  const sc = data.sc, S = 1080 / sc.meta.width, t = frame / sc.meta.fps, OV = sc.overlay, ARMY = sc.armies.map((a: any, i: number) => ({ name: a.name, ...OV.armies[i] }));
  // heroes by id: name, army, tier; a companion (Krishna) shares his host's plate and speaks as the host's ring
  const WHO: Record<string, { n: string; a: number; sup: boolean; comp?: { n: string; c: string } }> = {};
  const rgb = (c: number[]) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
  const HOST: Record<string, string> = {}, COMP: Record<string, string> = {};
  for (const h of sc.heroes) {
    const id = h.id;
    WHO[id] = { n: h.name, a: h.army, sup: h.tier === "super", comp: h.companion && { n: h.companion.name, c: rgb(h.companion.col) } };
    if (h.companion) { HOST[h.companion.name.toLowerCase()] = id; COMP[h.companion.name.toLowerCase()] = rgb(h.companion.col); }
  }
  const CAPS: [number, number, string[]][] = sc.captions, TITLES: string[] = sc.duels.specs.map((d: any) => d.title);
  const dead: number[] = sc.meta.fell, TOLL = sc.toll;
  const fm = data.m.fm[Math.min(frame, data.m.fm.length - 1)] ?? [[], [0, 0], null, 1];
  const [labels, counts, duel, z] = fm;
  const zoomed = (z ?? 1) > 1.02;
  const lab: Record<string, number[]> = {};
  for (const l of labels) lab[l[0]] = l;
  const last = data.m.fm[data.m.fm.length - 1][1];
  // soldiers: the armies' traditional size (7 and 11 akshauhini). The epic gives no day-1 tally; the fallen are an estimate:
  // Bhishma's vow was to slay ten thousand warriors a day, so the Pandavas lose about 10,000; the Kauravas about half that.
  const dpx = [Math.max(1, data.m.start[0] - last[0]), Math.max(1, data.m.start[1] - last[1])];
  const fell = (i: number, c: number) => (data.m.start[i] - c) * (dead[i] / dpx[i]);
  const nf = (n: number) => (Math.round(n / 10) * 10).toLocaleString('en-US');
  const nr = (n: number) => (Math.round(n / 100) * 100).toLocaleString('en-US');
  const lines = sc.audio.lines.filter((d: any) => d.kind === "dialogue" && t >= d.t - 0.1 && t <= d.t + d.dur + 0.25);
  return (
    <AbsoluteFill>
      <OffthreadVideo src={staticFile("notext.mp4")} muted />
      {/* hero name plates */}
      {labels.map(([id, x, y, la]: any) => {
        const w = WHO[id]; if (!w || la < 0.03 || zoomed) return null;
        return (
          <React.Fragment key={id}>
            <Plate S={S} x={x} y={y} text={w.n} color={ARMY[w.a].c} o={la} />
            {w.comp && <Plate S={S} x={x} y={y + 8} text={w.comp.n} color={w.comp.c} o={la} />}
          </React.Fragment>
        );
      })}
      {/* army counts */}
      {t > OV.countsWindow[0] && t < OV.countsWindow[1] && (
        <>
          {ARMY.map((a: any, i: number) => <Txt key={i} y={OV.countsY[i]} size={20} color={a.hi} o={clamp(t - 5)}>{`${a.name}  ${nf(data.m.soldiers[i] - fell(i, counts[i]))}`}</Txt>)}
        </>
      )}
      {/* title and legend */}
      {t < OV.title.until && (<><Txt y={OV.title.y[0]} size={104} color="#ffdc96" o={win(t, 0.4, OV.title.until, 0.8)} sp={0.14} w={800}>{sc.hud.title[0]}</Txt><Txt y={OV.title.y[1]} size={58} o={win(t, 0.4, OV.title.until, 0.8)} sp={0.22}>{sc.hud.title[1]}</Txt></>)}
      {t > OV.formationLabelWindow[0] - 0.5 && t < OV.formationLabelWindow[1] && sc.formations.map((f: any) => <Txt key={f.army} y={OV.formationLabelY[f.army]} size={26} color={ARMY[f.army].hi} o={win(t, OV.formationLabelWindow[0], OV.formationLabelWindow[1], 0.5)}>{`${ARMY[f.army].name} · ${f.name}`}</Txt>)}
      {t > sc.hud.legendWindow[0] && t < sc.hud.legendWindow[1] && OV.legend.map((s: string, i: number) => <Txt key={s} y={OV.legendY + i * 40} size={26} o={win(t, sc.hud.legendWindow[0], sc.hud.legendWindow[1], 0.5)} w={600}>{s}</Txt>)}
      {/* captions, top banner */}
      {CAPS.filter(([a, b]) => t > a && t < b).map(([a, b, arr]) => {
        const o = win(t, a, b, 0.5);
        return (
          <div key={a} style={{ position: "absolute", left: 84, right: 84, top: 84, padding: "14px 0 16px", background: "rgba(8,6,16,0.7)", borderTop: "2px solid #f0c864", borderBottom: "2px solid #f0c864", textAlign: "center", opacity: o }}>
            {arr.map((s) => <div key={s} style={{ font: `700 42px/1.25 ${EN}`, letterSpacing: "0.1em", color: "#fff1d0" }}>{s}</div>)}
          </div>
        );
      })}
      {/* duel panel text */}
      {duel && duel[1] > 0.9 && (() => { const P = sc.duels.panel, px = (W: number) => W * S, pcx = (sc.meta.width - P.w - P.margin) , top = (P.y - (P.h * duel[1]) / 2) * S; return (
        <>
          <Txt x={px(pcx + P.w / 2)} y={top + 40} size={18} color="#ffe6aa" sp={0.1}>{TITLES[duel[0]]}</Txt>
          {!duel[2] && TITLES[duel[0]].split(/\s+vs\s+/).map((nm, i) => <Txt key={i} x={px(pcx + (i ? P.xb - 2 : P.xa + 7))} y={top + 102} size={15} color="#fff6dc">{nm.trim()}</Txt>)}
        </>
      ); })()}
      {/* speaker ring */}
      {lines.map((d: any) => {
        const host = HOST[d.who] ?? d.who, e = lab[host]; if (!e || zoomed) return null;
        const sup = WHO[host]?.sup, army = COMP[d.who] ?? ARMY[WHO[d.who]?.a ?? 0].c, pulse = 1 + 0.18 * Math.sin(t * 9);
        return <div key={d.id} style={{ position: "absolute", left: e[1] * S, top: (e[2] - (sup ? 8 : 6)) * S, width: 54, height: 54, marginLeft: -27, marginTop: -27, borderRadius: "50%", border: `3px solid ${army}`, transform: `scale(${pulse})`, opacity: 0.9, boxShadow: `0 0 14px ${army}` }} />;
      })}
      {/* dialogue */}
      {lines.map((d: any) => {
        const o = win(t, d.t - 0.1, d.t + d.dur + 0.25, 0.18), col = COMP[d.who] ?? ARMY[WHO[d.who]?.a ?? 0].c;
        return (
          <div key={d.id} style={{ position: "absolute", left: 90, right: 90, top: 312, padding: "14px 22px 16px", background: "rgba(10,8,20,0.86)", borderLeft: `6px solid ${col}`, borderRadius: 10, opacity: o }}>
            <div style={{ font: `700 17px/1 ${EN}`, letterSpacing: "0.16em", color: col, marginBottom: 8 }}>{d.name}</div>
            <div style={{ font: `600 36px/1.25 ${HI}`, color: "#fff6e4" }}>{d.text}</div>
            <div style={{ font: `italic 400 20px/1.3 ${EN}`, color: "#c9c2b0", marginTop: 4 }}>{d.en}</div>
          </div>
        );
      })}
      {/* toll */}
      {t > TOLL.t0 && (() => {
        const o = win(t, TOLL.t0, sc.meta.duration, 0.8);
        return (
          <div style={{ position: "absolute", left: 60, right: 60, top: 990 - (376 + 250 * ARMY.length) / 2, height: 376 + 250 * ARMY.length, background: "rgba(8,6,16,0.84)", borderRadius: 14, opacity: o }}>
            <Txt y={72} size={64} color="#ffdc96" sp={0.12} w={800}>{TOLL.heading}</Txt>
            {ARMY.map((a: any, i: number) => (
              <React.Fragment key={i}>
                <Txt y={200 + i * 250} size={46} color={a.c}>{a.name}</Txt><Txt y={266 + i * 250} size={54} color={a.c}>{`≈ ${nr(fell(i, last[i]))} SOLDIERS FELL`}</Txt><Txt y={330 + i * 250} size={26} color="#fff" o={0.9} w={500}>{TOLL.notes[i]}</Txt>
              </React.Fragment>
            ))}
            <Txt y={168 + 250 * ARMY.length} size={22} color="#fff" o={0.7} w={500}>{TOLL.estimateNote}</Txt><Txt y={240 + 250 * ARMY.length} size={30} color="#ffdc96" o={clamp((t - 139) / 1)} w={600}>{TOLL.tomorrow}</Txt>
          </div>
        );
      })()}
    </AbsoluteFill>
  );
};
