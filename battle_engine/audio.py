"""Audio for a battle scenario: speech lines (Gemini TTS), voice track, sound effects, music bed and the final mix.

  python battle_engine/audio.py <scenario.json> tts                 # generate any speech line that has no wav yet
  python battle_engine/audio.py <scenario.json> voice               # place every line on one voice track
  python battle_engine/audio.py <scenario.json> sfx <cues.json>     # synthesised effects from the engine's cues
  python battle_engine/audio.py <scenario.json> mix <video> <out>   # music + effects + voice (ducked) onto the video
  python battle_engine/audio.py <scenario.json> all <cues.json> <video> <out>

tts needs the project venv (google-genai); the rest only needs numpy and ffmpeg. Paths in the scenario's
audio block are relative to audio.dir. The scenario holds the lines, timings, voices and mix levels."""
import json, os, subprocess, sys, wave
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent
SR = 44100

def load(p):
    s = json.load(open(p)); return s, s["audio"], Path(s["audio"]["dir"]) if Path(s["audio"]["dir"]).is_absolute() else (HERE.parent / s["audio"]["dir"])

def lines(a): return [dict(l, tempo=l.get("tempo", a["tempo"].get(l["kind"], 1.0))) for l in a["lines"]]

def a_dir(l): return l.get("dir", "vo")

def trim(src, dst):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(src), "-af",
                    "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse",
                    str(dst)], check=True)

def do_tts(scn, a, D):
    sys.path.insert(0, str(HERE.parent))
    from tools.audio.gemini_tts import GeminiTTS
    tool = GeminiTTS()
    for l in lines(a):
        raw = D / a_dir(l) / (l["id"] + ".wav"); (D / a_dir(l)).mkdir(parents=True, exist_ok=True)
        trimmed = raw.with_name("t_" + raw.name)
        if trimmed.exists(): continue
        if raw.exists():
            trim(raw, trimmed); print("trimmed", l["id"]); continue
        v = a["voices"].get(l.get("who", "narrator"), a["voices"]["narrator"])
        r = tool.execute({"text": l["text"], "voice_id": l.get("voice", v["voice"]), "style": l.get("style", v.get("style", "")), "output_path": str(raw)})
        if not r.success: raise SystemExit(f"tts failed for {l['id']}: {r.error}")
        trim(raw, trimmed); print("tts", l["id"])

def do_voice(scn, a, D):
    DUR = scn["meta"]["duration"]; buf = np.zeros(int(DUR * SR) + SR)
    for l in lines(a):
        raw = D / a_dir(l) / (l["id"] + ".wav"); src = raw.with_name("t_" + raw.name)
        src = src if src.exists() else raw
        if not src.exists(): raise SystemExit(f"missing speech file for line {l['id']}: run the tts step first")
        if not 0 <= l["t"] < DUR: raise SystemExit(f"line {l['id']} starts at {l['t']}s, outside the {DUR}s video")
        out = str(src) + ".f.wav"
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(src), "-af", f"atempo={l['tempo']},aresample={SR},dynaudnorm=f=120:g=9:p=0.9:m=8", "-ac", "1", out], check=True)
        w = wave.open(out); x = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2") / 32768; i = int(l["t"] * SR)
        # level every line to the same speech loudness (RMS of the voiced samples), so no line sits quieter than the rest
        act = np.abs(x) > 0.02
        if act.sum() > 100:
            x = x * (0.13 / np.sqrt(np.mean(x[act] ** 2))) * l.get("gain", 1.0)
            if "tail" in l:   # lift the last part of a line (its closing sentence) with a short ramp
                fr, g = l["tail"]; c0 = int(len(x) * (1 - fr)); r = int(0.12 * SR); ramp = np.ones(len(x)); ramp[c0:] = g; ramp[c0 - r:c0] = np.linspace(1, g, r); x = x * ramp
            x = np.tanh(x) / np.tanh(1.0) * 0.98
        buf[i:i + len(x)] += x[:len(buf) - i]
    peak = np.abs(buf).max()
    b = np.clip(buf / peak * 0.9, -1, 1) if peak > 0 else buf
    w = wave.open(str(D / a["voice_track"]), "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((b[:int(DUR * SR)] * 32767).astype("<i2").tobytes()); w.close(); print("voice ok")

def do_sfx(scn_path, cues, D, a):
    subprocess.run([sys.executable, str(HERE / "sfx.py"), scn_path, cues, str(D / a["sfx_track"])], check=True)

def do_mix(a, D, video, out):
    m, mx = a["music"], a["mix"]
    mus = (f"[2:a]atrim=0:{m['length']},asetpts=PTS-STARTPTS,afade=t=in:st=0:d={m['fade_in']},"
           f"afade=t=out:st={m['fade_out_at']}:d={m['fade_out']},volume={m['gain']},adelay={int(m['start']*1000)}|{int(m['start']*1000)}[mus]")
    fc = (f"{mus};[1:a][mus]amix=inputs=2:normalize=0:duration=first[bed0];[3:a]asplit=2[v1][v2];"
          f"[bed0][v1]sidechaincompress=threshold={mx['duck_threshold']}:ratio={mx['duck_ratio']}:attack=30:release=400:makeup=1[bed];"
          f"[bed]volume={mx['bed_gain']}[b2];[v2]volume={mx['voice_gain']}[vv];[b2][vv]amix=inputs=2:normalize=0:duration=first,"
          f"loudnorm=I={mx['loudness']}:TP=-1.5:LRA=11,aresample=48000[a]")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", video, "-i", str(D / a["sfx_track"]), "-i", str(HERE.parent / m["file"]), "-i", str(D / a["voice_track"]),
                    "-filter_complex", fc, "-map", "0:v", "-map", "[a]", "-ar", "48000", "-ac", "2", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
                    "-movflags", "+faststart", "-shortest", out], check=True)
    print("mix ok", out)

if __name__ == "__main__":
    scn_path, cmd, rest = sys.argv[1], sys.argv[2], sys.argv[3:]
    scn, a, D = load(scn_path)
    if cmd == "tts": do_tts(scn, a, D)
    elif cmd == "voice": do_voice(scn, a, D)
    elif cmd == "sfx": do_sfx(scn_path, rest[0], D, a)
    elif cmd == "mix": do_mix(a, D, rest[0], rest[1])
    elif cmd == "all": do_sfx(scn_path, rest[0], D, a); do_voice(scn, a, D); do_mix(a, D, rest[1], rest[2])
    else: raise SystemExit(__doc__)
