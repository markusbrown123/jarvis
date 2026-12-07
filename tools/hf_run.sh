#!/bin/bash
# tools/hf_run.sh SRC.glb NAME LENGTH_M GROUP(garage|station) [rot_z_deg] [web_tris] [mode]
# Polish in Blender; hi GLB, .blend and previews to renders/hf_models/NAME, web GLB to public/GROUP/hf/NAME.glb
set -e
R=$HOME/jarvis; B=${BLENDER:-$HOME/Applications/Blender.app/Contents/MacOS/Blender}
SRC=$1; NAME=$2; LEN=$3; GROUP=$4; ROT=${5:-0}; WEB=${6:-80000}; MODE=${7:-car}
O=$R/renders/hf_models/$NAME; mkdir -p "$O" "$R/public/$GROUP/hf"
"$B" -b --python "$R/tools/hf_polish.py" -- "$SRC" "$O" "$NAME" "$LEN" "$ROT" "$WEB" "$MODE" 2>&1 | grep -E "POLISHED|WEB|DONE|Traceback|Error"
"$B" -b --python "$R/tools/hf_preview.py" -- "$O" "$NAME" "$MODE" 2>&1 | grep -E "PREVIEW|Traceback|Error"
mv "$O/${NAME}_web.glb" "$R/public/$GROUP/hf/$NAME.glb"
