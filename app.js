/* ==========================================================================
   브라우저 툴킷 — app.js
   도구 로직(ToolsCore) + 화면 제어(UI)
   - 외부 라이브러리·CDN 없음. 모든 처리는 브라우저 안에서만.
   - 파일은 어디에도 업로드되지 않습니다.
   ========================================================================== */
(function (global) {
  'use strict';

  /* ======================================================================
     ToolsCore — DOM 없이도 돌아가는 순수 로직 (단위 테스트 대상)
     ====================================================================== */
  var Core = {};

  /* ------------------------------ 공통 ------------------------------ */
  function comma(n) {
    var s = String(n);
    return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  Core.comma = comma;

  function utf8Bytes(text) {
    var bytes = 0;
    for (var i = 0; i < text.length; i++) {
      var c = text.charCodeAt(i);
      if (c < 0x80) bytes += 1;
      else if (c < 0x800) bytes += 2;
      else if (c >= 0xd800 && c <= 0xdbff) { bytes += 4; i++; }
      else bytes += 3;
    }
    return bytes;
  }
  Core.utf8Bytes = utf8Bytes;

  /* EUC-KR 추정: ASCII 1바이트, 그 외 2바이트. 이모지는 표현 불가지만 2로 센다. */
  function eucKrBytes(text) {
    var bytes = 0;
    for (var i = 0; i < text.length; i++) {
      var c = text.charCodeAt(i);
      if (c < 0x80) bytes += 1;
      else if (c >= 0xd800 && c <= 0xdbff) { bytes += 2; i++; }
      else bytes += 2;
    }
    return bytes;
  }
  Core.eucKrBytes = eucKrBytes;

  function formatBytes(bytes) {
    if (typeof bytes !== 'number' || !isFinite(bytes) || bytes < 0) return '—';
    if (bytes < 1024) return bytes + ' B';
    var kb = bytes / 1024;
    if (kb < 1024) return (kb < 10 ? kb.toFixed(2) : kb.toFixed(1)) + ' KB';
    var mb = kb / 1024;
    return (mb < 10 ? mb.toFixed(2) : mb.toFixed(1)) + ' MB';
  }
  Core.formatBytes = formatBytes;

  function escapeHtml(text) {
    return String(text == null ? '' : text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  Core.escapeHtml = escapeHtml;

  /* ------------------------------ 이미지 ------------------------------ */
  function computeTargetSize(width, height, maxWidth) {
    var w = Math.max(0, Math.round(Number(width) || 0));
    var h = Math.max(0, Math.round(Number(height) || 0));
    var limit = Math.max(0, Math.round(Number(maxWidth) || 0));
    if (!limit || w <= limit) return { width: w, height: h, scaled: false };
    var nh = Math.max(1, Math.round(h * limit / w));
    return { width: limit, height: nh, scaled: true };
  }
  Core.computeTargetSize = computeTargetSize;

  function calcReduction(originalBytes, outputBytes) {
    var orig = Number(originalBytes) || 0;
    var out = Number(outputBytes) || 0;
    var diff = orig - out;
    var percent = orig > 0 ? (diff / orig) * 100 : 0;
    return { savedBytes: diff, percent: percent, increased: diff < 0 };
  }
  Core.calcReduction = calcReduction;

  /* ---------------------------- JSON / CSV ---------------------------- */
  function parseJsonText(text) {
    var src = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    if (!src.trim()) return { ok: false, error: 'JSON 내용이 비어 있습니다.' };
    try {
      return { ok: true, value: JSON.parse(src) };
    } catch (err) {
      return { ok: false, error: describeJsonError(err, src) };
    }
  }
  Core.parseJsonText = parseJsonText;

  function describeJsonError(err, text) {
    var located = locateJsonError(text);
    if (located) {
      var lineText = text.split('\n')[located.line - 1] || '';
      var caret = '';
      for (var i = 1; i < located.col; i++) caret += ' ';
      return 'JSON 문법 오류: ' + located.message +
        '\n→ ' + located.line + '번째 줄 ' + located.col + '번째 칸\n' +
        lineText.slice(0, 120) + '\n' + caret + '^';
    }
    var msg = (err && err.message) ? String(err.message) : '알 수 없는 오류';
    return 'JSON 문법 오류: ' + msg;
  }
  Core.describeJsonError = describeJsonError;

  /* 브라우저마다 다른 JSON 오류 메시지 대신, 첫 번째 문법 오류 위치를 직접 찾는다. */
  function locateJsonError(src) {
    var i = 0;
    var line = 1;
    var col = 1;
    var error = null;

    function setErr(message) {
      if (!error) error = { message: message, line: line, col: col };
    }
    function advance() {
      if (src.charAt(i) === '\n') { line += 1; col = 1; } else { col += 1; }
      i += 1;
    }
    function skipWs() {
      while (i < src.length && /\s/.test(src.charAt(i))) advance();
    }
    function parseString() {
      advance();
      while (i < src.length) {
        var ch = src.charAt(i);
        if (ch === '\\') { advance(); if (i < src.length) advance(); continue; }
        if (ch === '"') { advance(); return true; }
        if (ch === '\n') { setErr('문자열이 닫히기 전에 줄바꿈이 있습니다'); return false; }
        advance();
      }
      setErr('문자열이 닫히지 않았습니다');
      return false;
    }
    function parseNumber() {
      var start = i;
      while (i < src.length && /[-+0-9.eE]/.test(src.charAt(i))) advance();
      if (i === start) { setErr('숫자가 와야 할 자리입니다'); return false; }
      return true;
    }
    var literals = ['true', 'false', 'null'];
    function parseValue(depth) {
      if (depth > 200) { setErr('중첩이 너무 깊습니다'); return false; }
      skipWs();
      if (i >= src.length) { setErr('값이 필요합니다'); return false; }
      var ch = src.charAt(i);
      if (ch === '{') return parseObject(depth);
      if (ch === '[') return parseArray(depth);
      if (ch === '"') return parseString();
      if (ch === '-' || (ch >= '0' && ch <= '9')) return parseNumber();
      for (var k = 0; k < literals.length; k++) {
        if (src.substr(i, literals[k].length) === literals[k]) {
          for (var n = 0; n < literals[k].length; n++) advance();
          return true;
        }
      }
      setErr("예상치 못한 문자 '" + ch + "'");
      return false;
    }
    function parseObject(depth) {
      advance();
      skipWs();
      if (src.charAt(i) === '}') { advance(); return true; }
      while (i < src.length) {
        skipWs();
        if (src.charAt(i) !== '"') {
          setErr('객체의 키는 큰따옴표로 감싼 문자열이어야 합니다');
          return false;
        }
        if (!parseString()) return false;
        skipWs();
        if (src.charAt(i) !== ':') { setErr("키 뒤에 ':' 가 필요합니다"); return false; }
        advance();
        if (!parseValue(depth + 1)) return false;
        skipWs();
        var ch = src.charAt(i);
        if (ch === ',') { advance(); continue; }
        if (ch === '}') { advance(); return true; }
        setErr(ch === '' ? "'}' 로 닫아야 합니다" : "예상치 못한 문자 '" + ch + "' (',' 또는 '}' 필요)");
        return false;
      }
      setErr("'}' 로 닫히지 않았습니다");
      return false;
    }
    function parseArray(depth) {
      advance();
      skipWs();
      if (src.charAt(i) === ']') { advance(); return true; }
      while (i < src.length) {
        if (!parseValue(depth + 1)) return false;
        skipWs();
        var ch = src.charAt(i);
        if (ch === ',') { advance(); continue; }
        if (ch === ']') { advance(); return true; }
        setErr(ch === '' ? "']' 로 닫아야 합니다" : "예상치 못한 문자 '" + ch + "' (',' 또는 ']' 필요)");
        return false;
      }
      setErr("']' 로 닫히지 않았습니다");
      return false;
    }

    if (!parseValue(0)) return error;
    skipWs();
    if (i < src.length) { setErr('JSON 값 뒤에 불필요한 문자가 있습니다'); return error; }
    return null;
  }
  Core.locateJsonError = locateJsonError;

  function prettyJson(text, indent) {
    var parsed = parseJsonText(text);
    if (!parsed.ok) return parsed;
    var pad = typeof indent === 'number' ? indent : 2;
    return { ok: true, text: JSON.stringify(parsed.value, null, pad) };
  }
  Core.prettyJson = prettyJson;

  function minifyJson(text) {
    var parsed = parseJsonText(text);
    if (!parsed.ok) return parsed;
    return { ok: true, text: JSON.stringify(parsed.value) };
  }
  Core.minifyJson = minifyJson;

  /* CSV 한 칸을 규칙에 맞게 감싼다 (RFC 4180). */
  function csvEscape(value, delimiter) {
    if (value === null || value === undefined) return '';
    var s = String(value);
    if (s === '') return '';
    var needs = s.indexOf('"') > -1 ||
      s.indexOf(delimiter) > -1 ||
      s.indexOf('\n') > -1 || s.indexOf('\r') > -1 ||
      /^\s|\s$/.test(s);
    if (!needs) return s;
    return '"' + s.replace(/"/g, '""') + '"';
  }
  Core.csvEscape = csvEscape;

  function parseCsv(text, delimiter) {
    var src = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    var delim = delimiter || ',';
    var rows = [];
    var row = [];
    var field = '';
    var inQuotes = false;
    var i = 0;
    while (i < src.length) {
      var ch = src.charAt(i);
      if (inQuotes) {
        if (ch === '"') {
          if (src.charAt(i + 1) === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i += 1; continue;
        }
        field += ch; i += 1; continue;
      }
      if (ch === '"' && field === '') { inQuotes = true; i += 1; continue; }
      if (ch === delim) { row.push(field); field = ''; i += 1; continue; }
      if (ch === '\r') {
        if (src.charAt(i + 1) === '\n') i += 1;
        row.push(field); field = ''; rows.push(row); row = []; i += 1; continue;
      }
      if (ch === '\n') {
        row.push(field); field = ''; rows.push(row); row = []; i += 1; continue;
      }
      field += ch; i += 1;
    }
    row.push(field);
    if (!(row.length === 1 && row[0] === '' && rows.length > 0)) rows.push(row);
    return rows;
  }
  Core.parseCsv = parseCsv;

  /* 첫 줄에서 가장 많이 나온 구분자를 고른다 (따옴표 밖만 셈). */
  function detectDelimiter(text) {
    var src = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    var firstLine = src.split(/\r?\n/)[0] || '';
    var counts = { ',': 0, ';': 0, '\t': 0 };
    var inQuotes = false;
    for (var i = 0; i < firstLine.length; i++) {
      var ch = firstLine.charAt(i);
      if (ch === '"') { inQuotes = !inQuotes; continue; }
      if (inQuotes) continue;
      if (counts[ch] !== undefined) counts[ch] += 1;
    }
    var best = ',';
    var bestCount = -1;
    Object.keys(counts).forEach(function (key) {
      if (counts[key] > bestCount) { best = key; bestCount = counts[key]; }
    });
    return bestCount > 0 ? best : ',';
  }
  Core.detectDelimiter = detectDelimiter;

  function isPlainObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }

  function flattenRecord(obj, prefix, out) {
    out = out || {};
    Object.keys(obj).forEach(function (key) {
      var value = obj[key];
      var name = prefix ? prefix + '.' + key : key;
      if (isPlainObject(value) && Object.keys(value).length > 0) {
        flattenRecord(value, name, out);
      } else {
        out[name] = value;
      }
    });
    return out;
  }
  Core.flattenRecord = flattenRecord;

  function cellToString(value) {
    if (value === null || value === undefined) return '';
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value);
  }

  function jsonToCsv(value, options) {
    var opts = options || {};
    var delimiter = opts.delimiter || ',';
    var useFlatten = opts.flatten !== false;
    var records = Array.isArray(value) ? value : [value];
    var lines = [];

    if (records.length === 0) {
      return { ok: true, csv: '', rowCount: 0, columnCount: 0, note: '빈 배열입니다.' };
    }

    var allArrays = records.every(function (rec) { return Array.isArray(rec); });
    if (allArrays) {
      var maxCols = 0;
      records.forEach(function (rec) {
        maxCols = Math.max(maxCols, rec.length);
        lines.push(rec.map(function (cell) {
          return csvEscape(cellToString(cell), delimiter);
        }).join(delimiter));
      });
      var raw = lines.join('\r\n');
      return {
        ok: true,
        csv: opts.bom ? '\uFEFF' + raw : raw,
        rowCount: records.length,
        columnCount: maxCols
      };
    }

    var columns = [];
    var seen = {};
    var prepared = records.map(function (rec) {
      var obj;
      if (isPlainObject(rec)) obj = useFlatten ? flattenRecord(rec, '', {}) : rec;
      else if (Array.isArray(rec)) obj = { value: rec };
      else obj = { value: rec };
      Object.keys(obj).forEach(function (key) {
        if (!seen[key]) { seen[key] = true; columns.push(key); }
      });
      return obj;
    });

    lines.push(columns.map(function (col) { return csvEscape(col, delimiter); }).join(delimiter));
    prepared.forEach(function (obj) {
      lines.push(columns.map(function (col) {
        var v = obj[col];
        if (v === undefined || v === null) return '';
        return csvEscape(cellToString(v), delimiter);
      }).join(delimiter));
    });

    var csv = lines.join('\r\n');
    return {
      ok: true,
      csv: opts.bom ? '\uFEFF' + csv : csv,
      rowCount: prepared.length,
      columnCount: columns.length
    };
  }
  Core.jsonToCsv = jsonToCsv;

  function coerceCell(value) {
    if (value === '') return '';
    if (typeof value !== 'string') return value;
    if (value !== value.trim()) return value; // 앞뒤 공백이 있으면 그대로 둔다
    if (/^(true|false)$/i.test(value)) return value.toLowerCase() === 'true';
    if (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(value) && value.length <= 15) {
      var num = Number(value);
      if (isFinite(num)) return num;
    }
    return value;
  }
  Core.coerceCell = coerceCell;

  function csvHeaders(header) {
    var used = {};
    return header.map(function (raw, i) {
      var name = String(raw == null ? '' : raw).trim();
      if (!name) name = 'column' + (i + 1);
      if (used[name]) {
        used[name] += 1;
        name = name + '_' + used[name];
      } else {
        used[name] = 1;
      }
      return name;
    });
  }

  function csvToJson(text, options) {
    var opts = options || {};
    var src = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    if (!src.trim()) return { ok: false, error: 'CSV 내용이 비어 있습니다.' };

    var delimiter = opts.delimiter || ',';
    var rows = parseCsv(src, delimiter);
    // 선택한 구분자로 한 칸만 나오면 다른 구분자를 자동으로 시도한다.
    if (rows.length > 0 && rows[0].length <= 1) {
      var detected = detectDelimiter(src);
      if (detected !== delimiter) {
        var retry = parseCsv(src, detected);
        if (retry.length > 0 && retry[0].length > 1) {
          delimiter = detected;
          rows = retry;
        }
      }
    }

    // 완전히 빈 줄은 건너뛴다.
    var cleaned = rows.filter(function (row) {
      return row.some(function (cell) { return String(cell).trim() !== ''; });
    });
    if (cleaned.length === 0) return { ok: false, error: 'CSV 내용이 비어 있습니다.' };

    var header = csvHeaders(cleaned[0]);
    var body = cleaned.slice(1);
    var useCoerce = opts.coerce !== false;
    var records = body.map(function (row) {
      var obj = {};
      header.forEach(function (key, i) {
        var raw = row[i] === undefined ? '' : row[i];
        obj[key] = useCoerce ? coerceCell(raw) : raw;
      });
      return obj;
    });

    return {
      ok: true,
      json: JSON.stringify(records, null, 2),
      records: records,
      rowCount: body.length,
      columnCount: header.length,
      delimiter: delimiter
    };
  }
  Core.csvToJson = csvToJson;

  /* ------------------------------ 텍스트 ------------------------------ */
  function countText(text) {
    var src = String(text == null ? '' : text);
    var chars = 0;
    for (var i = 0; i < src.length; i++) {
      var c = src.charCodeAt(i);
      if (c >= 0xd800 && c <= 0xdbff && i + 1 < src.length) i++;
      chars += 1;
    }
    var noSpace = src.replace(/\s/g, '');
    var noSpaceChars = 0;
    for (var j = 0; j < noSpace.length; j++) {
      var d = noSpace.charCodeAt(j);
      if (d >= 0xd800 && d <= 0xdbff && j + 1 < noSpace.length) j++;
      noSpaceChars += 1;
    }
    var lines = src === '' ? 0 : src.split(/\n/).length;
    var trimmed = src.trim();
    var words = trimmed === '' ? 0 : trimmed.split(/\s+/).length;
    return {
      chars: chars,
      charsNoSpace: noSpaceChars,
      utf8: utf8Bytes(src),
      eucKr: eucKrBytes(src),
      lines: lines,
      words: words,
      paper: Math.round((noSpaceChars / 200) * 10) / 10
    };
  }
  Core.countText = countText;

  /* ------------------------------ 정규식 ------------------------------ */
  var REGEX_PRESETS = {
    email: { pattern: '[\\w.+-]+@[\\w-]+\\.[\\w.-]+', flags: 'g', label: '이메일' },
    phone: { pattern: '01[016789]-?\\d{3,4}-?\\d{4}', flags: 'g', label: '휴대폰 번호' },
    url: { pattern: 'https?://[^\\s]+', flags: 'g', label: 'URL' },
    korean: { pattern: '[가-힣]+', flags: 'g', label: '한글만' },
    number: { pattern: '\\d+', flags: 'g', label: '숫자만' }
  };
  Core.REGEX_PRESETS = REGEX_PRESETS;

  function runRegex(pattern, flags, text) {
    var src = String(text == null ? '' : text);
    if (pattern === '' || pattern === null || pattern === undefined) {
      return { ok: true, matches: [], truncated: false, empty: true };
    }
    var re;
    try {
      re = new RegExp(pattern, flags || '');
    } catch (err) {
      return { ok: false, error: '정규식 오류: ' + ((err && err.message) || '알 수 없는 오류') };
    }

    var matches = [];
    var truncated = false;
    if ((flags || '').indexOf('g') === -1) {
      var one = re.exec(src);
      if (one) matches.push(toMatch(one));
    } else {
      re.lastIndex = 0;
      var m;
      var guard = 0;
      while ((m = re.exec(src)) !== null) {
        matches.push(toMatch(m));
        if (m[0] === '') re.lastIndex += 1;
        if (matches.length >= 500) { truncated = true; break; }
        guard += 1;
        if (guard > 100000) break;
      }
    }
    return { ok: true, matches: matches, truncated: truncated };
  }
  Core.runRegex = runRegex;

  function toMatch(m) {
    var groups = [];
    for (var i = 1; i < m.length; i++) {
      groups.push(m[i] === undefined ? null : m[i]);
    }
    var named = [];
    if (m.groups) {
      Object.keys(m.groups).forEach(function (key) {
        named.push({ name: key, value: m.groups[key] === undefined ? null : m.groups[key] });
      });
    }
    return { value: m[0], index: m.index, groups: groups, named: named };
  }

  function highlightHtml(text, matches) {
    var src = String(text == null ? '' : text);
    var list = matches || [];
    var out = '';
    var cursor = 0;
    for (var i = 0; i < list.length; i++) {
      var mt = list[i];
      if (mt.index < cursor) continue;
      out += escapeHtml(src.slice(cursor, mt.index));
      if (mt.value === '') {
        out += '<span class="hl-empty" aria-hidden="true"></span>';
      } else {
        out += '<mark>' + escapeHtml(mt.value) + '</mark>';
      }
      cursor = mt.index + mt.value.length;
    }
    out += escapeHtml(src.slice(cursor));
    return out;
  }
  Core.highlightHtml = highlightHtml;

  global.ToolsCore = Core;

  /* ======================================================================
     UI — 브라우저에서만 실행
     ====================================================================== */
  if (typeof document === 'undefined') return;

  function $(id) { return document.getElementById(id); }
  function on(el, type, fn) { if (el && el.addEventListener) el.addEventListener(type, fn); }
  function each(list, fn) { for (var i = 0; i < list.length; i++) fn(list[i], i); }
  function setText(id, value) { var el = $(id); if (el) el.textContent = value; }
  function queryAll(selector) {
    if (!document.querySelectorAll) return [];
    return document.querySelectorAll(selector);
  }
  function hasClass(el, name) {
    return !!(el && el.classList && el.classList.contains(name));
  }

  var statusTimers = {};
  function flashStatus(id, message, kind) {
    var el = $(id);
    if (!el) return;
    el.textContent = message || '';
    if (el.classList) {
      el.classList.remove('is-ok');
      el.classList.remove('is-bad');
      if (kind === 'ok') el.classList.add('is-ok');
      if (kind === 'bad') el.classList.add('is-bad');
    }
    if (typeof clearTimeout === 'function' && statusTimers[id]) clearTimeout(statusTimers[id]);
    if (message && kind === 'ok' && typeof setTimeout === 'function') {
      statusTimers[id] = setTimeout(function () {
        var node = $(id);
        if (!node) return;
        if (node.textContent === message) {
          node.textContent = '';
          if (node.classList) node.classList.remove('is-ok');
        }
      }, 2600);
    }
  }
  function setError(id, message) {
    var el = $(id);
    if (!el) return;
    el.textContent = message || '';
    if (el.classList) {
      el.classList.remove('is-ok');
      if (message) el.classList.add('is-bad'); else el.classList.remove('is-bad');
    }
  }

  /* -------------------------------- 탭 -------------------------------- */
  function activateTab(name) {
    var tabs = queryAll('.tab');
    each(tabs, function (tab) {
      var active = tab.getAttribute('data-tab') === name;
      if (tab.classList) {
        if (active) tab.classList.add('is-active'); else tab.classList.remove('is-active');
      }
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
      tab.tabIndex = active ? 0 : -1;
    });
    var panels = queryAll('.panel');
    each(panels, function (panel) {
      var active = panel.id === 'panel-' + name;
      panel.hidden = !active;
      if (panel.classList) {
        if (active) panel.classList.add('is-active'); else panel.classList.remove('is-active');
      }
    });
  }

  function initTabs() {
    var tabs = queryAll('.tab');
    each(tabs, function (tab, index) {
      on(tab, 'click', function () { activateTab(tab.getAttribute('data-tab')); });
      on(tab, 'keydown', function (event) {
        var key = event && event.key;
        if (key !== 'ArrowRight' && key !== 'ArrowLeft') return;
        if (event.preventDefault) event.preventDefault();
        var next = key === 'ArrowRight' ? (index + 1) % tabs.length : (index - 1 + tabs.length) % tabs.length;
        var target = tabs[next];
        activateTab(target.getAttribute('data-tab'));
        if (target.focus) target.focus();
      });
    });

    each(queryAll('[data-tab-link]'), function (link) {
      on(link, 'click', function () {
        var name = link.getAttribute('data-tab-link');
        activateTab(name);
      });
    });

    /* 다른 페이지(가이드)에서 ./#json 처럼 들어온 경우 해당 탭을 연다 */
    function fromHash() {
      var name = String((global.location && global.location.hash) || '').replace('#', '');
      if (name === 'image' || name === 'json' || name === 'text' || name === 'regex') {
        activateTab(name);
      }
    }
    fromHash();
    if (global.addEventListener) global.addEventListener('hashchange', fromHash);
  }

  /* ------------------------------ 이미지 ------------------------------ */
  var imgState = {
    file: null,
    image: null,
    origUrl: null,
    outBlob: null,
    outUrl: null,
    outType: '',
    outWidth: 0,
    outHeight: 0,
    token: 0
  };

  var FORMAT_LABEL = { 'image/webp': 'WebP', 'image/jpeg': 'JPEG', 'image/png': 'PNG' };
  var FORMAT_EXT = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };

  function baseName(name) {
    return String(name || 'image').replace(/\.[^.]+$/, '') || 'image';
  }

  function currentFormat() {
    var el = $('img-format');
    return el && el.value ? el.value : 'image/webp';
  }

  function currentMaxWidth() {
    var el = $('img-maxwidth');
    var value = el ? el.value : '0';
    if (value === 'custom') {
      var n = parseInt($('img-custom-width') ? $('img-custom-width').value : '0', 10);
      return isFinite(n) && n > 0 ? n : 0;
    }
    var parsed = parseInt(value, 10);
    return isFinite(parsed) && parsed > 0 ? parsed : 0;
  }

  function resetImageResult() {
    setText('img-new-size', '—');
    setText('img-orig-size', '—');
    setText('img-orig-dim', '—');
    setText('img-new-dim', '—');
    setText('img-new-format', '—');
    var saving = $('img-saving');
    if (saving) { saving.hidden = true; saving.classList.remove('is-up'); }
    var dl = $('img-download');
    if (dl) dl.disabled = true;
    var img = $('img-preview');
    if (img) { img.hidden = true; img.removeAttribute('src'); }
    var ph = $('img-preview-ph');
    if (ph) { ph.hidden = false; ph.textContent = '이미지를 불러오면 미리보기가 나타납니다.'; }
  }

  function clearImageFile() {
    imgState.token += 1;
    if (imgState.origUrl && global.URL && global.URL.revokeObjectURL) {
      global.URL.revokeObjectURL(imgState.origUrl);
    }
    if (imgState.outUrl && global.URL && global.URL.revokeObjectURL) {
      global.URL.revokeObjectURL(imgState.outUrl);
    }
    imgState.file = null;
    imgState.image = null;
    imgState.origUrl = null;
    imgState.outBlob = null;
    imgState.outUrl = null;
    imgState.outType = '';
    var bar = $('img-filebar');
    if (bar) bar.hidden = true;
    setText('img-file-name', '—');
    resetImageResult();
    flashStatus('img-status', '', null);
  }

  function fileToUrl(file) {
    if (global.URL && global.URL.createObjectURL) {
      try { return global.URL.createObjectURL(file); } catch (err) { /* fall through */ }
    }
    return '';
  }

  function loadImageFile(file) {
    if (!file) return;
    if (file.type && file.type.indexOf('image/') !== 0) {
      flashStatus('img-status', '이미지 파일만 불러올 수 있습니다. PNG·JPEG·WebP를 선택해 주세요.', 'bad');
      return;
    }
    clearImageFile();
    imgState.file = file;
    setText('img-file-name', file.name || '이미지');
    var bar = $('img-filebar');
    if (bar) bar.hidden = false;

    var url = fileToUrl(file);
    if (!url) {
      flashStatus('img-status', '이 브라우저에서는 파일을 읽을 수 없습니다.', 'bad');
      return;
    }
    imgState.origUrl = url;

    var image = new global.Image();
    image.onload = function () {
      imgState.image = image;
      var dims = computeTargetSize(image.naturalWidth || image.width, image.naturalHeight || image.height, currentMaxWidth());
      setText('img-orig-dim', (image.naturalWidth || image.width) + ' × ' + (image.naturalHeight || image.height) + 'px');
      setText('img-orig-size', formatBytes(file.size));
      setText('img-size-hint', dims.scaled
        ? '원본 ' + (image.naturalWidth || image.width) + 'px → ' + dims.width + 'px로 줄입니다.'
        : '가로가 긴 사진만 지정한 크기로 줄이고, 세로 비율은 그대로 유지합니다.');
      convertImage();
    };
    image.onerror = function () {
      flashStatus('img-status', '이미지를 열 수 없습니다. 파일이 손상되었거나 지원하지 않는 형식일 수 있습니다.', 'bad');
    };
    image.src = url;
  }

  function canvasToBlob(canvas, type, quality, callback) {
    if (canvas.toBlob) {
      canvas.toBlob(function (blob) { callback(blob); }, type, quality);
      return;
    }
    // 아주 오래된 Safari 대비
    try {
      var dataUrl = canvas.toDataURL(type, quality);
      callback(dataUrlToBlob(dataUrl));
    } catch (err) {
      callback(null);
    }
  }

  function dataUrlToBlob(dataUrl) {
    var parts = String(dataUrl).split(',');
    var mimeMatch = /:(.*?);/.exec(parts[0] || '');
    var mime = mimeMatch ? mimeMatch[1] : 'image/png';
    var binary = global.atob ? global.atob(parts[1]) : '';
    var length = binary.length;
    var bytes = new Uint8Array(length);
    for (var i = 0; i < length; i++) bytes[i] = binary.charCodeAt(i);
    return new global.Blob([bytes], { type: mime });
  }

  function convertImage() {
    if (!imgState.image) return;
    var format = currentFormat();
    var qualityEl = $('img-quality');
    var quality = qualityEl ? Math.min(100, Math.max(10, Number(qualityEl.value) || 80)) / 100 : 0.8;
    var size = computeTargetSize(
      imgState.image.naturalWidth || imgState.image.width,
      imgState.image.naturalHeight || imgState.image.height,
      currentMaxWidth()
    );
    var token = ++imgState.token;

    var canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    var ctx = canvas.getContext ? canvas.getContext('2d') : null;
    if (!ctx) {
      flashStatus('img-status', '이 브라우저에서는 이미지 변환(Canvas)을 사용할 수 없습니다.', 'bad');
      return;
    }
    if (format === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, size.width, size.height);
    }
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(imgState.image, 0, 0, size.width, size.height);

    flashStatus('img-status', '변환 중…', null);
    canvasToBlob(canvas, format, format === 'image/png' ? undefined : quality, function (blob) {
      if (token !== imgState.token) return;
      if (!blob) {
        flashStatus('img-status', '변환에 실패했습니다. 다른 포맷으로 다시 시도해 보세요.', 'bad');
        return;
      }
      var actualType = blob.type || format;
      imgState.outBlob = blob;
      imgState.outType = actualType;
      imgState.outWidth = size.width;
      imgState.outHeight = size.height;
      if (imgState.outUrl && global.URL && global.URL.revokeObjectURL) {
        global.URL.revokeObjectURL(imgState.outUrl);
      }
      imgState.outUrl = fileToUrl(blob);

      var originalBytes = imgState.file ? imgState.file.size : 0;
      var diff = calcReduction(originalBytes, blob.size);

      setText('img-new-size', formatBytes(blob.size));
      setText('img-orig-size', formatBytes(originalBytes));
      setText('img-new-dim', size.width + ' × ' + size.height + 'px');
      setText('img-new-format', FORMAT_LABEL[actualType] || actualType.replace('image/', '').toUpperCase());

      var saving = $('img-saving');
      if (saving) {
        saving.hidden = false;
        saving.textContent = diff.increased
          ? '원본보다 ' + Math.abs(diff.percent).toFixed(1) + '% 커졌습니다 · +' + formatBytes(Math.abs(diff.savedBytes))
          : diff.percent.toFixed(1) + '% 절감 · ' + formatBytes(diff.savedBytes) + ' 줄었습니다';
        if (diff.increased) saving.classList.add('is-up'); else saving.classList.remove('is-up');
      }

      var img = $('img-preview');
      var ph = $('img-preview-ph');
      if (img && imgState.outUrl) {
        img.src = imgState.outUrl;
        img.hidden = false;
        if (ph) ph.hidden = true;
      }

      var dl = $('img-download');
      if (dl) {
        dl.disabled = false;
        dl.textContent = (FORMAT_LABEL[actualType] || '이미지') + ' 다운로드 (' + formatBytes(blob.size) + ')';
      }

      if (actualType !== format) {
        flashStatus('img-status', '이 브라우저는 ' + (FORMAT_LABEL[format] || format) +
          ' 인코딩을 지원하지 않아 ' + (FORMAT_LABEL[actualType] || actualType) + '로 저장했습니다.', 'bad');
      } else {
        flashStatus('img-status', '변환 완료 · ' + size.width + ' × ' + size.height + 'px', 'ok');
      }
    });
  }

  function downloadImage() {
    if (!imgState.outBlob) return;
    var ext = FORMAT_EXT[imgState.outType] || 'png';
    var name = baseName(imgState.file ? imgState.file.name : 'image') + '-converted.' + ext;
    if (saveBlob(imgState.outBlob, name)) {
      flashStatus('img-status', name + ' 다운로드를 시작했습니다.', 'ok');
    } else {
      flashStatus('img-status', '이 환경에서는 다운로드를 시작할 수 없습니다. 결과 이미지를 길게 눌러 저장해 주세요.', 'bad');
    }
  }

  function initImage() {
    var input = $('img-file');
    var drop = $('img-drop');
    if (input) {
      on(input, 'change', function () {
        if (input.files && input.files[0]) loadImageFile(input.files[0]);
      });
    }
    if (drop) {
      on(drop, 'dragover', function (event) {
        if (event.preventDefault) event.preventDefault();
        if (drop.classList) drop.classList.add('is-drag');
      });
      on(drop, 'dragenter', function (event) {
        if (event.preventDefault) event.preventDefault();
        if (drop.classList) drop.classList.add('is-drag');
      });
      on(drop, 'dragleave', function () {
        if (drop.classList) drop.classList.remove('is-drag');
      });
      on(drop, 'drop', function (event) {
        if (event.preventDefault) event.preventDefault();
        if (drop.classList) drop.classList.remove('is-drag');
        var files = event.dataTransfer && event.dataTransfer.files;
        if (files && files[0]) loadImageFile(files[0]);
      });
      on(drop, 'keydown', function (event) {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        if (event.preventDefault) event.preventDefault();
        if (input && input.click) input.click();
      });
    }
    on($('img-format'), 'change', function () {
      updateQualityState();
      convertImage();
    });
    on($('img-quality'), 'input', function () {
      updateQualityState();
      convertImage();
    });
    on($('img-maxwidth'), 'change', function () {
      var wrap = $('img-custom-wrap');
      var select = $('img-maxwidth');
      if (wrap) wrap.hidden = !(select && select.value === 'custom');
      if (imgState.image) convertImage();
    });
    on($('img-custom-width'), 'input', function () { if (imgState.image) convertImage(); });
    on($('img-download'), 'click', downloadImage);
    on($('img-reset'), 'click', function () {
      clearImageFile();
      if (input) {
        input.value = '';
        if (input.click) input.click();
      }
    });

    updateQualityState();
    resetImageResult();
  }

  function updateQualityState() {
    var format = currentFormat();
    var range = $('img-quality');
    var wrap = $('img-quality-field');
    var value = range ? Number(range.value) : 80;
    setText('img-quality-val', Math.round(value) + '%');
    if (range && range.style && range.style.setProperty) {
      range.style.setProperty('--fill', ((value - 10) / 90 * 100) + '%');
    }
    if (range) range.disabled = format === 'image/png';
    if (wrap) wrap.setAttribute('data-disabled', format === 'image/png' ? 'true' : 'false');
  }

  function saveBlob(blob, filename) {
    if (!blob) return false;
    if (!global.URL || !global.URL.createObjectURL) return false;
    var url;
    try { url = global.URL.createObjectURL(blob); } catch (err) { return false; }
    var a = document.createElement('a');
    if (!a || typeof a.click !== 'function') return false;
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    if (document.body && document.body.appendChild) document.body.appendChild(a);
    a.click();
    if (document.body && document.body.removeChild && a.parentNode) document.body.removeChild(a);
    if (typeof setTimeout === 'function') {
      setTimeout(function () {
        if (global.URL && global.URL.revokeObjectURL) global.URL.revokeObjectURL(url);
      }, 5000);
    }
    return true;
  }

  /* ---------------------------- JSON / CSV ---------------------------- */
  var JSON_SAMPLE = {
    json2csv: JSON.stringify([
      { name: '김민수', team: '개발', age: 32, email: 'minsu@example.com' },
      { name: '이서연', team: '디자인', age: 28, email: 'seoyeon@example.com' },
      { name: '박준호', team: '기획', age: 35, email: 'junho@example.com' }
    ], null, 2),
    csv2json: 'name,team,age,email\n김민수,개발,32,minsu@example.com\n이서연,디자인,28,seoyeon@example.com\n"박준호","기획, 운영",35,junho@example.com'
  };

  function jsonDirection() {
    var checked = document.querySelector('input[name="json-dir"]:checked');
    return checked && checked.value ? checked.value : 'json2csv';
  }

  function jsonDelimiter() {
    var el = $('json-delimiter');
    return el && el.value !== undefined ? el.value : ',';
  }

  function initJson() {
    on($('json-input'), 'input', renderJson);
    on($('json-delimiter'), 'change', renderJson);
    on($('json-bom'), 'change', renderJson);
    on($('json-flatten'), 'change', renderJson);
    on($('json-coerce'), 'change', renderJson);

    each(queryAll('input[name="json-dir"]'), function (radio) {
      on(radio, 'change', function () { updateJsonLabels(); renderJson(); });
    });

    on($('json-sample'), 'click', function () {
      var input = $('json-input');
      if (!input) return;
      input.value = JSON_SAMPLE[jsonDirection()];
      renderJson();
    });
    on($('json-clear'), 'click', function () {
      var input = $('json-input');
      if (input) input.value = '';
      renderJson();
      if (input && input.focus) input.focus();
    });
    on($('json-pretty'), 'click', function () { formatJsonSide('pretty'); });
    on($('json-minify'), 'click', function () { formatJsonSide('minify'); });
    on($('json-copy'), 'click', function () {
      var out = $('json-output');
      var text = out ? out.value : '';
      if (!text) { flashStatus('json-status', '복사할 결과가 없습니다.', 'bad'); return; }
      copyText(text, function (ok) {
        if (!ok) selectField(out);
        flashStatus('json-status', ok
          ? '결과를 클립보드에 복사했습니다.'
          : '복사가 차단되었습니다. 결과가 선택되어 있으니 길게 눌러 복사해 주세요.', ok ? 'ok' : 'bad');
      });
    });
    on($('json-download'), 'click', function () {
      var out = $('json-output');
      var text = out ? out.value : '';
      if (!text) { flashStatus('json-status', '내려받을 결과가 없습니다.', 'bad'); return; }
      var dir = jsonDirection();
      var isCsv = dir === 'json2csv';
      var type = isCsv ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8';
      var name = isCsv ? 'converted.csv' : 'converted.json';
      if (!global.Blob) { flashStatus('json-status', '이 환경에서는 파일 다운로드를 지원하지 않습니다.', 'bad'); return; }
      var blob = new global.Blob([text], { type: type });
      if (saveBlob(blob, name)) {
        flashStatus('json-status', name + ' 다운로드를 시작했습니다.', 'ok');
      } else {
        flashStatus('json-status', '다운로드가 차단되었습니다. 결과를 복사해 사용해 주세요.', 'bad');
      }
    });

    updateJsonLabels();
    renderJson();
  }

  function updateJsonLabels() {
    var dir = jsonDirection();
    setText('json-input-label', dir === 'json2csv' ? '입력 · JSON' : '입력 · CSV');
    setText('json-output-label', dir === 'json2csv' ? '결과 · CSV' : '결과 · JSON');
    var input = $('json-input');
    if (input) {
      input.placeholder = dir === 'json2csv'
        ? '[{"name":"김민수","team":"개발","age":32}]'
        : 'name,team,age\n김민수,개발,32';
    }
    setText('json-input-meta', '');
    setText('json-output-meta', '');
  }

  function renderJson() {
    var input = $('json-input');
    var output = $('json-output');
    if (!input || !output) return;
    var dir = jsonDirection();
    var raw = input.value;
    var prettyBtn = $('json-pretty');
    var minifyBtn = $('json-minify');

    setError('json-status', '');
    setText('json-input-meta', raw ? comma(raw.length) + '자' : '');

    if (!raw.trim()) {
      output.value = '';
      output.placeholder = '변환 결과가 여기에 나타납니다.';
      setText('json-output-meta', '');
      if (prettyBtn) prettyBtn.disabled = true;
      if (minifyBtn) minifyBtn.disabled = true;
      return;
    }
    if (prettyBtn) prettyBtn.disabled = false;
    if (minifyBtn) minifyBtn.disabled = false;

    if (dir === 'json2csv') {
      var parsed = parseJsonText(raw);
      if (!parsed.ok) {
        output.value = '';
        setError('json-status', parsed.error);
        setText('json-output-meta', '');
        return;
      }
      var result = jsonToCsv(parsed.value, {
        delimiter: jsonDelimiter(),
        bom: !!($('json-bom') && $('json-bom').checked),
        flatten: !!($('json-flatten') && $('json-flatten').checked)
      });
      output.value = result.csv;
      setText('json-output-meta', comma(result.rowCount) + '행 · ' + comma(result.columnCount) + '열');
      flashStatus('json-status', 'JSON → CSV 변환 완료 · ' + comma(result.rowCount) + '행', 'ok');
    } else {
      var csvResult = csvToJson(raw, {
        delimiter: jsonDelimiter(),
        coerce: !!($('json-coerce') && $('json-coerce').checked)
      });
      if (!csvResult.ok) {
        output.value = '';
        setError('json-status', csvResult.error);
        setText('json-output-meta', '');
        return;
      }
      output.value = csvResult.json;
      setText('json-output-meta', comma(csvResult.rowCount) + '행 · ' + comma(csvResult.columnCount) + '열');
      var delimNote = csvResult.delimiter === '\t' ? '탭' : csvResult.delimiter;
      flashStatus('json-status', 'CSV → JSON 변환 완료 · ' + comma(csvResult.rowCount) + '개 객체 (구분자: ' + delimNote + ')', 'ok');
    }
  }

  function formatJsonSide(mode) {
    var dir = jsonDirection();
    var target = dir === 'json2csv' ? $('json-input') : $('json-output');
    if (!target || !target.value.trim()) {
      flashStatus('json-status', 'JSON 내용이 없습니다.', 'bad');
      return;
    }
    var result = mode === 'pretty' ? prettyJson(target.value, 2) : minifyJson(target.value);
    if (!result.ok) {
      setError('json-status', result.error);
      return;
    }
    target.value = result.text;
    if (dir === 'json2csv') {
      renderJson();
      flashStatus('json-status', mode === 'pretty' ? '입력 JSON을 정리했습니다.' : '입력 JSON을 한 줄로 압축했습니다.', 'ok');
    } else {
      flashStatus('json-status', mode === 'pretty' ? '결과 JSON을 정리했습니다.' : '결과 JSON을 한 줄로 압축했습니다.', 'ok');
    }
  }

  /* 탭(사용자 제스처) 안에서 동기적으로 도는 execCommand를 먼저 시도하고,
     막히면 비동기 Clipboard API로 한 번 더 시도한다. */
  function copyText(text, done) {
    var copied = false;
    try {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', 'readonly');
      if (area.style) {
        area.style.position = 'fixed';
        area.style.top = '-1000px';
        area.style.opacity = '0';
      }
      if (document.body && document.body.appendChild) document.body.appendChild(area);
      if (area.select) area.select();
      if (area.setSelectionRange) area.setSelectionRange(0, text.length);
      copied = !!(document.execCommand && document.execCommand('copy'));
      if (document.body && document.body.removeChild && area.parentNode) document.body.removeChild(area);
    } catch (err) {
      copied = false;
    }
    if (copied) { done(true); return; }
    if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
      global.navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
      return;
    }
    done(false);
  }

  function selectField(el) {
    if (!el) return;
    try {
      if (el.focus) el.focus();
      if (el.select) el.select();
      if (el.setSelectionRange) el.setSelectionRange(0, String(el.value || '').length);
    } catch (err) { /* 선택 실패는 무시 */ }
  }

  /* ------------------------------ 텍스트 ------------------------------ */
  function initText() {
    var input = $('txt-input');
    on(input, 'input', renderText);

    on($('btn-collapse-space'), 'click', function () {
      if (!input) return;
      input.value = input.value
        .replace(/\r\n/g, '\n')
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/^[ \t]+/gm, '')
        .replace(/[ \t]+$/gm, '');
      renderText();
      flashStatus('txt-status', '연속 공백을 정리했습니다.', 'ok');
    });
    on($('btn-strip-newline'), 'click', function () {
      if (!input) return;
      input.value = input.value.replace(/\r\n/g, '\n').replace(/\n+/g, ' ');
      renderText();
      flashStatus('txt-status', '줄바꿈을 공백으로 바꿨습니다.', 'ok');
    });
    on($('btn-copy-text'), 'click', function () {
      if (!input) return;
      if (!input.value) { flashStatus('txt-status', '복사할 내용이 없습니다.', 'bad'); return; }
      copyText(input.value, function (ok) {
        if (!ok) selectField(input);
        flashStatus('txt-status', ok
          ? '전체 텍스트를 복사했습니다.'
          : '복사가 차단되었습니다. 텍스트가 선택되어 있으니 길게 눌러 복사해 주세요.', ok ? 'ok' : 'bad');
      });
    });
    on($('btn-reset-text'), 'click', function () {
      if (!input) return;
      input.value = '';
      renderText();
      flashStatus('txt-status', '입력창을 비웠습니다.', 'ok');
      if (input.focus) input.focus();
    });

    renderText();
  }

  function renderText() {
    var input = $('txt-input');
    var stats = countText(input ? input.value : '');
    setText('stat-chars', comma(stats.chars));
    setText('stat-chars-nospace', comma(stats.charsNoSpace));
    setText('stat-bytes-utf8', comma(stats.utf8));
    setText('stat-bytes-euckr', comma(stats.eucKr));
    setText('stat-lines', comma(stats.lines));
    setText('stat-words', comma(stats.words));
    setText('stat-paper', stats.paper.toFixed(1));
    setText('txt-input-meta', comma(stats.chars) + '자');
  }

  /* ------------------------------ 정규식 ------------------------------ */
  var FLAG_IDS = { g: 're-flag-g', i: 're-flag-i', m: 're-flag-m', s: 're-flag-s' };

  function currentFlags() {
    var out = '';
    Object.keys(FLAG_IDS).forEach(function (flag) {
      var el = $(FLAG_IDS[flag]);
      if (el && el.checked) out += flag;
    });
    return out;
  }

  function initRegex() {
    on($('re-pattern'), 'input', renderRegex);
    on($('re-text'), 'input', renderRegex);
    Object.keys(FLAG_IDS).forEach(function (flag) {
      on($(FLAG_IDS[flag]), 'change', function () {
        setText('re-flags-view', currentFlags() || '—');
        renderRegex();
      });
    });

    each(queryAll('[data-re-preset]'), function (button) {
      on(button, 'click', function () {
        var key = button.getAttribute('data-re-preset');
        var preset = REGEX_PRESETS[key];
        if (!preset) return;
        var patternEl = $('re-pattern');
        if (patternEl) patternEl.value = preset.pattern;
        Object.keys(FLAG_IDS).forEach(function (flag) {
          var el = $(FLAG_IDS[flag]);
          if (el) el.checked = preset.flags.indexOf(flag) > -1;
        });
        setText('re-flags-view', currentFlags() || '—');
        renderRegex();
        flashStatus('re-error', '프리셋 적용: ' + preset.label, 'ok');
      });
    });

    setText('re-flags-view', currentFlags() || '—');
    renderRegex();
  }

  function renderRegex() {
    var patternEl = $('re-pattern');
    var textEl = $('re-text');
    var pattern = patternEl ? patternEl.value : '';
    var text = textEl ? textEl.value : '';
    var flags = currentFlags();
    var highlight = $('re-highlight');
    var table = $('re-table');
    var tbody = table ? table.querySelector('tbody') : null;

    setError('re-error', '');

    if (!pattern) {
      if (highlight) highlight.innerHTML = '<span class="hl-ph">패턴을 입력하면 일치하는 부분이 표시됩니다.</span>';
      setText('re-count', '0개 일치');
      setText('re-table-meta', '');
      if (tbody) tbody.innerHTML = '<tr><td colspan="4" class="table__empty">패턴을 입력하면 결과가 나옵니다.</td></tr>';
      return;
    }

    var result = runRegex(pattern, flags, text);
    if (!result.ok) {
      setError('re-error', result.error);
      if (highlight) highlight.innerHTML = '<span class="hl-ph">정규식에 오류가 있습니다. 위 메시지를 확인하세요.</span>';
      setText('re-count', '—');
      setText('re-table-meta', '');
      if (tbody) tbody.innerHTML = '<tr><td colspan="4" class="table__empty">정규식을 고치면 결과가 나옵니다.</td></tr>';
      return;
    }

    var count = result.matches.length;
    setText('re-count', comma(count) + '개 일치' + (result.truncated ? ' (500개까지 표시)' : ''));
    setText('re-table-meta', flags ? '/' + flags : '');
    setText('re-status-meta', count > 0 ? '노란색 표시' : '');

    if (highlight) {
      if (!text) {
        highlight.innerHTML = '<span class="hl-ph">테스트할 텍스트를 입력하세요.</span>';
      } else {
        highlight.innerHTML = highlightHtml(text, result.matches);
      }
    }

    if (!tbody) return;
    if (count === 0) {
      tbody.innerHTML = '<tr><td colspan="4" class="table__empty">일치하는 부분이 없습니다.</td></tr>';
      return;
    }
    tbody.innerHTML = result.matches.map(function (mt, index) {
      var groups = '';
      mt.groups.forEach(function (value, i) {
        groups += '<span class="grp"><b>' + (i + 1) + '</b> ' + (value === null ? '∅' : escapeHtml(value) || '""') + '</span>';
      });
      mt.named.forEach(function (item) {
        groups += '<span class="grp"><b>' + escapeHtml(item.name) + '</b> ' +
          (item.value === null ? '∅' : escapeHtml(item.value) || '""') + '</span>';
      });
      if (!groups) groups = '<span class="grp-empty">—</span>';
      var shown = mt.value === '' ? '"" (빈 문자열)' : escapeHtml(mt.value);
      return '<tr><td>' + (index + 1) + '</td><td>' + shown + '</td><td>' + comma(mt.index) + '</td><td>' + groups + '</td></tr>';
    }).join('');
  }

  /* ------------------------------ 초기화 ------------------------------ */
  function safe(fn) {
    try { fn(); } catch (err) {
      if (global.console && global.console.warn) global.console.warn('[browser-tools]', err);
    }
  }

  function init() {
    safe(initTabs);
    safe(initImage);
    safe(initJson);
    safe(initText);
    safe(initRegex);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(typeof window !== 'undefined' ? window : this);
