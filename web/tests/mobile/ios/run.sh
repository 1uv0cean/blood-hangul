#!/usr/bin/env bash
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && ${RUNNER_ENVIRONMENT:-} == github-hosted && ${RUNNER_OS:-} == macOS ]]
case "$DEMO_URL" in
    http://127.0.0.1:8787/|https://1uv0cean.github.io/blood-hangul/) ;;
    *) exit 1 ;;
esac
evidence="$PWD/.cache/evidence"
mkdir -p "$evidence"
tmp=$(mktemp -d)
cp web/tests/mobile/ios/{App.swift,KeyboardTests.swift,project.rb} "$tmp/"
cd "$tmp"
[[ $EXPECTED_VERSION =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]
sed -i '' -e "s|__DEMO_URL__|$DEMO_URL|" -e "s|__EXPECTED_VERSION__|$EXPECTED_VERSION|" KeyboardTests.swift
if ! ruby -rxcodeproj -e 'exit 0' 2>/dev/null; then gem install xcodeproj -v 1.27.0 --no-document; fi
ruby project.rb
xcodebuild -version
case "$DEVICE" in
    ios) major=18; model=16 ;;
    ios26) major=26; model=17 ;;
    *) exit 1 ;;
esac
runtime=$(xcrun simctl list runtimes -j | python3 -c '
import json,sys
available = [r for r in json.load(sys.stdin)["runtimes"]
             if r["isAvailable"] and r["name"].startswith("iOS " + sys.argv[1] + ".")]
print(max(available, key=lambda r: tuple(map(int, r["version"].split("."))))["identifier"])' "$major")
echo "$runtime"
id=$(xcrun simctl create Hangul "com.apple.CoreSimulator.SimDeviceType.iPhone-$model" "$runtime")
data="$HOME/Library/Developer/CoreSimulator/Devices/$id/data"
collect() {
    xcrun simctl io "$id" screenshot "$evidence/ios-screen.png" || true
    find "$data/Containers/Data/Application" -name 'ios-*.png' -exec cp '{}' "$evidence/" \; || true
    xcrun simctl shutdown "$id" || true
}
trap collect EXIT
# An external keyboard hides the software keyboard even on a headless Mac runner.
defaults write com.apple.iphonesimulator ConnectHardwareKeyboard -bool NO
defaults write com.apple.iphonesimulator DevicePreferences -dict-add "$id" '{ConnectHardwareKeyboard = 0;}'
xcrun simctl boot "$id"
xcrun simctl bootstatus "$id" -b
prefs() { xcrun simctl spawn "$id" defaults "$@"; }
prefs write NSGlobalDomain AppleLanguages -array ko-KR en-US
prefs write NSGlobalDomain AppleLocale -string ko_KR
prefs write NSGlobalDomain AppleKeyboards -array 'ko_KR@sw=Korean-2Set;hw=Automatic'
prefs write NSGlobalDomain AppleKeyboardsExpanded -bool YES
prefs write NSGlobalDomain KeyboardAutocorrection -bool NO
xcrun simctl shutdown "$id"
xcrun simctl boot "$id"
xcrun simctl bootstatus "$id" -b
prefs read NSGlobalDomain AppleKeyboards
xcodebuild test -scheme Playground -destination "platform=iOS Simulator,id=$id" \
  -parallel-testing-enabled NO -derivedDataPath "$tmp/build" 2>&1 | tee "$evidence/ios-test.log" | \
    grep -E 'Observed|Layout|Keyboard|error:|Testing |Test Case |passed|failed|XCTAssert' | cut -c1-300
