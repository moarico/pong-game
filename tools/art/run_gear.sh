# usage: run_gear.sh <folder with the .glb files> <work folder> <blender>
set -e; cd "$(dirname "$0")"; ALL="ar ar_h shotgun shotgun_h smg smg_h pistol pistol_h sniper sniper_h rocket lmg lmg_h jetski speedboat ammobox supply bus"
mkdir -p "$2/raw" "$2/tex"; [ -f "$2/raw/bus.npz" ] || python3 -I gear1.py "$1" "$2/raw" $ALL
"$3" -b --python-use-system-env -P gear2.py -- "$2/raw" "$2/tex" "$2/gear.bin" $ALL 2>&1 | grep -E "OKK|Error|line [0-9]"
python3 -I gear3.py "$2/raw" "$2/tex"; du -sh "$2/tex"
