#!/usr/bin/env bash
# Legt die Dateien eines Beitrags auf dem Medien-Branch ab, damit Buffer sie ueber eine oeffentliche Adresse holen kann.
#
#   scripts/lege-medien-ab.sh <schluessel>      Ordner werbung/ausgabe/<schluessel>
#
# Der Branch claude/social-medien-<Quartal> enthaelt nur Bilder und Videos. Er wird nie in main uebernommen und kann
# geloescht werden, sobald seine Beitraege veroeffentlicht sind (Buffer behaelt eine eigene Kopie).
set -euo pipefail
[ $# -eq 1 ] || { echo "Nutzung: $0 <schluessel>" >&2; exit 2; }
schluessel="$1"
[[ "$schluessel" =~ ^[a-z0-9][a-z0-9-]{2,60}$ ]] || { echo "Ungueltiger Schluessel" >&2; exit 2; }
wurzel="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
quelle="$wurzel/werbung/ausgabe/$schluessel"
[ -d "$quelle" ] || { echo "Kein Ordner $quelle" >&2; exit 1; }
branch="claude/social-medien-$(date +%Y)-q$(( ($(date +%-m) - 1) / 3 + 1 ))"
ordner="$(date +%Y-%m)/$schluessel"
baum="$(mktemp -d)"
trap 'git -C "$wurzel" worktree remove --force "$baum" >/dev/null 2>&1 || true; git -C "$wurzel" branch -qD "neu-$$" >/dev/null 2>&1 || true; rm -rf "$baum"' EXIT
rmdir "$baum"
if git -C "$wurzel" ls-remote --exit-code --heads origin "$branch" >/dev/null 2>&1; then
  git -C "$wurzel" fetch -q origin "+refs/heads/$branch:refs/remotes/origin/$branch"
  git -C "$wurzel" worktree add -q --detach "$baum" "origin/$branch"
else
  git -C "$wurzel" worktree add -q --detach --no-checkout "$baum" HEAD
  git -C "$baum" checkout -q --orphan "neu-$$" && git -C "$baum" rm -rfq --cached . >/dev/null 2>&1 || true
  echo "Bilder und Videos fuer Facebook und Instagram. Erzeugt mit scripts/erzeuge-beitrag.mjs." > "$baum/LIESMICH.txt"
fi
mkdir -p "$baum/$ordner"
find "$quelle" -maxdepth 1 -type f \( -name '*.jpg' -o -name '*.mp4' \) -exec cp {} "$baum/$ordner/" \;
git -C "$baum" add LIESMICH.txt "$ordner"
git -C "$baum" diff --cached --quiet || git -C "$baum" commit -qm "Beitrag $schluessel"
git -C "$baum" push -q origin "HEAD:refs/heads/$branch"
for f in "$baum/$ordner"/*; do echo "https://raw.githubusercontent.com/lernzeit/lernzeit/$branch/$ordner/$(basename "$f")"; done
