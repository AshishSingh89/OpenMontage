#!/usr/bin/env bash
# Render a battle scenario to a finished vertical video: engine (no text) -> cues -> audio mix -> Remotion text layer (-> thumbnail).
#   battle_engine/render_intro.sh <scenario.json> <tag> [overlay_dir]
# Env:
#   P=projects/pixel-mahabharat-day2-intro   output project folder (gitignored); default projects/pixel-mahabharat-intro
#   PREVIEW=1   low-res check: engine at K=2 (360x640), Remotion at half scale (540x960). Iterate here, then drop PREVIEW for the final.
#   THUMB=1     also make the thumbnail (thumb/thumb.jpg < 2 MB). TEMPLATE=battle_engine/thumbnail/template_day2.html picks the wording. THUMB_AT=11 = second to grab.
# Needs: node, python3, ffmpeg, remotion-composer deps. TTS wavs must already exist (.venv/bin/python battle_engine/audio.py <scenario> tts, from a FRESHLY rebuilt scenario).
# Final 1080p: K=6 needs --max-old-space-size=4096 on 8 GB; Remotion needs several GB of free disk for temp frames (jpeg quality 80 keeps it down). ~10-25 min.
set -euo pipefail
cd "$(dirname "$0")/.."
SC=${1:?scenario json}; TAG=${2:?tag}; DIR=${3:-intro}
P=${P:-projects/pixel-mahabharat-intro}; R=remotion-composer/public/$DIR
mkdir -p "$R" "$P"
if [ "${PREVIEW:-0}" = 1 ]; then K=2; SZ=360x640; SCALE="--scale=0.5"; OUT="$P/intro_preview_$TAG.mp4"; else K=6; SZ=1080x1920; SCALE=""; OUT="$P/intro_final_1080_$TAG.mp4"; fi
AK_K=$K NOTEXT=1 META=$R/meta.json OUT_SIZE=$SZ node --max-old-space-size=4096 battle_engine/engine.mjs "$SC" "$R/notext.mp4"
CUES=$P/cues_$TAG.json node battle_engine/engine.mjs "$SC" /dev/null
python3 battle_engine/audio.py "$SC" all "$P/cues_$TAG.json" "$R/notext.mp4" "$P/intro_mix_$TAG.mp4"
ffmpeg -loglevel error -y -i "$P/intro_mix_$TAG.mp4" -vn -ac 2 -ar 44100 "$R/audio.wav"
cp "$SC" "$R/scenario.json"
(cd remotion-composer && npx remotion render src/pixel-intro/index.ts Intro "../$OUT" --codec=h264 --crf=17 --jpeg-quality=80 $SCALE --props="{\"dir\":\"$DIR\"}")
if [ "${THUMB:-0}" = 1 ]; then
  [ "${PREVIEW:-0}" = 1 ] && echo "note: thumbnail from a K=2 frame is soft; run the final for the real one"
  TEMPLATE=${TEMPLATE:-battle_engine/thumbnail/template.html} battle_engine/thumbnail/make_thumb.sh "$R/notext.mp4" "$P/thumb" "${THUMB_AT:-11}"
fi
echo "done: $OUT"
