'use strict';
/* global toastui, DOMPurify, WizEditorTools, marked */
// 保留 Markdown 與既有圖片路徑；新增手機圖片先壓縮後隨同修改送出，不需要變更雲端權限。
window.MobileRichEditor = (() => {
  let editor;
  let tools;
  let session = 0;
  let urls = new Map();
  let active = false;
  let initial = '';
  let callbacks;
  let imageError = '';
  const pending = new Set();
  const count = document.getElementById('edit-count');
  const notify = (e) => callbacks.onError(e.message || String(e));

  function sanitize(html) {
    const fragment = DOMPurify.sanitize(html, {
      RETURN_DOM_FRAGMENT: true, USE_PROFILES: { html: true },
      FORBID_TAGS: ['style', 'form', 'iframe', 'video', 'audio', 'source'],
      FORBID_ATTR: ['srcset', 'id'],
    });
    for (const node of fragment.querySelectorAll('[style]')) {
      const red = node.style.color === 'rgb(201, 59, 43)';
      const yellow = node.style.backgroundColor === 'rgb(254, 240, 138)';
      const weight = node.style.fontWeight === '700';
      node.removeAttribute('style');
      if (red && node.tagName === 'SPAN') node.style.cssText = 'color: #c93b2b;' + (weight ? 'font-weight: 700;' : '');
      if (yellow && node.tagName === 'MARK') node.style.cssText = 'background-color: #fef08a; color: #332d16;';
    }
    const wrapper = document.createElement('div'); wrapper.append(fragment);
    return wrapper.innerHTML;
  }

  async function prepareImage(file) {
    if (!/^image\/(png|jpeg|webp|gif|heic|heif|bmp|avif)$/i.test(file.type)) throw new Error('請選擇相片或 PNG、JPEG、WebP 圖片');
    if (file.size > 25 * 1024 * 1024) throw new Error('圖片超過 25 MB，請先縮小後再加入');
    const src = URL.createObjectURL(file);
    try {
      const image = new Image(); image.src = src; await image.decode();
      const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      let result = canvas.toDataURL('image/webp', .82);
      if (result.length > 1400000) result = canvas.toDataURL('image/jpeg', .72);
      if (result.length > 2200000) throw new Error('這張圖片壓縮後仍太大，請先裁切或縮小');
      return result;
    } finally { URL.revokeObjectURL(src); }
  }

  function addImage(file) {
    imageError = '';
    const epoch = session;
    const promise = prepareImage(file).catch((e) => {
      if (session === epoch) imageError = e.message;
      throw e;
    });
    pending.add(promise);
    promise.finally(() => pending.delete(promise)).catch(() => {});
    return promise;
  }

  function create(options) {
    callbacks = options;
    editor = new toastui.Editor({
      el: document.getElementById('note-editor'), initialEditType: 'wysiwyg',
      height: 'auto', minHeight: '320px', hideModeSwitch: true, toolbarItems: [],
      autofocus: false, usageStatistics: false, language: 'zh-TW', plugins: [WizEditorTools.plugin],
      customHTMLSanitizer: sanitize,
      placeholder: '直接編輯文字，也可以貼上圖片',
      hooks: { addImageBlobHook: (file, callback) => {
        const epoch = session;
        addImage(file).then((url) => { if (active && session === epoch) callback(url, '圖片'); }).catch(notify);
      } },
    });
    tools = WizEditorTools.mount(editor, document.getElementById('edit-toolbar'), {
      focus: false, noteId: () => session, canExitFocus: () => true,
      onCount: (n) => { count.textContent = n.toLocaleString() + ' 字'; },
      onError: notify, tableDialog: options.tableDialog, linkDialog: options.linkDialog,
      saveImage: addImage,
    });
    const toolbar = document.getElementById('edit-toolbar');
    toolbar.prepend(toolbar.querySelector('[aria-label="文字格式"]'));
  }

  function markdown() {
    let value = editor.getMarkdown();
    for (const [url, relative] of urls) value = value.split(url).join(relative);
    return value.replace(/^(?:\s*<br\s*\/?>\s*)+/i, '').replace(/^\s*\n/, '');
  }

  async function begin(text, saved, options) {
    if (!editor) create(options);
    release(); active = true;
    const epoch = session;
    let display = text;
    const byRel = new Map(saved.files.map((f) => [f.rel, f]));
    const imagePaths = [];
    marked.walkTokens(marked.lexer(text), (token) => { if (token.type === 'image') imagePaths.push(token.href); });
    await Promise.all([...new Set(imagePaths)].map(async (relative) => {
      let decoded; try { decoded = decodeURIComponent(relative); } catch { decoded = relative; }
      const file = byRel.get(decoded);
      if (!file) return;
      try {
        const blob = await options.imageBlob(file);
        if (session !== epoch) return;
        const url = URL.createObjectURL(blob); urls.set(url, relative);
        display = display.split(relative).join(url);
      } catch { /* 離線時仍保留原圖片路徑，避免存檔刪掉圖片。 */ }
    }));
    if (session !== epoch) return false;
    editor.setMarkdown(display, false);
    initial = markdown();
    tools.setEditable(true);
    document.getElementById('edit-toolbar').scrollLeft = 0;
    syncTheme();
    return true;
  }

  function syncTheme() {
    if (!editor) return;
    const dark = getComputedStyle(document.documentElement).colorScheme === 'dark';
    document.querySelector('#note-editor .toastui-editor-defaultUI')?.classList.toggle('toastui-editor-dark', dark);
  }

  function release() {
    session++; active = false; imageError = '';
    for (const url of urls.keys()) URL.revokeObjectURL(url);
    urls = new Map(); pending.clear();
    if (editor) { tools.setEditable(false); editor.setMarkdown('', false); }
  }

  async function ready() {
    await Promise.all([...pending]);
    if (imageError) throw new Error(imageError + '。請重新加入圖片，或取消後重試。');
    if (markdown().length > 8 * 1024 * 1024) throw new Error('這篇內容與圖片超過 8 MB，請減少圖片後再儲存');
  }

  return { begin, release, markdown, dirty: () => active && (pending.size > 0 || markdown() !== initial), ready, syncTheme, sanitize };
})();
