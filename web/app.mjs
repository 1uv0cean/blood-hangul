// UI only. Every Hangul operation below is a call into the Blood WASM engine.

const LIMIT = 120; // Unicode scalars per input or row.
const MAX_ROWS = 30;
const KINDS = [['topic', 'Topic', '은/는'], ['subject', 'Subject', '이/가'], ['object', 'Object', '을/를'], ['and', 'And', '과/와'], ['direction', 'Direction', '으로/로']];
// The last row is written as conjoining jamo (U+11xx) so the byte range differs from what the eye counts.
const SAMPLE_ROWS = ['한글 교실', '한국어 사전', '환경 보고서', '감사 인사', '서울역', '😀\u1109\u1165\u110b\u116e\u11af 노트'];

const EN = {
  docTitle: 'blood-hangul playground: Korean text in Blood',
  description: 'Run Hangul initial search, particle selection, two-set keyboard and jamo conversion from the Blood library in your browser. Your text stays in your browser.',
  navLabel: 'Documentation and language', tabsLabel: 'Features', guide: 'README',
  title: 'Korean text processing in pure Blood',
  lead: 'Your text stays in this browser.',
  copyInstall: 'Copy install command',
  engineError: 'Could not load the Blood engine. Check your connection and try again.', retry: 'Try again',
  tabSearch: 'Search', tabParticle: 'Particles', tabKeys: 'Keyboard', tabJamo: 'Jamo',
  searchLabel: 'Query',
  searchHelp: 'Mix initials and exact syllables in the same query. Up to 120 characters.',
  examples: 'Examples', copyResult: 'Copy result', editRows: 'Edit the searched text',
  rowsLabel: 'One item per line. Up to 30 lines, 120 characters each.', resetRows: 'Restore the sample list',
  wordLabel: 'Word to attach a particle to',
  wordHelp: 'The particle depends on the final consonant of the last character. Up to 120 characters.',
  direction: 'Direction', fromKeys: 'English keys → Hangul', toKeys: 'Hangul → English keys',
  keysLabel: 'Input',
  keysHelp: 'English words are converted too. Let users choose whether to apply a suggestion. Up to 120 characters.',
  result: 'Result', operation: 'Operation', decompose: 'Decompose', compose: 'Compose', initials: 'Initials',
  style: 'Jamo style', compatibility: 'Compatibility', conjoining: 'Conjoining',
  jamoHelp: 'Compatibility jamo are readable standalone letters. Conjoining jamo keep their role in the syllable. Up to 120 characters.',
  copyCode: 'Copy code', run: 'Paste into main.blood of an app with the package installed, then run blood run.',
  footInstall: 'Install and API (README)', footDocs: 'API reference', footBench: 'Benchmarks', footLicense: 'MIT license',
  manual: 'Automatic copy is unavailable. Press Ctrl+C or ⌘C to copy the selected text.', close: 'Close',
};

const TEXT = {
  ko: {
    loading: 'Blood 엔진을 불러오는 중입니다.', failed: '엔진이 없어 실행할 수 없습니다.',
    count: (n, m) => `${n}개 항목 중 ${m}개 일치`,
    emptyQuery: '검색어를 입력하면 일치하는 항목이 여기에 나타납니다.',
    noHits: '일치하는 항목이 없습니다. 예제 검색어를 누르거나 검색 대상을 편집해 보세요.',
    noRows: '검색 대상이 비어 있습니다. 아래에서 문장을 추가하세요.',
    bytes: 'UTF-8 바이트', initialsOf: '초성', conjoined: '결합형 자모 원문',
    cut: n => `${n}자를 넘는 입력은 잘랐습니다.`,
    useExpanded: text => `‘${text}’ 초성으로 검색`,
    rowLimit: '처음 30개 항목에서 줄마다 120자까지만 검색했습니다. 원문은 그대로입니다.',
    tooLong: '변환 결과가 길어 입력을 그대로 두었습니다. 결과 복사로 전체를 복사하세요.',
    longQuery: '펼친 검색어가 120자를 넘습니다. 검색어를 줄여 주세요.',
    emptyWord: '단어를 입력하세요.', ready: result => `조사 5종 · ${result}`,
    unknown: c => `마지막 글자 '${c}'의 발음을 판단할 수 없어 None을 돌려줍니다. 숫자, 영문, 기호, 이모지는 추측하지 않습니다.`,
    emptyOut: '입력하면 결과가 바로 나타납니다.',
    copied: '복사했습니다.', nothing: '복사할 결과가 없습니다.',
    otherLang: 'EN',
    explain: {
      search: 'find_match는 가장 앞의 일치 하나를 원문 UTF-8 바이트 범위로 돌려줍니다. 그 범위로 원문을 잘라 바로 강조할 수 있습니다. 검색어가 비었거나 일치가 없으면 None입니다.',
      particle: 'with_particle은 원문에 조사를 붙여 Option<str>로 돌려줍니다. ㄹ 받침은 서울로처럼 로를 고르고, 발음을 알 수 없으면 None입니다.',
      keys: 'from_keys와 to_keys는 두벌식 자판 배열을 따릅니다. 영어 의도는 추측하지 않으며, 임의의 혼합 문자열은 왕복 변환이 보장되지 않습니다.',
      jamo: 'decompose와 compose는 호환형과 결합형을 구분합니다. initials는 음절마다 초성 하나를 남기고 다른 글자는 보존합니다.',
    },
    comment: { none: '일치하면 원문의 그 구간이 출력됩니다.', unknown: '발음을 알 수 없으면 None입니다.' },
  },
  en: {
    loading: 'Loading the Blood engine.', failed: 'Cannot run without the engine.',
    count: (n, m) => `${m} of ${n} items match`,
    emptyQuery: 'Type a query to see matching items here.',
    noHits: 'No item matches. Try an example query or edit the searched text.',
    noRows: 'There is nothing to search. Add a line below.',
    bytes: 'UTF-8 bytes', initialsOf: 'initials', conjoined: 'stored as conjoining jamo',
    cut: n => `Input beyond ${n} characters was cut.`,
    useExpanded: text => `Search for the initials “${text}”`,
    rowLimit: 'Searched up to 120 characters in each of the first 30 non-empty rows. Your text is unchanged.',
    tooLong: 'The result is too long to use as input. Use Copy result to keep the full text.',
    longQuery: 'The expanded query exceeds 120 characters. Shorten the query first.',
    emptyWord: 'Type a word.', ready: result => `Five particles · ${result}`,
    unknown: c => `The sound of the last character '${c}' is unknown, so the result is None. Digits, Latin letters, symbols and emoji are not guessed.`,
    emptyOut: 'Type to see the result.',
    copied: 'Copied.', nothing: 'There is no result to copy.',
    otherLang: '한국어',
    explain: {
      search: 'find_match returns the earliest match as a byte range in the original UTF-8 text, so you can slice and highlight it directly. An empty query or no match gives None.',
      particle: 'with_particle returns the word plus its particle as Option<str>. A final ㄹ takes 로, as in 서울로. An unknown sound gives None.',
      keys: 'from_keys and to_keys follow the Korean two-set layout. English intent is not guessed, and arbitrary mixed text may not round-trip.',
      jamo: 'decompose and compose keep compatibility and conjoining jamo apart. initials keeps one consonant per syllable and preserves everything else.',
    },
    comment: { none: 'Prints the matched slice of the original text.', unknown: 'None when the sound is unknown.' },
  },
};

/** A Blood string literal. `$` starts interpolation, so it is doubled; invisible characters become \u{..}. */
export function lit(value) {
  const named = { '\\': '\\\\', '"': '\\"', $: '$$', '\n': '\\n', '\r': '\\r', '\t': '\\t' };
  return `"${value.replace(/[\\"$]|[\p{C}\p{Zl}\p{Zp}\u1100-\u11ff]/gu,
    c => named[c] ?? `\\u{${c.codePointAt(0).toString(16)}}`)}"`;
}

export function snippet(tab, s, lang = 'ko') {
  const note = TEXT[lang].comment;
  const body = {
    search: () => [`// ${note.none}`, `let text = ${lit(s.text)}`,
      `if hangul.find_match(text, ${lit(s.query)}) is .Some(m) {`, '    let _ = dbg(text[m.start..m.end].clone())', '}'],
    particle: () => [`let word = ${lit(s.word)}`, `// ${note.unknown}`,
      ...KINDS.map(([, variant]) => `let _ = dbg(hangul.with_particle(word, .${variant}))`)],
    keys: () => [`let _ = dbg(hangul.${s.dir}_keys(${lit(s.input)}))`],
    jamo: () => [`let _ = dbg(hangul.${s.op}(${lit(s.input)}${s.op === 'initials' ? '' : `, .${s.style === 'conjoining' ? 'Conjoining' : 'Compatibility'}`}))`],
  }[tab]();
  return `namespace my_app\n\npub fn main() {\n${body.map(line => `    ${line}`).join('\n')}\n}\n`;
}

function boot() {
  const $ = id => document.getElementById(id);
  const all = selector => [...document.querySelectorAll(selector)];
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  // A full result may be longer than a typed input (값 → rkqt). Keep it intact on reversal.
  const maxTyped = new WeakMap();
  const clamp = (value, cap = LIMIT) => [...value.slice(0, 2 * cap)].slice(0, cap).join('');
  const read = id => clamp($(id).value, maxTyped.get($(id)) ?? LIMIT);
  function useResult(id, value) {
    const length = [...value].length;
    if (length > 5 * LIMIT) {
      toast(t().tooLong);
      return false;
    }
    maxTyped.set($(id), Math.max(LIMIT, length));
    $(id).value = value;
    return true;
  }
  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', { ignoreBOM: true });

  const korean = new Map(all('[data-i18n]').map(n => [n, n.textContent]));
  const koreanLabels = new Map(all('[data-i18n-label]').map(n => [n, n.getAttribute('aria-label')]));
  const koreanMeta = [document.title, document.querySelector('meta[name=description]').content];

  let lang = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'ko';
  let engine = null;
  let status = 'loading';
  let tab = 'search';
  let dir = 'from';
  let op = 'decompose';
  let style = 'compatibility';
  const copies = { search: '', particle: '', keys: '', jamo: '' };
  const t = () => TEXT[lang];

  $('rows').value = SAMPLE_ROWS.join('\n');

  function searchRows() {
    const source = $('rows').value.split('\n').filter(Boolean);
    const rows = source.slice(0, MAX_ROWS).map(row => clamp(row));
    const cut = source.length > MAX_ROWS || rows.some((row, i) => row !== source[i]);
    $('rows-limit').hidden = !cut;
    $('rows-limit').textContent = cut ? t().rowLimit : '';
    return rows;
  }

  function highlighted(row, range) {
    const bytes = encoder.encode(row);
    const cut = (a, b) => decoder.decode(bytes.subarray(a, b));
    const node = el('span', 'text');
    const match = cut(range.start, range.end);
    node.append(cut(0, range.start), el('mark', match.length > 6 ? 'long' : '', match), cut(range.end));
    return node;
  }

  function renderSearch() {
    const query = read('q');
    const rows = searchRows();
    const expanded = engine.expandInitialClusters(query);
    const suggestion = $('expand-clusters');
    suggestion.hidden = expanded === query;
    suggestion.textContent = suggestion.hidden ? '' : t().useExpanded(expanded);
    const hits = [];
    for (const row of rows) {
      const range = engine.find(row, query);
      if (range) hits.push([row, range]);
    }
    $('count').textContent = query ? t().count(rows.length, hits.length) : '';
    $('hits').replaceChildren(...hits.map(([row, range]) => {
      const item = el('li');
      const conjoined = /[\u1100-\u11ff]/.test(row) ? `, ${t().conjoined}` : '';
      item.append(highlighted(row, range), el('span', 'range', `${t().bytes} [${range.start}, ${range.end})`),
        el('span', 'meta', `${t().initialsOf} ${engine.initials(row)}${conjoined}`));
      return item;
    }));
    if (!hits.length) $('hits').append(el('li', 'empty', !rows.length ? t().noRows : query ? t().noHits : t().emptyQuery));
    copies.search = hits.map(([row]) => row).join('\n');
  }

  function renderParticle() {
    const word = read('word');
    const lines = [];
    let unknown = false;
    $('particles').replaceChildren(...KINDS.map(([kind, , label]) => {
      const out = word ? engine.withParticle(word, kind) : null;
      const row = el('div');
      const value = el('dd');
      if (out === null) {
        unknown ||= Boolean(word);
        value.append(el('span', 'none', word ? 'None' : '…'));
      } else {
        lines.push(out);
        value.append(word, el('mark', '', out.slice(word.length)));
      }
      row.append(el('dt', '', label), value);
      return row;
    }));
    $('particle-status').textContent = !word ? t().emptyWord : unknown ? t().unknown([...word].at(-1)) : t().ready(lines.at(-1));
    copies.particle = lines.join('\n');
  }

  function renderKeys() {
    const input = read('keys');
    copies.keys = dir === 'from' ? engine.fromKeys(input) : engine.toKeys(input);
    $('keys-out').textContent = copies.keys;
  }

  function renderJamo() {
    const input = read('jamo');
    copies.jamo = op === 'initials' ? engine.initials(input) : engine[op](input, style);
    $('jamo-out').textContent = copies.jamo;
    // Conjoining jamo look like finished syllables, so show what is really in the string.
    $('codepoints').textContent = [...copies.jamo].slice(0, 48)
      .map(c => `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`).join(' ') + ([...copies.jamo].length > 48 ? ' …' : '');
  }

  const renderers = { search: renderSearch, particle: renderParticle, keys: renderKeys, jamo: renderJamo };

  function renderCode() {
    let state;
    if (tab === 'search') {
      // The snippet searches one string: the first row that matches, else the first row.
      const query = read('q');
      const rows = searchRows();
      state = { query, text: (engine && rows.find(row => engine.find(row, query))) ?? rows[0] ?? '' };
    } else if (tab === 'particle') state = { word: read('word') };
    else if (tab === 'keys') state = { dir, input: read('keys') };
    else state = { op, style, input: read('jamo') };

    // Colour strings, comments and keywords. The text content stays exactly the snippet.
    const lines = snippet(tab, state, lang).match(/[^\n]*\n/g);
    $('snippet').replaceChildren(...lines.map(line => {
      const node = el('span', line.startsWith('        ') ? 'line deep' : line.startsWith(' ') ? 'line indent' : 'line');
      const parts = line.split(/("(?:\\.|[^"\\])*"|\/\/[^\n]*|\b(?:namespace|pub|fn|let|if|is)\b)/);
      node.append(...parts.map((part, i) =>
        i % 2 ? el('span', part[0] === '"' ? 't-str' : part[0] === '/' ? 't-com' : 't-key', part) : part));
      return node;
    }));
    $('explain').textContent = t().explain[tab];
    $('copy-install').title = $('copy-install').textContent.trim();
  }

  function render() {
    for (const button of all('.chips button')) {
      const id = button.closest('section').querySelector('input').id;
      const sameMode = id === 'keys' ? dir === button.dataset.mode
        : id === 'jamo' ? op === button.dataset.mode && style === 'compatibility' : true;
      button.classList.toggle('current', sameMode && $(id).value === button.dataset.value);
    }
    for (const id of ['keys-out', 'jamo-out']) $(id).dataset.empty = engine ? t().emptyOut : t()[status];
    if (engine) {
      try {
        renderers[tab]();
      } catch (error) {
        console.error(error);
        toast(error.message);
      }
    } else {
      $('count').textContent = $('particle-status').textContent = t()[status];
    }
    renderCode();
  }

  function setLang(next) {
    lang = next;
    document.documentElement.lang = lang;
    for (const [node, ko] of korean) node.textContent = lang === 'en' ? EN[node.dataset.i18n] : ko;
    for (const [node, ko] of koreanLabels) node.setAttribute('aria-label', lang === 'en' ? EN[node.dataset.i18nLabel] : ko);
    document.title = lang === 'en' ? EN.docTitle : koreanMeta[0];
    document.querySelector('meta[name=description]').content = lang === 'en' ? EN.description : koreanMeta[1];
    $('guide-link').href = `https://github.com/1uv0cean/blood-hangul${lang === 'en' ? '#readme' : '/blob/main/docs/USAGE.ko.md'}`;
    $('lang').textContent = t().otherLang;
    $('lang').lang = lang === 'en' ? 'ko' : 'en';
    render();
  }

  let attempt = 0;
  async function load() {
    status = 'loading';
    $('engine-error').hidden = true;
    render();
    try {
      // A failed module import stays cached for its URL, so a retry needs a new one.
      const { createEngine } = await import(attempt++ ? `./engine.mjs?retry=${attempt}` : './engine.mjs');
      const response = await fetch(new URL('./hangul.wasm', import.meta.url));
      if (!response.ok) throw new Error(`hangul.wasm: HTTP ${response.status}`);
      engine = await createEngine(await response.arrayBuffer());
    } catch (error) {
      console.error(error);
      status = 'failed';
      $('engine-error').hidden = false;
    }
    render();
  }

  let toastTimer;
  function toast(message) {
    $('toast').textContent = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').textContent = ''; }, 2400);
  }

  async function copy(text) {
    if (!text) return toast(t().nothing);
    try {
      await navigator.clipboard.writeText(text);
      toast(t().copied);
    } catch {
      $('manual-text').value = text;
      $('manual').showModal();
      $('manual-text').select();
    }
  }

  const tabs = all('[role=tab]');
  function selectTab(button) {
    for (const other of tabs) {
      const on = other === button;
      other.setAttribute('aria-selected', on);
      other.tabIndex = on ? 0 : -1;
      $(other.getAttribute('aria-controls')).hidden = !on;
    }
    tab = button.id.slice(4);
    render();
  }
  for (const [i, button] of tabs.entries()) {
    button.addEventListener('click', () => selectTab(button));
    button.addEventListener('keydown', event => {
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      const next = tabs[(to + tabs.length) % tabs.length];
      next.focus();
      selectTab(next);
    });
  }

  // Never rewrite a value while an IME is composing; trim once the syllable is committed.
  function enforceLimit(input) {
    const cap = maxTyped.get(input) ?? LIMIT;
    const next = clamp(input.value, cap);
    maxTyped.set(input, Math.max(LIMIT, [...next].length));
    if (next === input.value) return;
    input.value = next;
    toast(t().cut(cap));
  }
  for (const input of all('input')) {
    input.addEventListener('input', event => {
      if (!event.isComposing) enforceLimit(input);
      render();
    });
    input.addEventListener('compositionend', () => { enforceLimit(input); render(); });
  }
  $('expand-clusters').addEventListener('click', () => {
    const expanded = engine.expandInitialClusters(read('q'));
    if (clamp(expanded) !== expanded) return toast(t().longQuery);
    $('q').value = expanded;
    $('q').focus();
    render();
  });
  $('rows').addEventListener('input', render);
  $('reset-rows').addEventListener('click', () => { $('rows').value = SAMPLE_ROWS.join('\n'); render(); });

  function press(group, value) {
    for (const button of $(group).children) button.setAttribute('aria-pressed', button.dataset.value === value);
  }
  function setDir(value) { dir = value; press('key-dir', value); }
  function setOp(value) { op = value; press('jamo-op', value); $('jamo-style').hidden = value === 'initials'; }

  for (const button of all('.chips button')) {
    button.addEventListener('click', () => {
      const id = button.parentElement.dataset.for ?? (button.parentElement.id === 'key-examples' ? 'keys' : 'jamo');
      if (id === 'keys') setDir(button.dataset.mode);
      if (id === 'jamo') {
        setOp(button.dataset.mode);
        style = 'compatibility'; // The examples are written in compatibility jamo.
        press('jamo-style', style);
      }
      maxTyped.delete($(id));
      $(id).value = button.dataset.value;
      render();
    });
  }
  // Switching direction feeds the current result back in, so one more click shows the round trip.
  for (const button of $('key-dir').children) {
    button.addEventListener('click', () => {
      if (button.dataset.value === dir) return;
      if (engine && !useResult('keys', copies.keys)) return;
      setDir(button.dataset.value);
      render();
    });
  }
  for (const button of $('jamo-op').children) {
    button.addEventListener('click', () => {
      const next = button.dataset.value;
      const reverses = (op === 'decompose' && next === 'compose') || (op === 'compose' && next === 'decompose');
      if (engine && reverses && !useResult('jamo', copies.jamo)) return;
      setOp(next);
      render();
    });
  }
  for (const button of $('jamo-style').children) {
    button.addEventListener('click', () => {
      // Compose only understands the selected style, so convert the current jamo along with the switch.
      if (engine && op === 'compose' && button.dataset.value !== style) {
        const converted = engine.decompose(engine.compose(read('jamo'), style), button.dataset.value);
        if (!useResult('jamo', converted)) return;
      }
      style = button.dataset.value;
      press('jamo-style', style);
      render();
    });
  }

  for (const button of all('[data-copy]')) button.addEventListener('click', () => copy(copies[button.dataset.copy]));
  $('copy-code').addEventListener('click', () => copy($('snippet').textContent));
  $('copy-install').addEventListener('click', () => copy($('install-cmd').textContent));
  $('retry').addEventListener('click', load);
  $('lang').addEventListener('click', () => {
    const url = new URL(location.href);
    if (lang === 'ko') url.searchParams.set('lang', 'en');
    else url.searchParams.delete('lang');
    history.replaceState(null, '', url); // Only the language goes into the URL, never the input.
    setLang(lang === 'ko' ? 'en' : 'ko');
  });

  if (lang === 'en') setLang('en');
  load();
}

if (typeof document !== 'undefined') boot();
