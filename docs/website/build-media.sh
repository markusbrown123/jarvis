#!/bin/sh
# Rebuilds media/ from fictional demo and sample sources only.
# Never point this at bases/realestate (Markus's own properties) or docs/station-art (his private room);
# check.mjs fails the site if either shows up.
set -e
cd "$(dirname "$0")"
K=../../bases/sites
A=$K/kit/public/explorer/aurelle/img
T=media/.kb
mkdir -p media $T
for n in hero quay entrance lounge; do sips -s format jpeg -s formatOptions 78 -Z 1920 $A/$n.jpg --out media/aurelle-$n.jpg >/dev/null; done
for s in palmetto-pine; do # Tallpine and Brightwater stills come from record.mjs (our photo-led sample pages in samples/)
  sips -s format jpeg -s formatOptions 80 -Z 1600 $K/out/premium-samples/_shots/$s/desktop-fold.png --out media/sample-$s.jpg >/dev/null
done
# Hero film: slow push-ins on the four Aurelle renders (fictional tower), crossfaded, 16 s loop.
for n in hero quay entrance lounge; do
  ffmpeg -v error -y -i $A/$n.jpg -vf "scale=3200:-2,zoompan=z='1+0.0009*on':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=150:s=1600x900:fps=30,format=yuv420p" -frames:v 150 -c:v libx264 -crf 20 $T/$n.mp4
done
ffmpeg -v error -y -i $T/hero.mp4 -i $T/quay.mp4 -i $T/entrance.mp4 -i $T/lounge.mp4 -filter_complex \
 "[0][1]xfade=transition=fade:duration=1:offset=4[a];[a][2]xfade=transition=fade:duration=1:offset=8[b];[b][3]xfade=transition=fade:duration=1:offset=12,format=yuv420p[v]" \
 -map "[v]" -an -c:v libx264 -preset slow -crf 26 -movflags +faststart media/aurelle-film.mp4
ffmpeg -v error -y -i media/aurelle-film.mp4 -vf "crop=ih*9/16:ih,scale=720:-2" -an -c:v libx264 -crf 27 -movflags +faststart media/aurelle-film-9x16.mp4
rm -rf $T
# Screen recordings of our own demo and sample builds
node record.mjs
# Guard: a film over 12 MB means the encode went wrong
for f in media/*.mp4; do [ $(stat -f%z "$f") -lt 12000000 ] || { echo "too big: $f"; exit 1; }; done
