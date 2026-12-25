#!/bin/sh
# Finds out whether this computer can run the skill's scripts and Storybook, and prints the
# exact commands to fix it. It is a shell script because it has to work when Node is missing.
# It only reads: it never installs anything and never changes a default version.
#
#   sh <skill-root>/scripts/check_node.sh [project-root]
#
# Exit codes: 0 ready, 2 Node missing, 3 Node too old.

# Storybook 11 needs 22.12; the bundled template's checks import .ts files, which needs 22.18.
REQUIRED=22.18.0
root=${1:-.}

# at_least A B: true when version A >= version B. Missing parts count as 0.
at_least() {
  awk -v a="$1" -v b="$2" 'BEGIN {
    split(a, x, "."); split(b, y, ".")
    for (i = 1; i <= 3; i++) { if (x[i] + 0 > y[i] + 0) exit 0; if (x[i] + 0 < y[i] + 0) exit 1 }
    exit 0
  }'
}

current=$(node -v 2>/dev/null | sed 's/^v//')
if [ -z "$current" ]; then status=missing; code=2
elif at_least "$current" "$REQUIRED"; then status=ok; code=0
else status=outdated; code=3; fi

echo "Node status: $status"
[ -n "$current" ] && echo "Current: v$current ($(command -v node))"
echo "Required: v$REQUIRED or later"

# A project may ask for its own version. "22" means the newest 22, so compare it as 22.999.
pin=
for name in .nvmrc .node-version; do
  if [ -z "$pin" ] && [ -f "$root/$name" ]; then
    pin=$(tr -d ' \r\n\tv' < "$root/$name"); pin_file=$name
  fi
done
wanted=lts
case $pin in
  "") ;;
  [0-9]*)
    case $pin in *.*.*) full=$pin ;; *.*) full=$pin.999 ;; *) full=$pin.999.999 ;; esac
    if at_least "$full" "$REQUIRED"; then
      wanted=$pin; echo "Project pin: $pin ($pin_file)"
    else
      echo "Project pin: $pin ($pin_file) is too old for Storybook. Ask before changing it."
    fi ;;
  *) echo "Project pin: $(tr -d '\r\n' < "$root/$pin_file") ($pin_file)" ;;
esac

[ "$code" -eq 0 ] && exit 0

# A newer Node is often installed already and just not the default.
best=; best_bin=
for bin in \
  "${NVM_DIR:-$HOME/.nvm}"/versions/node/*/bin \
  "${FNM_DIR:-$HOME/.local/share/fnm}"/node-versions/*/installation/bin \
  "$HOME/Library/Application Support/fnm"/node-versions/*/installation/bin \
  "${VOLTA_HOME:-$HOME/.volta}"/tools/image/node/*/bin \
  "${MISE_DATA_DIR:-$HOME/.local/share/mise}"/installs/node/*/bin \
  "${ASDF_DATA_DIR:-$HOME/.asdf}"/installs/nodejs/*/bin \
  /opt/homebrew/opt/node*/bin /usr/local/opt/node*/bin; do
  [ -x "$bin/node" ] || continue
  version=$("$bin/node" -v 2>/dev/null | sed 's/^v//')
  [ -n "$version" ] && at_least "$version" "$REQUIRED" || continue
  if [ -z "$best" ] || at_least "$version" "$best"; then best=$version; best_bin=$bin; fi
done

nvm_sh=${NVM_DIR:-$HOME/.nvm}/nvm.sh
if [ -n "$best" ]; then
  echo "Already installed: v$best ($best_bin)"
  echo "Use it in every command of this run: export PATH=\"$best_bin:\$PATH\""
  case $best_bin in
    */.nvm/*|"${NVM_DIR:-/none}"/*) echo "Make it the default (ask first): . \"$nvm_sh\" && nvm alias default $best" ;;
    *fnm*) echo "Make it the default (ask first): fnm default $best" ;;
    */.volta/*) echo "Make it the default (ask first): volta install node@$best" ;;
  esac
  exit "$code"
fi

if [ "$wanted" = lts ]; then flag=--lts; at=lts; else flag=$wanted; at=$wanted; fi
if [ -s "$nvm_sh" ]; then
  echo "Install (ask first): . \"$nvm_sh\" && nvm install $flag"
elif command -v fnm >/dev/null 2>&1; then
  echo "Install (ask first): fnm install $flag"
elif command -v volta >/dev/null 2>&1; then
  echo "Install (ask first): volta install node@$at"
elif command -v mise >/dev/null 2>&1; then
  echo "Install (ask first): mise install node@$at"
elif command -v winget.exe >/dev/null 2>&1; then
  echo "Install (ask first): winget install OpenJS.NodeJS.LTS"
elif command -v brew >/dev/null 2>&1; then
  echo "Install (ask first): brew install node"
else
  echo "Install: no version manager found. Follow references/node-setup.md, or download the LTS installer from https://nodejs.org"
fi
exit "$code"
