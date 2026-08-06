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
#   -p  grade profile: gray | color | cool | product | flat   (default gray)
#   -W  desktop tier width                (default 960)
#   -H  desktop tier height               (default 540)
#   -c  codec: jpg | webp                 (default jpg)
#   -q  desktop quality. For jpg, 2-31 and lower is better. For webp, 0-100
#       and HIGHER is better. Defaults: 14 for jpg, 74 for webp.
#
# The mobile tier is always half the desktop dimensions, one notch cheaper.
#
# On codec choice: jpg is the right default for photographic and generated
# footage, where the two formats land within a few percent of each other. It is
# the wrong choice for screen recordings. Measured on one frame of proof 05's
# source, a 1120x700 recording of an application window full of 11px body copy:
#
#   jpeg q8    62,169 bytes   SSIM 0.9929
#   webp q70   39,332 bytes   SSIM 0.9954
#
# Better quality for 37% fewer bytes, and the SSIM understates it because the
# artefact JPEG produces here is ringing along glyph edges, which is exactly
# where a reader looks. DCT blocks have nothing to say about hard-edged text.
#
set -euo pipefail

IN=""
OUTDIR=""
TARGET=180
PROFILE=gray
DW=960
DH=540
CODEC=jpg
DQ=""

while getopts "i:o:n:p:W:H:q:c:" opt; do
  case "$opt" in
    i) IN="$OPTARG" ;;
    o) OUTDIR="$OPTARG" ;;
    n) TARGET="$OPTARG" ;;
    p) PROFILE="$OPTARG" ;;
    W) DW="$OPTARG" ;;
    H) DH="$OPTARG" ;;
    q) DQ="$OPTARG" ;;
    c) CODEC="$OPTARG" ;;
    *) sed -n '2,35p' "$0" >&2; exit 2 ;;
  esac
done

case "$CODEC" in
  jpg)  EXT=jpg;  : "${DQ:=14}" ;;
  webp) EXT=webp; : "${DQ:=74}" ;;
  *) echo "unknown codec: $CODEC (expected jpg or webp)" >&2; exit 2 ;;
esac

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
  flat)
    # POC 5: no grade at all, and that is the whole profile.
    #
    # Every profile above assumes the input is footage: something a camera or a
    # generator produced, which a colourist is expected to interpret. `product`
    # already pulled back to "only what you would do to a hero shot".
    #
    # Proof 05's input is not footage. It is a finished advertisement, art
    # directed on a specific off-white, set in a specific typeface, using a
    # specific brand blue. Contrast would move its plate. Saturation would move
    # its blue. Even unsharp puts halos on burned-in type, which is the one
    # thing in the frame a reader is going to look at closely.
    #
    # There is nothing here for a grade to improve, and everything for it to
    # falsify. lanczos and stop.
    GRADE="null"
    ;;
  *)
    echo "unknown profile: $PROFILE (expected gray, color, cool, product or flat)" >&2; exit 2 ;;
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
  local enc=(-q:v "$q")
  [ "$CODEC" = webp ] && enc=(-c:v libwebp -quality "$q")
  # The fps filter resamples to exactly TARGET frames across the clip's
  # duration, so frame count is independent of the source frame rate.
  ffmpeg -y -hide_banner -loglevel error -i "$IN" \
    -vf "${GRADE},scale=${w}:${h}:flags=lanczos,fps=${TARGET}/${DURATION}" \
    -frames:v "$TARGET" "${enc[@]}" \
    "$OUTDIR/$name/%04d.$EXT"
  local count size
  count=$(find "$OUTDIR/$name" -name "*.$EXT" | wc -l | tr -d ' ')
  size=$(du -sh "$OUTDIR/$name" | cut -f1)
  echo "  $name: $count frames, ${w}x${h} $CODEC q${q}, $size"
}

MW=$((DW / 2))
MH=$((DH / 2))
# One notch cheaper for the mobile tier, in whichever direction the codec's
# quality scale happens to run.
if [ "$CODEC" = webp ]; then MQ=$((DQ - 6)); else MQ=$((DQ + 2)); fi

emit_tier desktop "$DW" "$DH" "$DQ"
emit_tier mobile  "$MW" "$MH" "$MQ"

COUNT=$(find "$OUTDIR/desktop" -name "*.$EXT" | wc -l | tr -d ' ')

# Per-frame background colour, sampled twice: a 16px block inside the top-left
# corner and another inside the bottom-left, each averaged to one pixel.
#
# Added for proof 05, which paints the page in the frame's own background so the
# picture has no edge anywhere. That only works if the runtime knows what the
# background IS, and it is not a constant. Twice over:
#
#   Across the clip. That source sits on #f6f6f4 for six of its seven segments
#   and on pure #ffffff for the other one, switching in a single frame. A
#   hand-declared colour is right most of the time and visibly wrong the rest.
#
#   Within a frame. Its closing passage is a near-black GRADIENT, and no single
#   colour matches a gradient. Sampling both ends lets the page carry the same
#   falloff the frame does instead of picking a value that is too light at one
#   end and too dark at the other.
#
# Two ffmpeg passes for the whole sequence rather than two per frame. Both
# corners are background in every frame of every clip in this repo, which is
# true of most footage and guaranteed for none: a frame with content in its
# corner reports that content as its background. Proofs that do not read these
# fields are unaffected either way.
sample_edge() {
  ffmpeg -v error -i "$IN" \
    -vf "${GRADE},scale=${DW}:${DH}:flags=lanczos,fps=${TARGET}/${DURATION},crop=16:16:4:$1,scale=1:1" \
    -frames:v "$TARGET" -f rawvideo -pix_fmt rgb24 - 2>/dev/null \
    | xxd -p -c 3 | sed 's/^/"#/; s/$/"/' | paste -sd, - || true
}
PLATES_TOP=$(sample_edge 4)
PLATES_BOTTOM=$(sample_edge $((DH - 20)))
[ -n "$PLATES_TOP" ] || PLATES_TOP='"#000000"'
[ -n "$PLATES_BOTTOM" ] || PLATES_BOTTOM="$PLATES_TOP"

cat > "$OUTDIR/manifest.json" <<JSON
{
  "frameCount": $COUNT,
  "profile": "$PROFILE",
  "codec": "$EXT",
  "pattern": "frames/{tier}/{index}.$EXT",
  "indexPad": 4,
  "indexBase": 1,
  "tiers": {
    "desktop": { "width": $DW, "height": $DH },
    "mobile":  { "width": $MW, "height": $MH }
  },
  "platesTop": [$PLATES_TOP],
  "platesBottom": [$PLATES_BOTTOM]
}
JSON

echo "wrote $OUTDIR/manifest.json"
