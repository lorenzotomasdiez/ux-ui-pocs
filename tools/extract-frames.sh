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
#   -p  grade profile: gray | color | cool | product | flat | lift  (default gray)
#   -W  desktop tier width                (default 960)
#   -H  desktop tier height               (default 540)
#   -c  codec: jpg | webp                 (default jpg)
#   -x  source crop, ffmpeg w:h:x:y, applied before everything else (optional)
#   -q  desktop quality. For jpg, 2-31 and lower is better. For webp, 0-100
#       and HIGHER is better. Defaults: 14 for jpg, 74 for webp.
#   -r  emit a fine ROW probe of this many rows (optional, off by default)
#   -R  restrict that row probe to a centred core of this fraction of the frame
#       width (optional, default 1 = the whole row)
#   -T  trim the source, as start:duration in seconds (optional)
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
CROP=""
ROWS=0
ROWCORE=1
TRIM=""

while getopts "i:o:n:p:W:H:q:c:x:r:R:T:" opt; do
  case "$opt" in
    i) IN="$OPTARG" ;;
    o) OUTDIR="$OPTARG" ;;
    n) TARGET="$OPTARG" ;;
    p) PROFILE="$OPTARG" ;;
    W) DW="$OPTARG" ;;
    H) DH="$OPTARG" ;;
    q) DQ="$OPTARG" ;;
    c) CODEC="$OPTARG" ;;
    x) CROP="$OPTARG" ;;
    r) ROWS="$OPTARG" ;;
    R) ROWCORE="$OPTARG" ;;
    T) TRIM="$OPTARG" ;;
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
  lift)
    # POC 6: the first profile written to protect an input rather than to
    # improve an output.
    #
    # Every profile above treats the shadows as the cheapest part of the frame.
    # gray, color and cool all push contrast and pull brightness DOWN, which is
    # correct when the shadow is just the dark bit behind the subject.
    #
    # In proof 06 the shadow is the page's typographic real estate. The runtime
    # reads a luminance probe out of these frames and uses it to decide where
    # the headline can go, so a crushed shadow is not a lost detail, it is a
    # corrupted input to the layout. Ten frames of clipped black all measure as
    # "safe, put type here" and then the light arrives and they were not.
    #
    # So: lift the black point a little, back the contrast off slightly rather
    # than adding it, and deband. Near-black gradients across 720x1200 are the
    # exact case 8 bits per channel handles worst, and this frame is four
    # fifths near-black gradient. gradfun dithers the steps out before the
    # encoder ever sees them, which is both truer and cheaper than asking the
    # encoder to preserve banding it would rather smooth away.
    #
    # No unsharp, unlike every other profile that keeps its colour. There is
    # almost no fine detail here to buy back, and the one hard edge in the
    # frame is the shaft of key light, where a sharpen puts a bright ring on
    # the dark side. That ring lands in the shadow, which is to say in the type.
    GRADE="eq=contrast=0.97:brightness=0.022:gamma=1.04,gradfun=strength=1.2:radius=16"
    ;;
  *)
    echo "unknown profile: $PROFILE (expected gray, color, cool, product, flat or lift)" >&2; exit 2 ;;
esac

# An optional source crop, applied before the grade so the grade never sees
# pixels the page will not show. Added for proof 06, whose source carries a
# generator watermark burned into the bottom of every frame.
[ -n "$CROP" ] && GRADE="crop=${CROP},${GRADE}"

DURATION=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$IN")
SRC_FRAMES=$(ffprobe -v error -select_streams v:0 -count_packets \
  -show_entries stream=nb_read_packets -of csv=p=0 "$IN")

# An optional trim, as input options rather than a filter, so the decoder skips
# the discarded frames instead of decoding and dropping them.
#
# Added for proof 08, whose source is topped and tailed with generator
# artefacts: the first twelve frames open from an animated letterbox and the
# last sixteen carry nine rows of black along the bottom edge. Those are not
# footage. They are the tool that made it clearing its throat.
#
# A crop cannot fix it, because the bars are not the same size on every frame -
# the opening ones animate from 87 rows to zero - so cropping to the worst case
# would throw away 12% of every good frame in the clip to accommodate twelve bad
# ones. Trimming discards exactly the bad frames and nothing else.
#
# DURATION is overwritten because everything downstream resamples against it,
# and a clip that is 8.83 seconds long resampled as if it were 10 would emit its
# last eighteen frames as duplicates of a frame that no longer exists.
TRIM_ARGS=()
if [ -n "$TRIM" ]; then
  TRIM_START="${TRIM%%:*}"
  TRIM_LEN="${TRIM##*:}"
  TRIM_ARGS=(-ss "$TRIM_START" -t "$TRIM_LEN")
  DURATION="$TRIM_LEN"
fi

echo "source: $IN ($SRC_FRAMES frames, ${DURATION}s${TRIM:+, trimmed to $TRIM})"
echo "target: $TARGET frames, profile=$PROFILE -> $OUTDIR"

emit_tier() {
  local name="$1" w="$2" h="$3" q="$4"
  rm -rf "${OUTDIR:?}/$name"
  mkdir -p "$OUTDIR/$name"
  local enc=(-q:v "$q")
  [ "$CODEC" = webp ] && enc=(-c:v libwebp -quality "$q")
  # The fps filter resamples to exactly TARGET frames across the clip's
  # duration, so frame count is independent of the source frame rate.
  ffmpeg -y -hide_banner -loglevel error \
    ${TRIM_ARGS[@]+"${TRIM_ARGS[@]}"} -i "$IN" \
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
  ffmpeg -v error ${TRIM_ARGS[@]+"${TRIM_ARGS[@]}"} -i "$IN" \
    -vf "${GRADE},scale=${DW}:${DH}:flags=lanczos,fps=${TARGET}/${DURATION},crop=16:16:4:$1,scale=1:1" \
    -frames:v "$TARGET" -f rawvideo -pix_fmt rgb24 - 2>/dev/null \
    | xxd -p -c 3 | sed 's/^/"#/; s/$/"/' | paste -sd, - || true
}
PLATES_TOP=$(sample_edge 4)
PLATES_BOTTOM=$(sample_edge $((DH - 20)))
[ -n "$PLATES_TOP" ] || PLATES_TOP='"#000000"'
[ -n "$PLATES_BOTTOM" ] || PLATES_BOTTOM="$PLATES_TOP"

# Per-frame luminance probe: each frame reduced to a coarse grid holding the
# BRIGHTEST pixel in each cell, one byte per cell, hex encoded, one string per
# frame. Plus a one-byte-per-frame mean exposure.
#
# Added for proof 06, which places its type by measuring the film's own light
# rather than by composing against a still. Anything that wants to know how
# bright a region of a frame is - to put type in the dark part of it, to fade an
# overlay, to follow the exposure - can answer that from this without ever
# reading pixels back off a canvas at runtime.
#
# The grid is nine columns wide and as many rows as makes the cells square, so a
# region measured in frame space maps to a whole number of cells in both
# directions. At 9x15 that is 135 bytes per frame: the whole probe for a
# 120-frame sequence is smaller than one of its frames.
#
# --- Why the maximum, and not the average ---
#
# The first version area-averaged, which is the obvious reduction and the wrong
# one. The question a caller is asking is "can I put white type here", and one
# bright pixel under one glyph ruins it. An 80x80 cell is 6400 pixels, so a
# five-pixel specular streak at 240 inside a field of 40 averages to 40.15 and
# is invisible.
#
# That is not hypothetical. It shipped. Proof 06's later beats were certified at
# 9:1 by the averaged probe and measured 1.1:1 against actual decoded pixels,
# because the bag's lit base sat inside the block. Across this clip the average
# understates the true peak by 52 per cell and by as much as 217.
#
# So: a cascade of 3x3 morphological dilations, one per pixel of cell radius,
# followed by a nearest-neighbour reduction that samples the middle of each
# cell. After N dilations that sample equals the maximum over an (2N+1) square,
# so at N = half the cell width it is the maximum over the cell. Verified
# against a brute-force per-cell maximum: it never under-reports by more than 1
# in 255, and where it errs it errs high, which is the safe direction.
#
# --- Why it reads the emitted frames rather than the source ---
#
# Because lossy compression can make a peak BRIGHTER than the original. Ringing
# overshoots. Probing the source and then shipping WebP left the probe
# under-reporting the delivered pixels by up to 12 in 255, which is a silent
# erosion of exactly the margin the probe exists to guarantee.
#
# Reading the encoded tier costs one extra decode pass and removes the entire
# error term: the probe now describes the bytes the browser downloads. The
# mobile tier is not probed separately. It is the same picture at half the
# resolution, and downscaling averages, so its peaks are lower than the ones
# certified here - conservative in the right direction.
PCOLS=9
PROWS=$(( (PCOLS * DH + DW / 2) / DW ))
DILATIONS=$(( DW / PCOLS / 2 ))
DILATE=$(printf 'dilation,%.0s' $(seq "$DILATIONS") | sed 's/,$//')

PROBE=$(ffmpeg -v error -framerate 25 -i "$OUTDIR/desktop/%04d.$EXT" \
  -vf "format=gray,${DILATE},scale=${PCOLS}:${PROWS}:flags=neighbor" \
  -frames:v "$TARGET" -f rawvideo -pix_fmt gray - 2>/dev/null \
  | xxd -p -c $((PCOLS * PROWS)) | sed 's/^/"/; s/$/"/' | paste -sd, - || true)
[ -n "$PROBE" ] || PROBE='""'

# Mean exposure is a genuinely different question from peak luminance - "how lit
# is the room" rather than "is anything bright here" - so it gets its own
# measurement rather than being derived from a grid of maxima, which would
# answer neither.
EXPOSURE=$(ffmpeg -v error -framerate 25 -i "$OUTDIR/desktop/%04d.$EXT" \
  -vf "format=gray,scale=1:1:flags=area" \
  -frames:v "$TARGET" -f rawvideo -pix_fmt gray - 2>/dev/null \
  | xxd -p -c 1 | sed 's/^/"/; s/$/"/' | paste -sd, - || true)
[ -n "$EXPOSURE" ] || EXPOSURE='""'

# Optional fine ROW probe: one byte per horizontal band of the frame, the MEAN
# luminance of every pixel in it. Off unless -r is passed, and absent from the
# manifest when off, so every proof written before it is byte-identical.
#
# Added for proof 07, which has to know where the layers of an exploding burger
# ARE in order to hang a label off each one. The 9-wide grid above cannot answer
# that: at 752x416 its cells are 46px tall, and the gap that opens between the
# patty and the garnish is around 30px at its widest. Two layers and the void
# between them land in one cell and reduce to "something is lit here".
#
# So the vertical axis gets its own measurement, at 104 bands instead of 9 - one
# per four source rows - and the horizontal axis is discarded entirely.
#
# --- Why the mean here, and the maximum up there ---
#
# They are answering different questions and the reductions are not
# interchangeable. The grid above is asked "can I put white type in this cell",
# where one bright pixel under one glyph decides the answer, so it must report
# the worst case and takes the maximum.
#
# This probe is asked "how much subject is on this band", and the maximum is
# useless for that: this clip throws specular highlights off wet ketchup and off
# the shoulder of a cola bottle, and any band containing one of them reports
# 255. Ten consecutive bands at 255 describe a burger and a background equally
# well. The mean does not care about one hot pixel and rises in proportion to
# how much of the band is lit, which is the actual signal. Measured across the
# exploded passage, band peaks run 61-69 against 5-8 in the gaps between layers:
# an order of magnitude, out of a reduction that costs one byte.
#
# 104 bands is 104 bytes per frame. The whole probe for 180 frames is 19 KB,
# which is smaller than one frame.
#
# --- Why the band can be narrower than the frame ---
#
# `-R` restricts the probe to a centred core of the frame width, and it defaults
# to the whole row, which is the only value proof 07 ever needed. Its clip is a
# burger lit against a matte black studio wall, so a band's mean IS the subject:
# there is nothing else in the row to average with.
#
# Proof 08's clip is the same burger in a restaurant. The background is a lit
# bar with bokeh highlights in it, and the burger sits on a sheet of crumpled
# white paper that is the brightest thing in the frame by some distance. A
# full-width mean there measures the room. Thresholded at every value from 0.20
# to 0.70 it never once separates the four layers: it finds the crown, the
# cheese and the paper, and misses the patty entirely, because the patty is
# brown and the room behind it is brighter than it is.
#
# Restricted to the middle half of the frame the same reduction separates all
# four across 47 consecutive frames. Nothing about the measurement changed
# except that it stopped averaging the subject with the furniture.
#
# The core is not a guess. On proof 08's clip the subject spans 29.8% to 68.1%
# of frame width through the passage being measured, so a centred 50% window
# clears it by five points on each side, and the read is identical at 44%.
if [ "$ROWS" -gt 0 ]; then
  ROWCROP=""
  if [ "$ROWCORE" != 1 ]; then
    ROWCROP="crop=iw*${ROWCORE}:ih:iw*(1-${ROWCORE})/2:0,"
  fi
  ROWPROBE=$(ffmpeg -v error -framerate 25 -i "$OUTDIR/desktop/%04d.$EXT" \
    -vf "${ROWCROP}format=gray,scale=1:${ROWS}:flags=area" \
    -frames:v "$TARGET" -f rawvideo -pix_fmt gray - 2>/dev/null \
    | xxd -p -c "$ROWS" | sed 's/^/"/; s/$/"/' | paste -sd, - || true)
  [ -n "$ROWPROBE" ] || ROWPROBE='""'
  ROWJSON=$(printf ',\n  "rowProbeRows": %s,\n  "rowProbeKind": "mean",\n  "rowProbeCore": %s,\n  "rowProbe": [%s]' \
    "$ROWS" "$ROWCORE" "$ROWPROBE")
else
  ROWJSON=""
fi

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
  "platesBottom": [$PLATES_BOTTOM],
  "probeCols": $PCOLS,
  "probeRows": $PROWS,
  "probeKind": "max",
  "probe": [$PROBE],
  "exposure": [$EXPOSURE]$ROWJSON
}
JSON

echo "wrote $OUTDIR/manifest.json"
