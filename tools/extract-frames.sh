#!/usr/bin/env bash
#
# extract-frames.sh - Turn ANY video into a scroll-scrubbable frame sequence.
#
# This is the reusable half of the pipeline, shared by every POC in this repo.
# It does not care whether the input came from Seedance, a stock clip, a phone
# camera, or tools/make-placeholder.sh.
#
# Emits two resolution tiers plus a manifest the runtime uses to pick one.
#
# Usage:
#   extract-frames.sh -i <video> -o <outdir> [-n frames] [-p profile]
#                     [-W width] [-H height] [-q quality]
#
#   -i  input video                       (required)
#   -o  output directory for frames/      (required)
#   -n  target frame count                (default 180)
#   -p  grade profile: gray | color | cool | product   (default gray)
#   -W  desktop tier width                (default 960)
#   -H  desktop tier height               (default 540)
#   -q  desktop JPEG quality, 2-31, lower is better (default 14)
#
# The mobile tier is always half the desktop dimensions, at q+2.
#
set -euo pipefail

IN=""
OUTDIR=""
TARGET=180
PROFILE=gray
DW=960
DH=540
DQ=14

while getopts "i:o:n:p:W:H:q:" opt; do
  case "$opt" in
    i) IN="$OPTARG" ;;
    o) OUTDIR="$OPTARG" ;;
    n) TARGET="$OPTARG" ;;
    p) PROFILE="$OPTARG" ;;
    W) DW="$OPTARG" ;;
    H) DH="$OPTARG" ;;
    q) DQ="$OPTARG" ;;
    *) sed -n '2,25p' "$0" >&2; exit 2 ;;
  esac
done

[ -n "$IN" ] && [ -n "$OUTDIR" ] || { sed -n '2,25p' "$0" >&2; exit 2; }
[ -f "$IN" ] || { echo "no such input: $IN" >&2; exit 1; }
command -v ffmpeg >/dev/null || { echo "ffmpeg not found" >&2; exit 1; }

# Tonal grade, applied before scaling so it still has 8 bits per channel to work
# with. Both profiles push contrast because every halftoning method - ordered
# dither, CMYK screens - collapses into mush when the midtones are flat.
case "$PROFILE" in
  gray)
    # POC 1: discard colour outright, hard contrast for 1-bit quantisation.
    GRADE="format=gray,eq=contrast=1.28:brightness=-0.04:gamma=0.95,unsharp=5:5:0.7"
    ;;
  color)
    # POC 2: a tritone mapped off luminance rather than the source's own colour.
    #
    # The mandelbrot filter's native palette is a saturated rainbow, which reads
    # as neon clip-art and separates badly. Flattening to gray first and then
    # remapping through three control points gives a controlled navy -> brick ->
    # cream ramp that looks like a two-pass print job, and puts real signal on
    # all four CMYK screens: navy carries cyan and black, the warm mids carry
    # magenta and yellow.
    TRITONE="curves=r='0/0.06 0.35/0.48 0.72/0.94 1/1'"
    TRITONE="${TRITONE}:g='0/0.10 0.35/0.22 0.72/0.74 1/0.97'"
    TRITONE="${TRITONE}:b='0/0.24 0.35/0.28 0.72/0.46 1/0.87'"
    # Luminance is spread BEFORE the tritone, not after. Fractal texture clusters
    # into a narrow band, and mapping that band through the curve lands most of
    # the frame on the same ochre, which screens as one flat field. Widening the
    # input range first is what gives the curve something to separate.
    GRADE="format=gray,eq=contrast=1.42:brightness=-0.03,${TRITONE}"
    GRADE="${GRADE},eq=saturation=1.12,unsharp=5:5:0.5"
    ;;
  cool)
    # POC 3: a cold ramp, black -> deep blue -> electric cyan -> white. Chosen
    # because velocity displacement smears the image laterally, and a cool
    # narrow-hue palette keeps a smear reading as motion rather than as a
    # muddy colour accident.
    RAMP="curves=r='0/0.02 0.4/0.06 0.75/0.42 1/0.96'"
    RAMP="${RAMP}:g='0/0.03 0.4/0.24 0.75/0.82 1/0.99'"
    RAMP="${RAMP}:b='0/0.09 0.4/0.44 0.75/0.92 1/1'"
    GRADE="format=gray,eq=contrast=1.5:brightness=-0.06,${RAMP},unsharp=5:5:0.6"
    ;;
  product)
    # POC 4: the first NON-DESTRUCTIVE profile in the set.
    #
    # Profiles gray, color and cool all remap luminance through curves and throw
    # the source's own colour away, because in those proofs the image is
    # decoration and destroying it is the effect. On a product launch page the
    # image is evidence. Whatever the footage was proving has to survive.
    #
    # So this one only does what a colourist would do to a hero shot: lift the
    # black point slightly so the frame sits on the page rather than punching a
    # hole in it, a little contrast and saturation, and a gentle sharpen to buy
    # back what the downscale costs. No curves, no remapping, no palette.
    GRADE="eq=contrast=1.08:brightness=0.012:saturation=1.06:gamma=1.02"
    GRADE="${GRADE},unsharp=5:5:0.45"
    ;;
  *)
    echo "unknown profile: $PROFILE (expected gray, color, cool or product)" >&2; exit 2 ;;
esac

DURATION=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$IN")
SRC_FRAMES=$(ffprobe -v error -select_streams v:0 -count_packets \
  -show_entries stream=nb_read_packets -of csv=p=0 "$IN")

echo "source: $IN ($SRC_FRAMES frames, ${DURATION}s)"
echo "target: $TARGET frames, profile=$PROFILE -> $OUTDIR"

emit_tier() {
  local name="$1" w="$2" h="$3" q="$4"
  rm -rf "${OUTDIR:?}/$name"
  mkdir -p "$OUTDIR/$name"
  # The fps filter resamples to exactly TARGET frames across the clip's
  # duration, so frame count is independent of the source frame rate.
  ffmpeg -y -hide_banner -loglevel error -i "$IN" \
    -vf "${GRADE},scale=${w}:${h}:flags=lanczos,fps=${TARGET}/${DURATION}" \
    -frames:v "$TARGET" -q:v "$q" \
    "$OUTDIR/$name/%04d.jpg"
  local count size
  count=$(find "$OUTDIR/$name" -name '*.jpg' | wc -l | tr -d ' ')
  size=$(du -sh "$OUTDIR/$name" | cut -f1)
  echo "  $name: $count frames, ${w}x${h} q${q}, $size"
}

MW=$((DW / 2))
MH=$((DH / 2))
MQ=$((DQ + 2))

emit_tier desktop "$DW" "$DH" "$DQ"
emit_tier mobile  "$MW" "$MH" "$MQ"

COUNT=$(find "$OUTDIR/desktop" -name '*.jpg' | wc -l | tr -d ' ')
cat > "$OUTDIR/manifest.json" <<JSON
{
  "frameCount": $COUNT,
  "profile": "$PROFILE",
  "pattern": "frames/{tier}/{index}.jpg",
  "indexPad": 4,
  "indexBase": 1,
  "tiers": {
    "desktop": { "width": $DW, "height": $DH },
    "mobile":  { "width": $MW, "height": $MH }
  }
}
JSON

echo "wrote $OUTDIR/manifest.json"
