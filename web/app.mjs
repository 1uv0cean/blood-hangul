// UI only. Every Hangul operation below is a call into the Blood WASM engine.

const LIMIT = 120; // Unicode scalars per input or row.
const MAX_ROWS = 30;
const KINDS = [['topic', 'Topic', '은/는'], ['subject', 'Subject', '이/가'], ['object', 'Object', '을/를'], ['and', 'And', '과/와'], ['direction', 'Direction', '으로/로']];
// The last row is written as conjoining jamo (U+11xx) so the byte range differs from what the eye counts.
const SAMPLE_ROWS = ['한글 교실', '한국어 사전', '환경 보고서', '감사 인사', '서울역', '사과', '😀\u1109\u1165\u110b\u116e\u11af 노트'];

const EN = {
  docTitle: 'blood-hangul playground: Korean text in Blood',
  description: 'Try ranked Hangul search as you type, keyboard correction, particles and jamo conversion in Blood. Your text stays in your browser.',
  navLabel: 'Documentation and language', tabsLabel: 'Features', guide: 'README',
  title: 'Korean text processing in pure Blood',
  lead: 'Your text stays in this browser.',
  copyInstall: 'Copy install command',
  engineError: 'Could not load the Blood engine. Check your connection and try again.', retry: 'Try again',
  tabSearch: 'Search', tabParticle: 'Particles', tabKeys: 'Keyboard', tabJamo: 'Jamo',
  searchLabel: 'Query',
  searchMode: 'Search mode', smart: 'Smart search', legacy: 'Classic',
  advanced: 'Advanced options', optComposing: 'Half-typed syllables', optSpaces: 'Ignore spaces',
  optKeyboard: 'Korean/English layout', optTypo: 'One-key typo',
  layoutHint: 'Smart search keeps common English queries such as go and work in English. To convert go to 해, use the Keyboard tab.',
  typoLimit: 'One edit is allowed in 4–32 Korean keystrokes, or 5–32 after a layout correction. Letters and digits around the Korean text must match.',
  listCode: 'Code for the whole list (top)',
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
    noHits: '일치하는 항목이 없습니다. 기존 방식은 입력 중인 글자나 오타를 찾지 않습니다. 스마트 검색으로 바꾸거나 검색 대상을 편집해 보세요.',
    noRows: '검색 대상이 비어 있습니다. 아래에서 문장을 추가하세요.',
    badge: { exact: '정확히 일치', initial: '초성', spacing: '띄어쓰기 무시', composing: '입력 중', keyboard: '영문 자판', latin: '한글 자판', typo: '오타 1타' },
    help: {
      smart: '한그, gksrmf, 한굴을 차례로 검색해 보세요. 결과마다 일치한 이유가 표시됩니다. 최대 120자.',
      legacy: 'find_match: 초성과 완성된 글자만 섞어 검색합니다. 최대 120자.',
    },
    noSmartHits: '일치하는 항목이 없습니다. 초성만 입력하거나 고급 옵션을 바꿔 보세요.',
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
      smart: 'SmartQuery는 검색어를 한 번 준비합니다. 한 문장에서 원문 위치와 일치 이유를 찾을 때는 find를, 목록을 순위대로 보여 줄 때는 top을 쓰세요.',
      search: 'find_match는 가장 앞의 일치 하나를 원문 UTF-8 바이트 범위로 돌려줍니다. 그 범위로 원문을 잘라 바로 강조할 수 있습니다. 검색어가 비었거나 일치가 없으면 None입니다.',
      particle: 'with_particle은 원문에 조사를 붙여 Option<str>로 돌려줍니다. ㄹ 받침은 서울로처럼 로를 고르고, 발음을 알 수 없으면 None입니다.',
      keys: 'from_keys와 to_keys는 두벌식 자판 배열을 따릅니다. 영어 의도는 추측하지 않으며, 임의의 혼합 문자열은 왕복 변환이 보장되지 않습니다.',
      jamo: 'decompose와 compose는 호환형과 결합형을 구분합니다. initials는 음절마다 초성 하나를 남기고 다른 글자는 보존합니다.',
    },
    comment: { list: '일치한 구간을 화면 목록과 같은 순서로 출력합니다.', none: '일치하면 원문의 그 구간이 출력됩니다.', unknown: '발음을 알 수 없으면 None입니다.' },
  },
  en: {
    loading: 'Loading the Blood engine.', failed: 'Cannot run without the engine.',
    count: (n, m) => `${m} of ${n} items match`,
    emptyQuery: 'Type a query to see matching items here.',
    noHits: 'No item matches. Classic search skips half-typed syllables and typos. Switch to smart search or edit the searched text.',
    noRows: 'There is nothing to search. Add a line below.',
    badge: { exact: 'Exact', initial: 'Initials', spacing: 'Spaces ignored', composing: 'Still typing', keyboard: 'English layout', latin: 'Korean layout', typo: '1-key typo' },
    help: {
      smart: 'Try 한그, gksrmf or 한굴. Each result shows why it matched. Up to 120 characters.',
      legacy: 'find_match: initials and exact syllables only. Up to 120 characters.',
    },
    noSmartHits: 'No item matches. Try just the initials or change the advanced options.',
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
      smart: 'Prepare a SmartQuery once. Use find for the byte range and match reason in one label, or top for a ranked list.',
      search: 'find_match returns the earliest match as a byte range in the original UTF-8 text, so you can slice and highlight it directly. An empty query or no match gives None.',
      particle: 'with_particle returns the word plus its particle as Option<str>. A final ㄹ takes 로, as in 서울로. An unknown sound gives None.',
      keys: 'from_keys and to_keys follow the Korean two-set layout. English intent is not guessed, and arbitrary mixed text may not round-trip.',
      jamo: 'decompose and compose keep compatibility and conjoining jamo apart. initials keeps one consonant per syllable and preserves everything else.',
    },
    comment: { list: 'Prints each matched slice, ranked like the list on the page.', none: 'Prints the matched slice of the original text.', unknown: 'None when the sound is unknown.' },
  },
};

/** A Blood string literal. `$` starts interpolation, so it is doubled; invisible characters become \u{..}. */
export function lit(value) {
  const named = { '\\': '\\\\', '"': '\\"', $: '$$', '\n': '\\n', '\r': '\\r', '\t': '\\t' };
  return `"${value.replace(/[\\"$]|[\p{C}\p{Zl}\p{Zp}\u1100-\u11ff]/gu,
    c => named[c] ?? `\\u{${c.codePointAt(0).toString(16)}}`)}"`;
}

// JS option name -> field of hangul.SearchOptions.
const FIELDS = { composing: 'composing', ignoreSpaces: 'ignore_spaces', keyboard: 'keyboard', typo: 'typo' };

// Smart search over one string (find), or over the whole list in ranked order (top) when `s.rows` is set.
function smartSearch(s, note) {
  const on = Object.keys(FIELDS).map(name => s.options?.[name] ?? true);
  const options = on.every(Boolean) ? 'hangul.SearchOptions.live()'
    : !on.some(Boolean) ? 'hangul.SearchOptions.strict()'
    : `hangul.SearchOptions { ${Object.values(FIELDS).map((field, i) => `${field}: ${on[i]}`).join(', ')} }`;
  const query = `let query = hangul.SmartQuery.new(${lit(s.query)}, ${options})`;
  if (!s.rows) {
    return [`// ${note.none}`, `let text = ${lit(s.text)}`, query,
      'if query.find(text) is .Some(hit) {', '    let _ = dbg(text[hit.start..hit.end].clone())', '}'];
  }
  const rows = s.rows.length
    ? ['let rows: Vec<str> = [', ...s.rows.map((row, i) => `    ${lit(row)}${i < s.rows.length - 1 ? ',' : ''}`), ']']
    : ['let rows: Vec<str> = []'];
  return [`// ${note.list}`, ...rows, query, 'for ranked in query.top(rows, 30) {',
    '    let _ = dbg(rows[ranked.row][ranked.hit.start..ranked.hit.end].clone())', '}'];
}

export function snippet(tab, s, lang = 'ko') {
  const note = TEXT[lang].comment;
  const body = {
    search: () => s.smart
      ? smartSearch(s, note)
      : [`// ${note.none}`, `let text = ${lit(s.text)}`,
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
  let searchMode = 'smart';
  let dir = 'from';
  let op = 'decompose';
  let style = 'compatibility';
  const copies = { search: '', particle: '', keys: '', jamo: '' };
  // What the list shows, so the code panel does not search a second time.
  let shown = { query: '', rows: [], hits: [] };
  const options = () => Object.fromEntries(all('[data-option]').map(box => [box.dataset.option, box.checked]));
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
    return { node, match };
  }

  // [row, hit] pairs: smart hits in SmartQuery.top order, classic hits in row order.
  function search(rows, query) {
    if (searchMode === 'smart') return engine.top(rows, query, options()).map(hit => [rows[hit.row], hit]);
    return rows.map(row => [row, engine.find(row, query)]).filter(([, range]) => range);
  }

  function badge(kind, query, match) {
    if (kind !== 'keyboard') return el('span', 'badge', t().badge[kind]);
    // Use the actual hit, including Caps Lock and partially typed queries, without a second search.
    const toHangul = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3]/.test(match);
    return el('span', 'badge', `${t().badge[toHangul ? 'keyboard' : 'latin']} ${query} → ${match}`);
  }

  function renderSearch() {
    const query = read('q');
    const rows = searchRows();
    const expanded = engine.expandInitialClusters(query);
    const suggestion = $('expand-clusters');
    // Smart search already splits a merged cluster (ㄳ → ㄱㅅ) while composing.
    suggestion.hidden = searchMode === 'smart' || expanded === query;
    suggestion.textContent = suggestion.hidden ? '' : t().useExpanded(expanded);
    const hits = search(rows, query);
    shown = { query, rows, hits };
    $('count').textContent = query ? t().count(rows.length, hits.length) : '';
    $('hits').replaceChildren(...hits.map(([row, range]) => {
      const item = el('li');
      const conjoined = /[\u1100-\u11ff]/.test(row) ? `, ${t().conjoined}` : '';
      const meta = el('span', 'meta');
      const { node, match } = highlighted(row, range);
      if (range.kind) meta.append(badge(range.kind, query, match));
      const label = range.kind === 'initial' ? '' : t().initialsOf + ' ';
      meta.append(`${label}${engine.initials(row)}${conjoined}`);
      item.append(node, el('span', 'range', `${t().bytes} [${range.start}, ${range.end})`), meta);
      return item;
    }));
    if (!hits.length) $('hits').append(el('li', 'empty', !rows.length ? t().noRows : !query ? t().emptyQuery : searchMode === 'smart' ? t().noSmartHits : t().noHits));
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
      // Without an engine there is no list yet.
      const { query, rows, hits } = engine ? shown : { query: read('q'), rows: searchRows(), hits: [] };
      state = { smart: searchMode === 'smart', query, options: options(), text: hits[0]?.[0] ?? rows[0] ?? '' };
      if (state.smart && $('list-code').checked) state.rows = rows;
    } else if (tab === 'particle') state = { word: read('word') };
    else if (tab === 'keys') state = { dir, input: read('keys') };
    else state = { op, style, input: read('jamo') };

    // Colour strings, comments and keywords. The text content stays exactly the snippet.
    const lines = snippet(tab, state, lang).match(/[^\n]*\n/g);
    $('snippet').replaceChildren(...lines.map(line => {
      const node = el('span', line.startsWith('        ') ? 'line deep' : line.startsWith(' ') ? 'line indent' : 'line');
      const parts = line.split(/("(?:\\.|[^"\\])*"|\/\/[^\n]*|\b(?:namespace|pub|fn|let|if|is|for|in)\b)/);
      node.append(...parts.map((part, i) =>
        i % 2 ? el('span', part[0] === '"' ? 't-str' : part[0] === '/' ? 't-com' : 't-key', part) : part));
      return node;
    }));
    $('explain').textContent = t().explain[tab === 'search' && searchMode === 'smart' ? 'smart' : tab];
    $('copy-install').title = $('copy-install').textContent.trim();
  }

  function render() {
    $('q-help').textContent = t().help[searchMode];
    $('advanced').hidden = searchMode !== 'smart';
    $('list-code-label').hidden = tab !== 'search' || searchMode !== 'smart';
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
      // A failed module import stays cached for its URL. Refresh both halves on retry.
      const build = new URL(import.meta.url).searchParams.get('build');
      const assets = ['./engine.mjs', './hangul.wasm'].map(name => new URL(name, import.meta.url));
      for (const url of assets) {
        if (build) url.searchParams.set('build', build);
        if (attempt) url.searchParams.set('retry', attempt);
      }
      attempt++;
      const { createEngine } = await import(assets[0].href);
      const response = await fetch(assets[1]);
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
    const caret = input.selectionStart;
    input.value = next;
    // Assigning a value moves the caret to the end. Only restore it for the focused field: iOS focuses on selection.
    if (document.activeElement === input) input.setSelectionRange(Math.min(caret, next.length), Math.min(caret, next.length));
    toast(t().cut(cap));
  }
  // A phone keyboard can cover the results even though the browser kept the field in view.
  // WKWebView may count the space behind the keyboard as visible. Align the first edit once,
  // then only adjust when a resize hides a result. Leave subsequent manual scrolling alone.
  const query = $('q');
  const viewport = window.visualViewport;
  const phone = matchMedia('(pointer: coarse) and (max-width: 610px)');
  const examples = $('search-examples');
  const showExamples = examples.querySelector('summary');
  phone.addEventListener('change', () => {
    if (!phone.matches) {
      examples.open = true;
      showExamples.hidden = true;
    }
  });
  function revealFirstHit(first = false) {
    if (!viewport || Math.abs(viewport.scale - 1) > 0.01 || document.activeElement !== query ||
        !phone.matches) return;
    requestAnimationFrame(() => {
      const result = $('hits').firstElementChild;
      if (document.activeElement !== query) return;
      const top = query.getBoundingClientRect().top - viewport.offsetTop;
      if (top > 8 && (first || (result && result.getBoundingClientRect().bottom > viewport.offsetTop + viewport.height))) {
        window.scrollBy(0, top - 8);
      }
    });
  }
  let firstEdit = false;
  query.addEventListener('focus', () => { firstEdit = true; });
  query.addEventListener('input', () => {
    if (!firstEdit) return;
    firstEdit = false;
    if (!phone.matches) return;
    // iOS can recenter the field after a scroll. Keep both groups accessible in one row.
    showExamples.hidden = false;
    examples.open = false;
    $('advanced').open = false;
    revealFirstHit(true);
  });
  viewport?.addEventListener('resize', () => revealFirstHit());

  for (const box of all('input[type=checkbox]')) box.addEventListener('change', render);
  for (const input of all('input:not([type=checkbox])')) {
    // Some mobile IMEs report isComposing false mid-composition, so track the composition events too.
    let composing = false;
    input.addEventListener('compositionstart', () => { composing = true; });
    input.addEventListener('input', event => {
      if (!composing && !event.isComposing) enforceLimit(input);
      render();
    });
    const finish = () => { composing = false; enforceLimit(input); render(); };
    input.addEventListener('compositionend', finish);
    // A cancelled keyboard session can end with blur and no final composition event.
    input.addEventListener('blur', () => { if (composing || input.value !== read(input.id)) finish(); });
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
  for (const button of $('search-mode').children) {
    button.addEventListener('click', () => {
      searchMode = button.dataset.value;
      press('search-mode', searchMode);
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
