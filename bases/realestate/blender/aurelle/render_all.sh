#!/bin/bash
# Full 4K batch: every plan's cutaway + room views, the hero, the lobby. Free, local, Cycles on the Metal GPU.
set -e
cd "$(dirname "$0")"
B=${BLENDER:-$HOME/Applications/Blender.app/Contents/MacOS/Blender}
O=${OUT:-$HOME/jarvis/bases/realestate/out/aurelle-render/4k}
S=${SAMPLES:-128}
mkdir -p "$O"
$B -b --python build_plan.py -- plan=A views=cutaway,living,kitchen,primary,bath res=3840x2400 samples=$S out=$O
$B -b --python build_plan.py -- plan=B views=cutaway,living,kitchen,primary,bath res=3840x2400 samples=$S out=$O
$B -b --python build_plan.py -- plan=P views=cutaway,library,living,kitchen,primary,bath res=3840x2400 samples=$S out=$O
$B -b --python build_tower.py -- views=hero res=3840x2160 samples=$((S+32)) out=$O
$B -b --python build_lobby.py -- res=3840x2400 samples=$S out=$O
echo ALL_DONE
