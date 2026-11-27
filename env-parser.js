(function () {
  'use strict';

  /**
   * 閉じ引用符の位置を探索する。
   * 二重引用符では直前がバックスラッシュの文字を閉じ引用符とみなさない（仕様3.5）。
   * @param {string} str
   * @param {number} startIndex
   * @param {string} quoteChar
   * @returns {number}
   */
  function findClosingQuoteIndex(str, startIndex, quoteChar) {
    if (quoteChar === "'") {
      return str.indexOf("'", startIndex);
    }
    for (let i = startIndex; i < str.length; i++) {
      if (str[i] === '"' && (i === 0 || str[i - 1] !== '\\')) {
        return i;
      }
    }
    return -1;
  }

  /**
   * 行頭の export 接頭辞（export の後に1つ以上の空白）を判定して分離する。
   * @param {string} str
   * @returns {{ hasExport: boolean, rest: string }}
   */
  function stripExportPrefix(str) {
    const match = str.match(/^export[ \t]+(.*)$/);
    if (match) {
      return { hasExport: true, rest: match[1] };
    }
    return { hasExport: false, rest: str };
  }

  /**
   * 代入行の左辺またはキーのみ行の文字列からキー部を検証し、`キー=` または `export キー=` を返す。
   * 該当しない場合は null を返す（仕様3.2・3.3・3.4・R-12・D-05）。
   * @param {string} rawPart
   * @returns {string | null}
   */
  function parseKeyPart(rawPart) {
    const trimmedStart = rawPart.replace(/^[ \t]+/, '');
    const stripped = stripExportPrefix(trimmedStart);
    const key = stripped.rest.replace(/^[ \t]+|[ \t]+$/g, '');
    if (key.length > 0 && !/[ \t#]/.test(key)) {
      return (stripped.hasExport ? 'export ' : '') + key + '=';
    }
    return null;
  }

  /**
   * .env テキストを変換し、出力テキストと件数を返す。
   * @param {string} text
   * @returns {{ text: string, counts: { inputLines: number, emptiedLines: number, outputLines: number, excludedLines: number } }}
   */
  function convert(text) {
    if (typeof text !== 'string') {
      throw new TypeError('変換対象の入力は文字列である必要があります');
    }

    let normalized = text;
    if (normalized.charCodeAt(0) === 0xFEFF) {
      normalized = normalized.slice(1);
    }
    normalized = normalized.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

    if (normalized === '') {
      return {
        text: '',
        counts: {
          inputLines: 0,
          emptiedLines: 0,
          outputLines: 0,
          excludedLines: 0
        }
      };
    }

    if (normalized.endsWith('\n')) {
      normalized = normalized.slice(0, -1);
    }

    const lines = normalized.split('\n');
    const outputLinesArr = [];
    let emptiedLines = 0;
    let excludedLines = 0;
    let activeQuote = null;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      if (activeQuote !== null) {
        excludedLines++;
        if (findClosingQuoteIndex(line, 0, activeQuote) !== -1) {
          activeQuote = null;
        }
        continue;
      }

      if (/^[ \t]*$/.test(line) || /^[ \t]*#/.test(line)) {
        outputLinesArr.push(line);
        continue;
      }

      const eqIndex = line.indexOf('=');
      if (eqIndex !== -1) {
        const formattedKey = parseKeyPart(line.slice(0, eqIndex));
        if (formattedKey !== null) {
          outputLinesArr.push(formattedKey);
          emptiedLines++;

          const valTrimmedStart = line.slice(eqIndex + 1).replace(/^[ \t]+/, '');
          if (valTrimmedStart.length > 0) {
            const firstChar = valTrimmedStart[0];
            if (firstChar === '"' || firstChar === "'") {
              if (findClosingQuoteIndex(valTrimmedStart, 1, firstChar) === -1) {
                activeQuote = firstChar;
              }
            }
          }
          continue;
        }

        excludedLines++;
        continue;
      }

      const formattedKeyOnly = parseKeyPart(line);
      if (formattedKeyOnly !== null) {
        outputLinesArr.push(formattedKeyOnly);
        emptiedLines++;
        continue;
      }

      excludedLines++;
    }

    return {
      text: outputLinesArr.join('\n'),
      counts: {
        inputLines: lines.length,
        emptiedLines: emptiedLines,
        outputLines: outputLinesArr.length,
        excludedLines: excludedLines
      }
    };
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { convert: convert };
  } else {
    globalThis.EnvParser = { convert: convert };
  }
})();
