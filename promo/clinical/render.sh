#!/bin/bash
# The whole film: half-second parts, four at a time on one core each, then the picture, the sound and both together.
# Parts that are already there are kept, so a stopped run can go on. A quick draft: SIZE=640x360 SPP=8 FPS=30 ./render.sh draft.mp4
set -e -o pipefail
O=$(realpath -m "${1:-$(dirname "$0")/../peckish-dish-film-clinical.mp4}"); cd "$(dirname "$0")"
export SIZE=${SIZE:-1920x1080} SPP=${SPP:-32} FPS=${FPS:-60}; export P=parts/${SIZE}_${SPP}_${FPS}; mkdir -p "$P"
paste -d' ' <(seq -f %04.1f 0 .5 19) <(seq -f %04.1f .5 .5 19.5) | OMP_NUM_THREADS=1 xargs -P 4 -L 1 sh -c '[ -f $P/$0.mkv ] || { python3 clinic.py --range $0 $1 --size $SIZE --spp $SPP --fps $FPS --master -o $P/$0.new.mkv && mv $P/$0.new.mkv $P/$0.mkv; }'
for t in $(seq -f %04.1f 0 .5 19); do echo "file '$t.mkv'"; done > "$P/list.txt"
# zscale spreads the rounding to 8 bits as a fine pattern: the film is almost all white, and plain rounding draws rings in it
ffmpeg -y -loglevel error -f concat -safe 0 -i "$P/list.txt" -vf "format=gbrp,zscale=matrixin=gbr:matrix=709:rangein=full:range=limited:primariesin=709:primaries=709:transferin=709:transfer=709:dither=ordered,format=yuv420p" \
  -c:v libx264 -preset slow -crf 15 -x264-params "colorprim=bt709:transfer=bt709:colormatrix=bt709:aq-mode=3:aq-strength=1.2:deblock=-1,-1:psy-rd=0.6,0.15" "$P/picture.mp4"
python3 clinic_sound.py -o "$P/sound.wav"
ffmpeg -y -loglevel error -i "$P/picture.mp4" -i "$P/sound.wav" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -movflags +faststart "$O"
echo "$O"
