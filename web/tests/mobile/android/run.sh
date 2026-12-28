#!/usr/bin/env bash
# Real-keyboard check of the playground on a fresh Android 15 emulator. Disposable CI runners only.
# Usage: DEMO_URL=http://127.0.0.1:8787/ bash web/tests/mobile/android/run.sh
set -euo pipefail

die() { echo "android test: $*" >&2; exit 1; }

[[ ${GITHUB_ACTIONS:-} == true && ${RUNNER_ENVIRONMENT:-} == github-hosted && ${ImageOS:-} == ubuntu24 &&
   $(uname -s) == Linux && $(uname -m) == x86_64 ]] || die 'runs only on a GitHub-hosted ubuntu-24.04 X64 runner'
case ${DEMO_URL:-} in
  http://127.0.0.1:8787/) target=local ;;
  https://1uv0cean.github.io/blood-hangul/) target=pages ;;
  *) die 'DEMO_URL must be http://127.0.0.1:8787/ or https://1uv0cean.github.io/blood-hangul/' ;;
esac
[[ -r /dev/kvm && -w /dev/kvm ]] || die '/dev/kvm is not accessible'

here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
root=$(cd "$here/../../../.." && pwd)
export JAVA_HOME=${JAVA_HOME_17_X64:-${JAVA_HOME:?JDK 17 is required}}
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"
sdk=$ANDROID_HOME/cmdline-tools/latest/bin
tools=$ANDROID_HOME/build-tools/35.0.0
jar=$ANDROID_HOME/platforms/android-35/android.jar
image='system-images;android-35;google_apis;x86_64'
export EVIDENCE=$root/.cache/evidence/android/$target
work=$(mktemp -d "${RUNNER_TEMP:?}/hangul-android.XXXXXX")
export ANDROID_AVD_HOME=$work/avd
export ANDROID_SERIAL=emulator-5584
mkdir -p "$EVIDENCE" "$ANDROID_AVD_HOME"

adbe() { timeout 120 adb -s "$ANDROID_SERIAL" "$@"; }

emulator_pid=
finish() {
  status=$?
  set +e
  if [[ -n $emulator_pid ]] && kill -0 "$emulator_pid" 2>/dev/null; then
    adbe exec-out screencap -p >"$EVIDENCE/final.png"
    adbe shell uiautomator dump /sdcard/final.xml >/dev/null && adbe pull /sdcard/final.xml "$EVIDENCE/final.xml" >/dev/null
    adbe logcat -d -s HANGUL:I AndroidRuntime:E chromium:E >"$EVIDENCE/test.log"
    adbe shell dumpsys input_method >"$EVIDENCE/input_method.txt"
    adbe shell dumpsys window | grep -Ei 'InputMethod|ime|navigationBars' >"$EVIDENCE/window.txt"
    adbe emu kill >/dev/null
    for _ in {1..30}; do kill -0 "$emulator_pid" 2>/dev/null || break; sleep 1; done
    kill "$emulator_pid" 2>/dev/null
  fi
  echo "android test: exit $status, evidence in $EVIDENCE"
  exit "$status"
}
trap finish EXIT

# KeliBoard 5.1.0, pinned by hash.
curl -fsSL --retry 3 -o "$work/keliboard.apk" \
  https://github.com/GPLaider/KeliBoard/releases/download/v5.1.0/KeliBoard_5.1.0-GPLaider.apk
echo "18c7e8b195ce92d3e95e27124ea9e93baee08c01d88cbdfab6fe8e86014920b3  $work/keliboard.apk" | sha256sum -c -
ime_package=$("$tools/aapt2" dump packagename "$work/keliboard.apk")

# No license automation: with stdin closed an unaccepted license makes the install fail.
"$sdk/sdkmanager" --install emulator "$image" </dev/null
[[ -x $ANDROID_HOME/emulator/emulator && -d $ANDROID_HOME/system-images/android-35/google_apis/x86_64 ]] ||
  die 'emulator or system image missing (is the SDK license accepted?)'

# The WebView app, signed with a throwaway key.
mkdir "$work/classes" "$work/dex"
javac -encoding utf-8 -source 8 -target 8 -bootclasspath "$jar" -d "$work/classes" "$here/Main.java"
"$tools/d8" --lib "$jar" --min-api 30 --output "$work/dex" "$work"/classes/dev/hanguldroid/*.class
"$tools/aapt2" link -I "$jar" --manifest "$here/AndroidManifest.xml" \
  --min-sdk-version 30 --target-sdk-version 34 -o "$work/unsigned.apk"
zip -qj "$work/unsigned.apk" "$work/dex/classes.dex"
"$tools/zipalign" 4 "$work/unsigned.apk" "$work/app.apk"
keytool -genkeypair -keystore "$work/debug.keystore" -storepass android -keypass android \
  -alias debug -dname CN=Debug -keyalg RSA -validity 2
"$tools/apksigner" sign --ks "$work/debug.keystore" --ks-pass pass:android "$work/app.apk"

echo no | "$sdk/avdmanager" create avd -n hangul -k "$image" -d pixel_6
echo 'hw.keyboard=no' >>"$ANDROID_AVD_HOME/hangul.avd/config.ini"

adb start-server
! adb devices | grep -q "^$ANDROID_SERIAL[[:space:]]" || die "$ANDROID_SERIAL already exists; refusing to touch it"
"$ANDROID_HOME/emulator/emulator" -avd hangul -port 5584 -no-window -no-audio -no-boot-anim \
  -no-snapshot -memory 3072 -cores 2 -gpu swiftshader >"$EVIDENCE/emulator.log" 2>&1 &
emulator_pid=$!

booted() {
  for _ in {1..180}; do
    kill -0 "$emulator_pid" 2>/dev/null || die 'emulator exited'
    [[ $(adbe shell getprop sys.boot_completed 2>/dev/null | tr -d '\r') == 1 ]] &&
      adbe shell pm path android >/dev/null 2>&1 && return
    sleep 3
  done
  die 'emulator did not boot'
}
booted
[[ $(adbe emu avd name | head -1 | tr -d '\r') == hangul ]] || die "$ANDROID_SERIAL is not our AVD"

# ko-KR before the keyboard is installed, so its first start offers two-set Korean and English.
adbe root
adbe wait-for-device
adbe shell 'setprop persist.sys.locale ko-KR; settings put system system_locales ko-KR'
adbe shell 'stop; setprop sys.boot_completed 0; start'
booted
adbe shell am get-config >"$EVIDENCE/config.txt"
grep -q 'ko-rKR' "$EVIDENCE/config.txt" || die 'ko-KR locale was not applied'

adbe shell settings put secure show_ime_with_hard_keyboard 1
adbe shell settings put global window_animation_scale 0
adbe shell settings put global transition_animation_scale 0
adbe shell settings put global animator_duration_scale 0
adbe shell 'input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard'
adbe install "$work/keliboard.apk"
adbe install "$work/app.apk"
ime=$(adbe shell ime list -a -s | tr -d '\r' | grep "^$ime_package/" | head -1) || die 'KeliBoard IME not found'
adbe shell ime enable "$ime"
adbe shell ime set "$ime"

[[ $target != local ]] || adbe reverse tcp:8787 tcp:8787
adbe shell dumpsys webviewupdate | grep 'Current WebView' || true
adbe shell am start -W -n dev.hanguldroid/.Main --es url "$DEMO_URL"

IME_PACKAGE=$ime_package timeout 600 python3 "$here/test.py"
