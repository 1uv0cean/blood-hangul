"""Type on the real KeliBoard with `input tap` and check what the playground shows. Started by run.sh."""
import json
import os
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

SERIAL = os.environ['ANDROID_SERIAL']
OUT = os.environ['EVIDENCE']
IME_PACKAGE = os.environ['IME_PACKAGE']
assert re.fullmatch(r'emulator-55\d\d', SERIAL), SERIAL

# Pixel 6 portrait with KeliBoard 5.1.0. Keep these offsets in dp, not screen pixels.
# A key is (row 0-3, x as a fraction of the keyboard width).
STRIP_DP = 40  # toolbar/suggestion strip above the four key rows
BOTTOM_DP = 30  # space below the bottom row, before the Android navigation bar
KEYS = {
    'ㄱ': (0, .35),   # ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔ
    'ㄴ': (1, .20),   # ㅁㄴㅇㄹㅎㅗㅓㅏㅣ (half-key indent)
    'ㄹ': (1, .40),
    'ㅎ': (1, .50),
    'ㅏ': (1, .80),
    'ㅡ': (2, .80),   # shift ㅋㅌㅊㅍㅠㅜㅡ delete
    'ㅅ': (0, .45),
    'ㅛ': (0, .55),
    'ㅣ': (1, .90),
    'del': (2, .925),
    'lang': (3, .30),  # only used when the keyboard starts in English
    'space': (3, .55),
}
TARGET = '한글 교실'


def adb(*args):
    return subprocess.run(['adb', '-s', SERIAL, *args], check=True, capture_output=True,
                          timeout=60).stdout.decode('utf-8', 'replace')


def state():
    lines = adb('logcat', '-d', '-v', 'raw', '-s', 'HANGUL:I').splitlines()
    for line in reversed(lines):
        if line.startswith('"'):
            return json.loads(json.loads(line))
    return None


def wait(what, ready, seconds=15):
    end = time.time() + seconds
    while True:
        value = ready()
        if value:
            return value
        if time.time() > end:
            raise AssertionError(f'timed out: {what}; last state: {json.dumps(state(), ensure_ascii=False)}')
        time.sleep(.3)


def save(name):
    with open(f'{OUT}/{name}.png', 'wb') as f:
        subprocess.run(['adb', '-s', SERIAL, 'exec-out', 'screencap', '-p'], check=True, stdout=f, timeout=60)
    if name != '00-keyboard':
        return
    remote = f'/sdcard/ui-{name}.xml'
    try:
        # --windows also lists the IME window where the image supports it.
        adb('shell', f'uiautomator dump --windows {remote}; test -s {remote} || uiautomator dump {remote}')
        adb('pull', remote, f'{OUT}/{name}.xml')
    except subprocess.SubprocessError as error:
        print(f'UI dump failed for {name}: {error}', file=sys.stderr)


def frame(kind):
    found = re.search(rf'type={kind} frame=\[(\d+),(\d+)\]\[(\d+),(\d+)\][^\n]*? visible=true',
                      adb('shell', 'dumpsys', 'window'))
    return [int(n) for n in found.groups()] if found else None


def keyboard_points():
    left, top, right, bottom = wait('IME window', lambda: frame('ime'))
    nav = frame('navigationBars')
    if nav and top < nav[1] < bottom:
        bottom = nav[1]
    density = int(re.findall(r'density: (\d+)', adb('shell', 'wm', 'density'))[-1]) / 160
    first = top + STRIP_DP * density
    height = (bottom - BOTTOM_DP * density - first) / 4
    points = {key: (round(left + x * (right - left)), round(first + (row + .5) * height))
              for key, (row, x) in KEYS.items()}
    with open(f'{OUT}/keys.json', 'w', encoding='utf-8') as f:
        json.dump({'keyboard': [left, top, right, bottom], 'density': density, 'points': points},
                  f, ensure_ascii=False, indent=2)
    return points


def tap(point):
    adb('shell', 'input', 'tap', str(point[0]), str(point[1]))


def focus(value):
    # Slow emulator boots sometimes show a System UI wait dialog over the app. Wait for
    # System UI only. An app or keyboard failure must still fail the test.
    for attempt in range(5):
        if state()['focused']:
            return
        xml = f'/sdcard/focus-{attempt}.xml'
        try:
            adb('shell', 'uiautomator', 'dump', xml)
            nodes = ET.fromstring(adb('shell', 'cat', xml))
        except (subprocess.SubprocessError, ET.ParseError) as error:
            # Android may kill the accessibility dumper while the emulator is booting.
            print('Waiting for accessibility after boot:', error, flush=True)
            time.sleep(3)
            continue
        field = next((node for node in nodes.iter('node') if node.get('package') == 'dev.hanguldroid'
                      and node.get('class') == 'android.widget.EditText' and node.get('text') == value), None)
        if field is not None:
            left, top, right, bottom = map(int, re.findall(r'\d+', field.get('bounds')))
            if right > left and bottom > top:
                tap((round(left + .6 * (right - left)), (top + bottom) // 2))
                for _ in range(10):
                    time.sleep(.3)
                    if state()['focused']:
                        return
            continue
        title = nodes.find(".//node[@resource-id='android:id/alertTitle']")
        button = nodes.find(".//node[@resource-id='android:id/aerr_wait']")
        if title is None or button is None or not title.get('text', '').startswith(('시스템 UI', 'System UI')):
            time.sleep(1)
            continue
        print('Waiting for Android System UI after emulator startup')
        left, top, right, bottom = map(int, re.findall(r'\d+', button.get('bounds')))
        tap(((left + right) // 2, (top + bottom) // 2))
        time.sleep(3)
    wait('#q focused', lambda: state()['focused'])


def marks(page):
    return [hit['marks'] for hit in page['hits'] if hit['text'] == TARGET]


step = 0


def press(points, key, value, mark=None):
    """Tap one key; the field must become `value` through trusted input and TARGET must highlight `mark`."""
    global step
    step += 1
    before = state()['trusted']
    tap(points[key])

    def ready():
        page = state()
        ok = page['value'] == value and page['trusted'] > before and page['focused'] and not page['untrusted']
        if mark:
            ok = ok and [[m.strip() for m in row] for row in marks(page)] == [[mark]]
        return ok and page
    try:
        page = wait(f'step {step}: {key} -> {value!r}, mark {mark!r}', ready)
    finally:
        save(f'{step:02d}-{key}')
    print(f'OK {step:02d} {key}: {value!r} {marks(page)}', flush=True)
    return page


def check_limit():
    # Use actual taps even for the prefix. The final ㅎ at position 120 must still compose to 한.
    focus(TARGET)
    wait('keyboard reopened', lambda: frame('ime'), 30)
    time.sleep(1)
    points = keyboard_points()
    base = TARGET + ' '
    first = press(points, 'space', base, TARGET)
    x, y = points['ㅎ']
    repeats = 120 - len(base)
    for at in range(0, repeats, 12):
        n = min(repeats, at + 12)
        adb('shell', ' && '.join([f'input tap {x} {y}'] * (n - at)))
        wait(f'key {n}', lambda: (p := state()) and p['value'] == base + 'ㅎ' * n and
             p['trusted'] >= first['trusted'] + n and not p['untrusted'])
    prefix = base + 'ㅎ' * (repeats - 1)
    press(points, 'ㅏ', prefix + '하')
    press(points, 'ㄴ', prefix + '한')
    # The 121st character may exceed the limit during composition only.
    before = state()['trusted']
    tap(points['ㄱ'])
    extra = wait('121st initial', lambda: (p := state()) and p['trusted'] > before and p)
    assert extra['value'] == prefix + '한ㄱ' and not extra['untrusted'], extra
    tap((960, 380))
    last = wait('120 characters after blur', lambda: (p := state()) and not p['focused'] and
                p['value'] == prefix + '한' and p)
    assert last['started'] == last['ended'] and not last['untrusted'], last
    save('limit')
    print('PASS: composed 한 in position 120 and trimmed the overflow on commit')


def main():
    page = wait('playground ready', lambda: (p := state()) and p['hits'] and p, 90)
    time.sleep(1)  # wait for the first layout to settle
    page = state()
    print('Testing', page['version'], flush=True)
    assert page['version'] == os.environ['EXPECTED_VERSION'], page
    assert page['value'] == 'ㅎㄱ', page
    assert marks(page) == [['한글']], page
    save('00-loaded')
    focus('ㅎㄱ')
    wait('IME window', lambda: frame('ime'), 30)
    time.sleep(3)  # first KeliBoard start and the resize animation
    current = adb('shell', 'settings', 'get', 'secure', 'default_input_method').strip()
    assert current.startswith(IME_PACKAGE + '/'), current
    save('00-keyboard')
    points = keyboard_points()

    press(points, 'del', 'ㅎ', '한')
    press(points, 'del', '')

    # Verify the actual keyboard, including the language switch if needed.
    before = state()['trusted']
    tap(points['ㅎ'])
    typed = wait('first key', lambda: (p := state())['trusted'] > before and p['value'])
    if typed.isascii():
        print(f'Keyboard started in a Latin layout ({typed!r}); switching with the language key')
        save('00-latin')
        press(points, 'del', '')
        tap(points['lang'])
        time.sleep(1)
    else:
        press(points, 'del', '')

    for key, value, mark in [('ㅎ', 'ㅎ', '한'), ('ㅏ', '하', '한'), ('ㄴ', '한', '한'),
                             ('ㄱ', '한ㄱ', '한글'), ('ㅡ', '한그', '한글'), ('ㄹ', '한글', '한글')]:
        press(points, key, value, mark)
    press(points, 'del', '한그', '한글')  # two-set IMEs remove one jamo while composing
    page = press(points, 'ㄹ', '한글', '한글')
    # An IME may use a non-composing input without sending compositionend on a space.
    # Confirm the committed prefix by typing another word, including a resyllabified ㅅ.
    page = press(points, 'space', '한글 ', '한글')
    assert page['finalInput'], page
    for key, value, mark in [('ㄱ', '한글 ㄱ', '한글 교'), ('ㅛ', '한글 교', '한글 교'),
                             ('ㅅ', '한글 굣', TARGET), ('ㅣ', '한글 교시', TARGET), ('ㄹ', TARGET, TARGET)]:
        page = press(points, key, value, mark)
    wait('query and first result visible above the keyboard', lambda: state()['onScreen'])
    save('typed')
    # Tap the blank space to the right of the collapsed controls under #q. Focus must leave the field without losing text.
    tap((960, 380))
    page = wait('committed text after blur', lambda: (p := state()) and not p['focused'] and
                p['value'] == TARGET and marks(p) == [[TARGET]] and p)
    assert page['started'] == page['ended'], page
    assert page['composing'] > 0, 'no composing input was seen: the text did not come from an IME composition'
    assert not page['untrusted'], page
    print(f'PASS: trusted={page["trusted"]} composing={page["composing"]} '
          f'compositionstart={page["started"]} compositionend={page["ended"]}')
    save('committed')
    with open(f'{OUT}/phrase.json', 'w', encoding='utf-8') as f:
        json.dump(page, f, ensure_ascii=False, indent=2)
    check_limit()


try:
    main()
finally:
    with open(f'{OUT}/state.json', 'w', encoding='utf-8') as f:
        json.dump(state(), f, ensure_ascii=False, indent=2)
