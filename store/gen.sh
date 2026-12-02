#!/bin/bash
# 用法：./store/gen.sh [shot_N_语言 …]。默认补齐全部海报，已批准的 PNG 跳过。
# Dragon Loot 使用完整插画：英文优先读取 art/prompts/store_painted_N.prompt.txt；
# 本地化附对应英文母图，使用 store/briefs/posters/ 正式简报，输出 art/raw/store/illustrated/。
cd "$(dirname "$0")/.." || exit 1
mode=$(python3 tools/store/briefs.py --mode) || exit 1
if [[ "$mode" == illustrated ]]; then
  exec python3 tools/store/briefs.py --generate "$@"
fi

# 旧项目保留原来的参考图、PNG 和 JPEG 定稿流程。
RAW=art/raw/store
OUT=$RAW/posters
mkdir -p "$OUT" store/posters
run() {
  k="$1"
  [ -s "$OUT/$k.png" ] && { echo "skip $k"; return; }
  command -v codex >/dev/null || { echo "缺少 codex" >&2; return 1; }
  python3 -c 'from PIL import Image' || { echo "旧工程导出 JPEG 需要 Pillow" >&2; return 1; }
  # 参照：风格表 + 同一画面的旧插画（构图参考，都是我们自己的图）
  base=$(echo "$k" | sed -E 's/_(en|zh_CN|zh_TW|ja|ko|de|fr|es|pt|it|ru|tr)$//')
  refs="--image=$RAW/ref_style.png"
  [ -f "$RAW/$base.png" ] && refs="$refs --image=$RAW/$base.png"
  codex exec --skip-git-repo-check --sandbox workspace-write $refs -- "$(cat store/briefs/posters/$k.txt)" < /dev/null > "$OUT/$k.log" 2>&1
  # 路径里不会有空格、括号、反引号、方括号（Codex 有时把路径写成 Markdown 链接，旧的匹配会把前面的字一起吞进来）
  p=$(grep -o "/[^][ ()\`]*/generated_images/[^][ ()\`]*\.png" "$OUT/$k.log" | tail -1)
  [ -n "$p" ] && [ ! -f "$p" ] && p=""
  # 日志里没写图的路径：按会话号找这次会话出的图，取最后一张（Codex 有时画两张，最后一张是定稿）
  if [ -z "$p" ]; then
    sid=$(grep -o "session id: [0-9a-f-]*" "$OUT/$k.log" | head -1 | cut -d' ' -f3)
    [ -n "$sid" ] && p=$(ls -t "$HOME/.codex/generated_images/$sid/"*.png 2>/dev/null | head -1)
  fi
  [ -n "$p" ] && cp "$p" "$OUT/$k.png"
  # 比例不对（竖图该是 9:19.5 左右，画成了 2:3 这种宽的，导出时会裁掉两边的字）：删掉重画，最多再试两次
  if [ -s "$OUT/$k.png" ] && ! python3 -c "
import sys; from PIL import Image
w, h = Image.open('$OUT/$k.png').size
sys.exit(0 if ('$k'.startswith('feature') and w / h > 1.8) or (not '$k'.startswith('feature') and w / h < 0.5) else 1)"; then
    rm -f "$OUT/$k.png"
    tries=$((${tries:-0} + 1))
    [ $tries -le 2 ] && { tries=$tries run "$k"; return; }
  fi
  # 定稿另存一份 JPEG 进仓库（store/posters/，导出各商店尺寸从这里读；原图 PNG 太大不进仓库）
  [ -s "$OUT/$k.png" ] || { echo "未生成 $k" >&2; return 1; }
  python3 -c "from PIL import Image; Image.open('$OUT/$k.png').convert('RGB').save('store/posters/$k.jpg', quality=90, optimize=True)" || return 1
  echo "done $k ok"
}
export -f run
export RAW OUT
if [[ $# -gt 0 ]]; then
  names=("$@")
else
  names=()
  for file in store/briefs/posters/*.txt; do
    name=${file##*/}
    names+=("${name%.txt}")
  done
fi
for name in "${names[@]}"; do
  [[ "$name" =~ ^[a-zA-Z0-9_]+$ && -s "store/briefs/posters/$name.txt" ]] || { echo "无效海报名或缺少简报：$name" >&2; exit 1; }
done
printf '%s\0' "${names[@]}" | xargs -0 -P 6 -n 1 bash -c 'run "$1"' _
