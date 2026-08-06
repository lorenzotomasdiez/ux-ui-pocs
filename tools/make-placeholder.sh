#!/usr/bin/env bash
#
# make-placeholder.sh - Synthesise placeholder "camera flight" footage with
# ffmpeg only.
#
# This stands in for the AI-generated clip (Seedance / Higgsfield) so the scroll
# engine can be built and tuned at zero cost. Swap the output for real footage
# and nothing downstream changes.
#
# A slow mandelbrot dive doubles as a convincing flight through a world: a
# continuous camera move with no cuts, and enough tonal range to survive being
# quantised into dots.
#
# Usage:
#   make-placeholder.sh -o <out.mp4> [-t seconds] [-s start_scale]
#                       [-e end_scale] [-m maxiter] [-W width] [-H height]
#
#   -o  output file            (required)
#   -t  duration in seconds    (default 6)
#   -s  start scale            (default 0.045)
#   -e  end scale              (default 0.00012)
#   -m  max iterations         (default 1400)
#   -x  target real coordinate (default: the classic seahorse-valley point)
#   -y  target imaginary coord (default: as above)
#   -c  outer colouring mode   (default iteration_count)
#   -W  width                  (default 1440)
#   -H  height                 (default 810)
#
# Scale range matters more than anything else here. Starting near 2.8 shows the
# recognisable whole Mandelbrot set, which reads as a cartoon blob. Starting
# below ~0.05 keeps the entire flight inside the detailed boundary region, where
# the imagery reads as landscape.
#
set -euo pipefail

OUT=""
DUR=6
START_SCALE=0.045
END_SCALE=0.00012
MAXITER=1400
TX=-0.743643887037158704752191506114774
TY=-0.131825904205311970493132056385139
OUTER=iteration_count
W=1440
H=810
FPS=30

while getopts "o:t:s:e:m:x:y:c:W:H:" opt; do
  case "$opt" in
    o) OUT="$OPTARG" ;;
    t) DUR="$OPTARG" ;;
    s) START_SCALE="$OPTARG" ;;
    e) END_SCALE="$OPTARG" ;;
    m) MAXITER="$OPTARG" ;;
    x) TX="$OPTARG" ;;
    y) TY="$OPTARG" ;;
    c) OUTER="$OPTARG" ;;
    W) W="$OPTARG" ;;
    H) H="$OPTARG" ;;
    *) sed -n '2,33p' "$0" >&2; exit 2 ;;
  esac
done

[ -n "$OUT" ] || { sed -n '2,33p' "$0" >&2; exit 2; }
command -v ffmpeg >/dev/null || { echo "ffmpeg not found" >&2; exit 1; }

mkdir -p "$(dirname "$OUT")"

ffmpeg -y -hide_banner -loglevel error \
  -f lavfi -i "mandelbrot=size=${W}x${H}:rate=${FPS}:maxiter=${MAXITER}:start_x=${TX}:start_y=${TY}:start_scale=${START_SCALE}:end_scale=${END_SCALE}:end_pts=180:inner=period:outer=${OUTER}" \
  -t "$DUR" \
  -pix_fmt yuv420p -c:v libx264 -crf 16 \
  "$OUT"

echo "wrote $OUT ($(ffprobe -v error -show_entries stream=nb_frames -of csv=p=0 "$OUT" | head -1) frames, ${W}x${H} @ ${FPS}fps)"
