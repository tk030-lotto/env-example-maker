(function () {
  'use strict';

  const messageArea = document.getElementById('message-area');
  const dropZone = document.getElementById('drop-zone');
  const fileInput = document.getElementById('file-input');
  const fileLabel = document.querySelector('label[for="file-input"]');
  const fileNameEl = document.getElementById('file-name');
  const inputEl = document.getElementById('env-input');
  const outputEl = document.getElementById('env-output');
  const countInputEl = document.getElementById('count-input');
  const countEmptiedEl = document.getElementById('count-emptied');
  const countOutputEl = document.getElementById('count-output');
  const countExcludedEl = document.getElementById('count-excluded');
  const excludedWarningEl = document.getElementById('excluded-warning');
  const copyBtn = document.getElementById('copy-btn');
  const downloadBtn = document.getElementById('download-btn');

  let latestLoadId = 0;
  let currentMessageType = null;

  /**
   * 画面初期化・変換に必要なDOM要素が揃っているかを確認する。
   * @returns {boolean}
   */
  function checkRequiredElements() {
    const required = [
      messageArea,
      dropZone,
      fileInput,
      fileLabel,
      fileNameEl,
      inputEl,
      outputEl,
      countInputEl,
      countEmptiedEl,
      countOutputEl,
      countExcludedEl,
      excludedWarningEl,
      copyBtn,
      downloadBtn
    ];
    for (let i = 0; i < required.length; i++) {
      if (!required[i]) {
        return false;
      }
    }
    return true;
  }

  /**
   * 画面内のメッセージ領域に通知を表示する。
   * @param {'success' | 'error' | 'loading'} type
   * @param {string} text
   */
  function showMessage(type, text) {
    if (!messageArea) {
      return;
    }
    messageArea.classList.remove('is-success', 'is-error');
    if (type === 'success') {
      messageArea.classList.add('is-success');
    } else if (type === 'error') {
      messageArea.classList.add('is-error');
    }
    currentMessageType = type;
    messageArea.textContent = text;
    messageArea.hidden = false;
  }

  /**
   * エラー種別名のみをコンソールへ記録し、画面内のメッセージ領域へ日本語通知を表示する（H-05）。
   * 入力内容はログや通知に含めない。
   * @param {string} logContext
   * @param {string} userMessage
   * @param {unknown} [err]
   */
  function reportError(logContext, userMessage, err) {
    if (typeof err !== 'undefined') {
      console.error(logContext, err && err.name);
    } else {
      console.error(logContext);
    }
    showMessage('error', userMessage);
  }

  /**
   * メッセージ領域を空にして非表示に戻す。
   */
  function clearMessage() {
    if (!messageArea) {
      return;
    }
    messageArea.classList.remove('is-success', 'is-error');
    messageArea.textContent = '';
    messageArea.hidden = true;
    currentMessageType = null;
  }

  /**
   * 入力変更時に完了通知（成功・読み込み中）と読み込み済み表示を解除する。
   * エラー通知はそのまま残す（R-08）。
   */
  function clearCompletionNotice() {
    if (currentMessageType === 'success' || currentMessageType === 'loading') {
      clearMessage();
    }
    if (fileNameEl) {
      fileNameEl.textContent = '';
    }
  }

  /**
   * 変換部品が読み込まれているかを確認する。
   * @returns {boolean}
   */
  function isParserAvailable() {
    return (
      typeof globalThis.EnvParser !== 'undefined' &&
      globalThis.EnvParser !== null &&
      typeof globalThis.EnvParser.convert === 'function'
    );
  }

  /**
   * 変換結果と件数を画面へ描画する。
   * @param {{ text: string, counts: { inputLines: number, emptiedLines: number, outputLines: number, excludedLines: number } }} result
   */
  function renderConversionResult(result) {
    outputEl.value = result.text;
    countInputEl.textContent = String(result.counts.inputLines);
    countEmptiedEl.textContent = String(result.counts.emptiedLines);
    countOutputEl.textContent = String(result.counts.outputLines);
    countExcludedEl.textContent = String(result.counts.excludedLines);
    excludedWarningEl.hidden = result.counts.excludedLines < 1;

    const isEmptyOutput = result.text.length === 0;
    copyBtn.disabled = isEmptyOutput;
    downloadBtn.disabled = isEmptyOutput;
  }

  /**
   * 入力欄・出力欄・ファイル選択欄を明示的に初期状態へ戻す（R-06）。
   */
  function resetFormFields() {
    latestLoadId++;
    inputEl.value = '';
    outputEl.value = '';
    fileInput.value = '';
    fileNameEl.textContent = '';
    countInputEl.textContent = '0';
    countEmptiedEl.textContent = '0';
    countOutputEl.textContent = '0';
    countExcludedEl.textContent = '0';
    excludedWarningEl.hidden = true;
    copyBtn.disabled = true;
    downloadBtn.disabled = true;
  }

  /**
   * 変換部品未読込時の無効化とエラー表示を行う。
   */
  function handleMissingParser() {
    copyBtn.disabled = true;
    downloadBtn.disabled = true;
    fileInput.disabled = true;
    fileLabel.classList.add('is-disabled');
    fileLabel.setAttribute('aria-disabled', 'true');
    showMessage(
      'error',
      '変換機能（env-parser.js）の読み込みに失敗しました。ページを再読み込みするか、ファイルの配置を確認してください。'
    );
  }

  /**
   * 入力テキストエリアの値を変換して描画する（EnvParser.convert 呼び出しの一元化入口）。
   * 変換と描画の例外を分離し、両方成功した場合のみ true を返す（R-09・D-03）。
   * @returns {boolean}
   */
  function runConversion() {
    if (!isParserAvailable()) {
      return false;
    }

    let result;
    try {
      result = globalThis.EnvParser.convert(inputEl.value);
    } catch (err) {
      reportError('変換処理でエラーが発生しました:', '変換処理中に問題が発生しました。入力内容を確認してください。', err);
      return false;
    }

    try {
      renderConversionResult(result);
      return true;
    } catch (err) {
      reportError('画面の更新中にエラーが発生しました:', '画面の更新中に問題が発生しました。ページを再読み込みしてください。', err);
      return false;
    }
  }

  /**
   * 入力欄の編集時の処理。進行中の古い読み込みを無効化し、完了通知を消して変換する。
   */
  function handleUserInput() {
    latestLoadId++;
    clearCompletionNotice();
    runConversion();
  }

  /**
   * クリップボードコピー失敗時に出力欄を選択状態にして手動コピーを案内する。
   * @param {unknown} [err]
   */
  function selectOutputForManualCopy(err) {
    outputEl.focus();
    outputEl.select();
    const message =
      'クリップボードへのコピーに失敗しました。出力欄を選択状態にしたので、手動でコピー（Ctrl+C / Cmd+C）してください。';
    if (typeof err !== 'undefined') {
      reportError('クリップボードコピーに失敗しました:', message, err);
    } else {
      showMessage('error', message);
    }
  }

  /**
   * 出力テキストをクリップボードへコピーする。
   */
  function handleCopy() {
    if (outputEl.value.length === 0) {
      return;
    }
    if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
      selectOutputForManualCopy();
      return;
    }

    navigator.clipboard
      .writeText(outputEl.value)
      .then(function () {
        showMessage('success', '変換結果をクリップボードにコピーしました。');
      })
      .catch(function (err) {
        selectOutputForManualCopy(err);
      });
  }

  /**
   * 出力テキストを .env.example としてダウンロードする。
   * 正常時は短い遅延後に Object URL を解放し、例外時は即時に解放する（D-02）。
   */
  function handleDownload() {
    if (outputEl.value.length === 0) {
      return;
    }

    let objectUrl = null;
    let revokeScheduled = false;
    try {
      const blob = new Blob([outputEl.value], { type: 'text/plain;charset=utf-8' });
      objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = '.env.example';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      const urlToRevoke = objectUrl;
      revokeScheduled = true;
      setTimeout(function () {
        URL.revokeObjectURL(urlToRevoke);
      }, 1000);
      showMessage('success', '.env.example のダウンロードを開始しました。');
    } catch (err) {
      reportError(
        'ダウンロード処理に失敗しました:',
        'ファイルのダウンロードに失敗しました。出力欄からコピーして保存してください。',
        err
      );
    } finally {
      if (objectUrl !== null && !revokeScheduled) {
        URL.revokeObjectURL(objectUrl);
      }
    }
  }

  /**
   * ファイルを UTF-8 テキストとして読み込む（不正バイト列は置換文字として扱う）。
   * @param {File} file
   * @returns {Promise<string>}
   */
  function readFileAsUtf8(file) {
    if (file && typeof file.arrayBuffer === 'function') {
      return file.arrayBuffer().then(function (buffer) {
        const decoder = new TextDecoder('utf-8', { fatal: false });
        return decoder.decode(buffer);
      });
    }
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onload = function () {
        resolve(typeof reader.result === 'string' ? reader.result : '');
      };
      reader.onerror = function () {
        reject(reader.error || new Error('FileReader error'));
      };
      reader.readAsText(file, 'UTF-8');
    });
  }

  /**
   * 選択またはドロップされたファイルを読み込み、変換に成功した場合のみファイル名と完了通知を更新する（R-01・D-03）。
   * 通し番号で最新の読み込みだけを反映する。
   * @param {File} file
   * @returns {Promise<void>}
   */
  function loadFile(file) {
    if (!file) {
      showMessage('error', 'ファイルを読み込めませんでした。ファイルを確認してやり直してください。');
      return Promise.resolve();
    }

    const loadId = ++latestLoadId;
    showMessage('loading', '読み込み中です');

    return readFileAsUtf8(file)
      .then(function (text) {
        if (loadId !== latestLoadId) {
          return;
        }
        inputEl.value = text;
        if (runConversion()) {
          fileNameEl.textContent = '読み込み済み: ' + file.name;
          showMessage('success', 'ファイルを読み込みました: ' + file.name);
        } else {
          fileNameEl.textContent = '';
        }
      })
      .catch(function (err) {
        if (loadId !== latestLoadId) {
          return;
        }
        reportError(
          'ファイル読み込みに失敗しました:',
          'ファイルの読み込みに失敗しました。別のファイルを選び直してください。',
          err
        );
      });
  }

  /**
   * ファイル選択変更時の処理。複数選択されても最初の1件だけを読む。
   */
  function handleFileChange() {
    if (fileInput.files && fileInput.files.length > 0) {
      loadFile(fileInput.files[0]);
    }
    fileInput.value = '';
  }

  /**
   * DataTransfer にファイルが含まれるかどうかを判定する（R-02）。
   * @param {DataTransfer | null | undefined} dataTransfer
   * @returns {boolean}
   */
  function hasFiles(dataTransfer) {
    if (!dataTransfer || !dataTransfer.types) {
      return false;
    }
    return Array.prototype.indexOf.call(dataTransfer.types, 'Files') !== -1;
  }

  /**
   * document 側でファイルの直接ドロップによるブラウザ遷移を抑止する（D-07）。
   * @param {boolean} showDropGuidance
   */
  function setupDocumentDropGuard(showDropGuidance) {
    document.addEventListener('dragover', function (e) {
      if (!hasFiles(e.dataTransfer)) {
        return;
      }
      e.preventDefault();
      e.dataTransfer.dropEffect = 'none';
    });

    document.addEventListener('drop', function (e) {
      if (!hasFiles(e.dataTransfer)) {
        return;
      }
      e.preventDefault();
      if (showDropGuidance) {
        showMessage('error', 'ファイルは入力エリアにドロップしてください');
      }
    });
  }

  /**
   * ドラッグ＆ドロップのイベントを配線する（ファイル操作のみ対象にする）。
   */
  function setupDragAndDrop() {
    dropZone.addEventListener('dragenter', function (e) {
      if (!hasFiles(e.dataTransfer)) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      dropZone.classList.add('is-dragover');
    });

    dropZone.addEventListener('dragover', function (e) {
      if (!hasFiles(e.dataTransfer)) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'copy';
      dropZone.classList.add('is-dragover');
    });

    dropZone.addEventListener('dragleave', function (e) {
      if (!dropZone.contains(e.relatedTarget)) {
        dropZone.classList.remove('is-dragover');
      }
    });

    dropZone.addEventListener('drop', function (e) {
      dropZone.classList.remove('is-dragover');
      if (!hasFiles(e.dataTransfer)) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();

      const files = e.dataTransfer && e.dataTransfer.files;
      if (files && files.length > 0) {
        loadFile(files[0]);
      }
    });

    setupDocumentDropGuard(true);
  }

  /**
   * ブラウザ戻る等のキャッシュ復元（bfcache）時のみ状態を初期化する（R-06・D-06）。
   * @param {PageTransitionEvent} event
   */
  function handlePageShow(event) {
    if (!event || !event.persisted) {
      return;
    }
    resetFormFields();
    if (!isParserAvailable()) {
      handleMissingParser();
      return;
    }
    clearMessage();
    runConversion();
  }

  function init() {
    if (!checkRequiredElements()) {
      if (messageArea) {
        reportError('画面の必須要素が見つかりません', '画面の必須要素が見つかりません。ページを再読み込みしてください。');
      } else {
        console.error('画面の必須要素が見つかりません');
      }
      if (copyBtn) {
        copyBtn.disabled = true;
      }
      if (downloadBtn) {
        downloadBtn.disabled = true;
      }
      if (fileInput) {
        fileInput.disabled = true;
      }
      return;
    }

    resetFormFields();
    window.addEventListener('pageshow', handlePageShow);

    if (!isParserAvailable()) {
      handleMissingParser();
      setupDocumentDropGuard(false);
      return;
    }

    inputEl.addEventListener('input', handleUserInput);
    copyBtn.addEventListener('click', handleCopy);
    downloadBtn.addEventListener('click', handleDownload);
    fileInput.addEventListener('change', handleFileChange);
    setupDragAndDrop();
    runConversion();
  }

  init();
})();
