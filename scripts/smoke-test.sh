#!/usr/bin/env bash
# Runs an image and checks that it serves the app, as CI does before pushing it. No Supabase is
# needed: signed out, the server answers on its own.
#   scripts/smoke-test.sh <image> [commit]
# With a commit, /version must report that image and that commit. PORT changes the local port.
set -euo pipefail

image=${1:?usage: scripts/smoke-test.sh <image> [commit]}
commit=${2:-}
port=${PORT:-3000}
name="cafeotheque-smoke-$$"
base="http://127.0.0.1:$port"

docker run -d --name "$name" -p "127.0.0.1:$port:3000" \
  -e SUPABASE_URL=http://supabase.invalid -e SUPABASE_PUBLISHABLE_KEY=smoke-test \
  "$image" >/dev/null
cleanup() {
  local status=$?
  if [ "$status" -ne 0 ]; then
    echo "--- container logs"
    docker logs "$name" 2>&1 | tail -50
  fi
  docker rm -f "$name" >/dev/null 2>&1 || true
}
trap cleanup EXIT

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

# The server is up when /version answers.
for _ in $(seq 1 30); do
  curl -fs "$base/version" >/dev/null && break
  sleep 1
done
version=$(curl -fs "$base/version") || fail "/version does not answer"
echo "/version: $version"
if [ -n "$commit" ]; then
  [[ $version == *"\"image\":\"$image\""* ]] || fail "/version does not report image $image"
  [[ $version == *"\"commit\":\"$commit\""* ]] || fail "/version does not report commit $commit"
fi

# Signed out, the dial sends to the sign-in page, which renders.
location=$(curl -fs -o /dev/null -w '%{redirect_url}' "$base/") || fail "/ does not answer"
[[ $location == */sign-in* ]] || fail "/ does not send to /sign-in but to '$location'"
page=$(curl -fs "$base/sign-in") || fail "/sign-in does not answer"
[[ $page == *'<html lang="'* && $page == *'type="email"'* ]] || fail "/sign-in has no e-mail field"

# What the Dockerfile copies next to the server: scripts, icons, the barcode decoder.
script=$(grep -o '/_next/static/[^"]*\.js' <<<"$page" | head -1 || true)
[ -n "$script" ] || fail "/sign-in links no script"
wasm=$(docker exec "$name" sh -c 'cd public && ls zxing/*.wasm | head -1')
[ -n "$wasm" ] || fail "the barcode decoder is not in the image"
for path in "$script" /manifest.webmanifest /icons/icon-512.png "/$wasm"; do
  curl -fs -o /dev/null "$base$path" || fail "$path is missing"
done

echo "OK: $image serves the app"
