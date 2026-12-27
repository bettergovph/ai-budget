#!/usr/bin/env bash
# The bicam report on the multi-purpose building and flood control pages: data/hgab/2027/{mpb-years,flood-compare}/bicam.{json,csv}.
# See scripts/infra-bicam/build.py and docs/hgab-mpb-compare.md. Reuses the multi-purpose map's environment
# (scripts/hgab-mpb-years/run.sh): its venv, pinned workbench files, the 2023 PSA shapefiles and centroid cache.
#   npm run build:infra-bicam        (after build:bicam, and the map's and flood control's lines)
#   UPSTREAM_DIR, SHAPES_DIR, VENV   as scripts/hgab-mpb-years/run.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../.." && pwd)"
UPSTREAM_DIR="${UPSTREAM_DIR:-/tmp/hgab-mpb-years-upstream}"
LOCAL_SHAPES=/tmp/dpwh-nep-head/dpwh_coor2psgc_geomapping/philippines-psgc-shapefiles/data/2023
if [ -z "${SHAPES_DIR:-}" ]; then [ -d "$LOCAL_SHAPES" ] && SHAPES_DIR="$LOCAL_SHAPES" || SHAPES_DIR=/tmp/hgab-mpb-years-shapes/2023; fi
VENV="${VENV:-/tmp/hgab-mpb-years-venv}"
[ -x "$VENV/bin/python" ] || { echo "no venv at $VENV: run npm run build:hgab-mpb-years once (it also fetches the shapefiles)" >&2; exit 1; }
py="$VENV/bin/python"
up="$("$py" -I "$root/scripts/hgab-mpb-years/upstream.py" "$UPSTREAM_DIR")"
cd "$root"
"$py" -I "$here/build.py" --upstream="$up" --shapes="$SHAPES_DIR" --data="$root/data"
