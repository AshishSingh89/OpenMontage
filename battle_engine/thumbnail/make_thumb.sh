#!/usr/bin/env bash
# Thumbnail with the formations prominent (Day 1 "thumb5" look). Usage: make_thumb.sh <notext.mp4> <out_dir> [second=11]
# Grabs a frame where both armies are set, puts a soft dark silhouette under the formation dots (colours untouched),
# then renders template.html (Hindi text needs a browser, PIL has no shaping) with headless Chrome. Also writes a <2 MB JPEG.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; V=${1:?notext.mp4}; O=${2:?out dir}; T=${3:-11}; mkdir -p "$O"
ffmpeg -loglevel error -y -ss "$T" -i "$V" -frames:v 1 "$O/bg2.png"
python3 - "$O" <<'PY'
import sys; from PIL import Image, ImageFilter, ImageEnhance; import numpy as np
O=sys.argv[1]; im=Image.open(f'{O}/bg2.png').convert('RGB'); a=np.asarray(im).astype(float)
lum=a@[.299,.587,.114]; bl=np.asarray(Image.fromarray(lum.astype('uint8')).filter(ImageFilter.GaussianBlur(7))).astype(float)
sat=a.max(2)-a.min(2); sb=np.asarray(Image.fromarray(sat.astype('uint8')).filter(ImageFilter.GaussianBlur(7))).astype(float)
m=((lum-bl)>14)|((sat-sb)>40); m[:,:120]=False; m[:,960:]=False      # dots only, centre columns (skips edge tents/trees)
mk=Image.fromarray((m*255).astype('uint8'))
halo=np.asarray(mk.filter(ImageFilter.MaxFilter(13)).filter(ImageFilter.GaussianBlur(9))).astype(float)[...,None]/255
core=np.asarray(mk.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(0.6))).astype(float)[...,None]/255
boost=np.asarray(ImageEnhance.Color(ImageEnhance.Contrast(im).enhance(1.25)).enhance(1.35)).astype(float)
out=a*(1-0.78*halo)*(1-core)+boost*core
Image.fromarray(out.clip(0,255).astype('uint8')).save(f'{O}/bg5.png')
PY
sed 's/bg2.png/bg5.png/; s/filter:saturate(1.3) contrast(1.12) brightness(1.05)/none/' "${TEMPLATE:-$HERE/template.html}" > "$O/thumb.html"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --disable-gpu --hide-scrollbars --window-size=1080,1920 --screenshot="$O/thumb.png" "file://$O/thumb.html"
ffmpeg -loglevel error -y -i "$O/thumb.png" -q:v 3 "$O/thumb.jpg"
