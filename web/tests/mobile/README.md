# Testing Korean keyboards

Use this check for changes to search, the WebAssembly bridge or the input fields. It runs in fresh virtual devices on GitHub-hosted runners. The tests tap **on-screen keys** and inspect the query and the highlighted span in the real playground after each change.

| Device | Input method | Browser surface |
| --- | --- | --- |
| Pixel 6 Android 15 emulator | [KeliBoard 5.1.0](https://github.com/GPLaider/KeliBoard/releases/tag/v5.1.0), Korean two-set | Android System WebView |
| iPhone 16 iOS 18 Simulator or iPhone 17 iOS 26 Simulator | Apple Korean two-set keyboard | WKWebView |

### Run

Choose [Native Korean keyboards](https://github.com/1uv0cean/blood-hangul/actions/workflows/mobile.yml) → **Run workflow** on a branch with this file. Choose `build` to compile the selected commit or `pages` to test the current public site. The page must display the version in `package.blood`. Select all devices, or choose `android`, `ios` (18) or `ios26`.

```sh
gh workflow run mobile.yml -f target=build -f device=all
gh workflow run mobile.yml -f target=pages -f device=all
```

The workflow runs only on request. It uses read-only repository permissions. The build target shares one Linux build between devices, served over loopback. The Pages target opens the HTTPS site. The launchers require disposable hosted runners and refuse other URLs. They install test apps and configure the **virtual devices only**. The test input is a fixed public example. Use the `android-keyboard`, `ios-keyboard` and `ios26-keyboard` artifacts for screenshots and the run log for observations. Evidence expires after seven days.

### What to verify

1. Open the search field and delete the default `ㅎㄱ` using the keyboard.
2. Check that the first edit folds the example chips and advanced options. Type `ㅎ → 하 → 한 → 한ㄱ → 한그 → 한글`. The target row is `한글 교실`. The highlight changes from `한` to `한글` when the second initial appears.
3. Backspace once and restore the removed jamo or syllable. Confirm a space and type `교실`. Watch the `ㅅ` move from `굣` to `교시`.
4. Check that the completed phrase and the full highlighted result survive the final commit. The observers count trusted input events. They never set the query or create keyboard events. WebKit can update Hangul text without sending `compositionstart` or `compositionend`. We check the actual values and highlighted text after each tap.
5. Inspect `typed.png` on Android and `ios-phrase.png` on iOS. The query and the first result must both be visible above the keyboard. In WKWebView the visible viewport can extend underneath the keyboard. The iOS test also measures the bottom of the row relative to the native input frame and reserves 80 points above the keys for the accessory bar.
6. Fill the field with repeated taps. Complete the last syllable as `ㅎ → 하 → 한` in position 120, enter one extra consonant, then dismiss the keyboard or commit the space. The field should still hold exactly 120 characters ending in `한`.

On a physical phone, also try interrupting a composition, switching keyboards and editing in the middle of a 120-character line. The [browser tests](../playground.mjs) cover the length limit, caret and missing composition events with controlled input in Chromium and WebKit. The virtual-device runs cannot certify physical phones, Gboard, Samsung Keyboard, third-party iOS keyboards or other layouts.
