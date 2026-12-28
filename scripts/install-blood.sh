#!/bin/sh
# Linux and macOS counterpart of install-blood.ps1. Changes only .cache/blood.
set -eu
case "$(uname -s)-$(uname -m)" in
  Linux-x86_64) host=linux-x86_64 sha=0c5e90877eda2a174500dbe02f37b35b0c5e771a7e60919b3eb42cb517fd7e84 ;;
  Linux-aarch64) host=linux-arm64 sha=68a0dd09f4386ee8a39c4120857e015fc94afa1830ca98341bb7a0fb294b2249 ;;
  Darwin-arm64) host=macos-arm64 sha=d480f13c805a11a829297fd5dcc9cb0cef71fbcbbacae87725dd3edaabdbe566 ;;
  *) echo "Unsupported host: $(uname -sm)" >&2; exit 1 ;;
esac
cache="$(cd "$(dirname "$0")/.." && pwd)/.cache/blood"
name="blood-0.0.25-$host.tar.gz"
mkdir -p "$cache/0.0.25"
archive="$cache/$name"
if [ ! -f "$archive" ]; then
  tmp=$(mktemp "$archive.XXXXXX")
  trap 'rm -f "$tmp"' EXIT
  curl -fsSL --retry 3 -o "$tmp" "https://github.com/anomalyco/blood/releases/download/v0.0.25/$name"
  printf '%s  %s\n' "$sha" "$tmp" | shasum -a 256 -c -
  mv "$tmp" "$archive"
else
  printf '%s  %s\n' "$sha" "$archive" | shasum -a 256 -c -
fi
# The archive has blood and std-store/ at its root.
[ -x "$cache/0.0.25/blood" ] || tar -xzf "$cache/$name" -C "$cache/0.0.25"
BLOOD_TOOLCHAIN=local "$cache/0.0.25/blood" --version
