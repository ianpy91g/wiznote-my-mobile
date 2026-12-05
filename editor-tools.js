'use strict';

// 使用編輯器的交易與 HTML 行內格式，讓底線、重點和螢光能隨 Markdown 儲存、同步與復原。
window.WizEditorTools = (() => {
  const views = new WeakMap();
  const toolbars = new WeakMap();
  const RED = 'color: #c93b2b; font-weight: 700;';
  const HIGHLIGHT = 'background-color: #fef08a; color: #332d16;';
  const inline = (tag) => (node, { entering }) => ({
    type: entering ? 'openTag' : 'closeTag', tagName: tag, attributes: node.attrs,
  });
  const htmlRenderer = { htmlInline: { u: inline('u'), span: inline('span'), mark: inline('mark') } };

  function hasMark(state, name, style) {
    const type = state.schema.marks[name];
    const { from, to, empty, $from } = state.selection;
    const matches = (mark) => mark.type === type && (!style || mark.attrs.htmlAttrs?.style === style);
    if (empty) return (state.storedMarks || $from.marks()).some(matches);
    let found = false;
    state.doc.nodesBetween(from, to, (node) => { if (node.isText && node.marks.some(matches)) found = true; });
    return found;
  }

  function toggleMark(name, style) {
    return (_payload, state, dispatch) => {
      const { from, to, empty, $from } = state.selection;
      const type = state.schema.marks[name];
      if (!type || !$from.parent.inlineContent) return false;
      const mark = type.create(style ? { htmlAttrs: { style } } : null);
      const tr = state.tr;
      const active = hasMark(state, name, style);
      if (empty) active ? tr.removeStoredMark(type) : tr.addStoredMark(mark);
      else active ? tr.removeMark(from, to, type) : tr.addMark(from, to, mark);
      dispatch(tr.scrollIntoView());
      return true;
    };
  }

  function clearFormat(_payload, state, dispatch) {
    const tr = state.tr;
    const { from, to, empty } = state.selection;
    for (const name of ['strong', 'emph', 'strike', 'code', 'u', 'span', 'mark']) {
      const type = state.schema.marks[name];
      if (type) empty ? tr.removeStoredMark(type) : tr.removeMark(from, to, type);
    }
    dispatch(tr.scrollIntoView());
    return true;
  }

  function plugin({ instance, pmState, pmKeymap }) {
    const commands = {
      wizUnderline: toggleMark('u'), wizRed: toggleMark('span', RED),
      wizHighlight: toggleMark('mark', HIGHLIGHT), wizClear: clearFormat,
    };
    return {
      toHTMLRenderers: htmlRenderer,
      wysiwygCommands: commands,
      wysiwygPlugins: [
        () => new pmState.Plugin({
          view(view) {
            views.set(instance, view);
            return { update: () => update(instance), destroy: () => views.delete(instance) };
          },
        }),
        () => pmKeymap.keymap({
          'Mod-u': (state, dispatch) => commands.wizUnderline({}, state, dispatch),
          'Mod-Shift-h': (state, dispatch) => commands.wizHighlight({}, state, dispatch),
          'Mod-\\': (state, dispatch) => commands.wizClear({}, state, dispatch),
        }),
      ],
    };
  }

  const icons = {
    undo: '<path d="M9 5 4 10l5 5M4 10h9a6 6 0 0 1 6 6v3"/>',
    redo: '<path d="m15 5 5 5-5 5m5-5h-9a6 6 0 0 0-6 6v3"/>',
    bold: '<path d="M6 4h7a4 4 0 0 1 0 8H6zm0 8h8a4 4 0 0 1 0 8H6z"/>',
    italic: '<path d="M10 4h9M5 20h9M15 4 9 20"/>',
    underline: '<path d="M6 4v7a6 6 0 0 0 12 0V4M4 21h16"/>',
    strike: '<path d="M18 5c-1-1-3-2-6-2-4 0-6 2-6 4 0 3 3 4 6 5m-6 6c1 2 4 3 7 3 4 0 6-2 6-5 0-1-1-2-2-3M3 12h18"/>',
    ul: '<path d="M9 5h12M9 12h12M9 19h12M3 5h.01M3 12h.01M3 19h.01"/>',
    ol: '<path d="M10 5h11M10 12h11M10 19h11M3 3h1v5M3 8h2M3 13c3-2 4 1 1 3l-1 2h3"/>',
    task: '<rect x="3" y="4" width="7" height="7" rx="1"/><path d="m4 7 2 2 4-5M14 7h7M14 17h7"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
    indent: '<path d="M3 4h18M10 9h11M10 15h11M3 20h18m-18-11 3 3-3 3"/>',
    outdent: '<path d="M3 4h18M10 9h11M10 15h11M3 20h18M6 9l-3 3 3 3"/>',
    quote: '<path d="M3 12h6v7H3V9c0-3 2-5 5-5m6 8h6v7h-6V9c0-3 2-5 5-5"/>',
    hr: '<path d="M3 12h18"/>',
    table: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M11 3v18"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1.5"/><path d="m21 15-5-5L5 21"/>',
    link: '<path d="m10 13 4-4m-6 6-2 2a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0m2 3 2-2a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0" transform="translate(1 0)"/>',
    code: '<path d="m8 7-5 5 5 5m8-10 5 5-5 5m-3-14-2 18"/>',
    codeblock: '<rect x="2" y="3" width="20" height="18" rx="2"/><path d="m9 9-3 3 3 3m6-6 3 3-3 3"/>',
    clear: '<path d="m5 13 8-9a2 2 0 0 1 3 0l5 5a2 2 0 0 1 0 3l-8 9H9l-4-5a2 2 0 0 1 0-3zm4-4 9 8M13 21h9"/>',
    focus: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
  };

  function button(name, title, onClick, text) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.tool = name;
    b.title = title;
    b.setAttribute('aria-label', title);
    if (text) b.textContent = text;
    else b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + icons[name] + '</svg>';
    // 按工具列時保留文字選取，鍵盤使用 Tab 仍然可以操作。
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', onClick);
    return b;
  }

  function mount(editor, root, options) {
    const info = { root, options, editable: false };
    toolbars.set(editor, info);
    const run = (name, payload) => {
      if (info.editable) { editor.exec(name, payload); editor.focus(); update(editor); }
    };
    function group(label, items) {
      const g = document.createElement('div');
      g.className = 'format-group';
      g.setAttribute('role', 'group');
      g.setAttribute('aria-label', label);
      g.append(...items);
      root.append(g);
    }
    const cmd = (name, title, command = name, text) => button(name, title, () => run(command), text);
    group('復原', [cmd('undo', '復原 (Ctrl+Z)'), cmd('redo', '重做 (Ctrl+Y)')]);
    const heading = document.createElement('select');
    heading.id = 'format-heading';
    heading.setAttribute('aria-label', '段落樣式');
    for (const [value, label] of [[0, '一般段落'], [1, '標題 1'], [2, '標題 2'], [3, '標題 3'], [4, '標題 4']]) {
      const o = document.createElement('option');
      o.value = value; o.textContent = label; heading.append(o);
    }
    heading.onchange = () => run('heading', { level: Number(heading.value) });
    group('段落樣式', [heading]);
    group('文字格式', [
      cmd('bold', '粗體 (Ctrl+B)'), cmd('italic', '斜體 (Ctrl+I)'),
      cmd('underline', '底線 (Ctrl+U)', 'wizUnderline'), cmd('strike', '刪除線', 'strike'),
      cmd('red', '紅字粗體重點', 'wizRed', '紅字'),
      cmd('highlight', '螢光標記 (Ctrl+Shift+H)', 'wizHighlight', '螢光'),
      cmd('clear', '清除文字格式 (Ctrl+\\)', 'wizClear'),
    ]);
    group('清單與引言', [
      cmd('ul', '項目符號清單', 'bulletList'), cmd('ol', '編號清單', 'orderedList'),
      cmd('task', '待辦核取方塊', 'taskList'), cmd('outdent', '減少縮排'), cmd('indent', '增加縮排'),
      cmd('quote', '引言區塊', 'blockQuote'), cmd('hr', '分隔線'),
    ]);
    const imageInput = document.createElement('input');
    imageInput.type = 'file'; imageInput.accept = 'image/*'; imageInput.multiple = true; imageInput.hidden = true;
    let imageTarget;
    const bookmark = () => ({ note: options.noteId(), selection: editor.getSelection() });
    const restore = (target) => {
      if (!info.editable || target.note !== options.noteId()) return false;
      editor.setSelection(...target.selection);
      return true;
    };
    imageInput.onchange = async () => {
      const target = imageTarget;
      const files = [...imageInput.files]; imageInput.value = '';
      if (!target) return;
      try {
        for (const file of files) {
          const url = await options.saveImage(file, target.note);
          if (!restore(target)) return;
          run('addImage', { imageUrl: url, altText: file.name });
          target.selection = editor.getSelection();
        }
      } catch (e) { options.onError(e); }
    };
    group('插入', [
      button('table', '插入表格', async () => {
        const target = bookmark();
        const size = await options.tableDialog();
        if (size && restore(target)) {
          editor.setSelection(target.selection[1]);
          run('addTable', { ...size, data: [] });
        }
      }),
      button('image', '插入圖片（也可貼上或拖入）', () => { imageTarget = bookmark(); imageInput.click(); }),
      button('link', '插入連結', async () => {
        const target = bookmark();
        const link = await options.linkDialog(editor.getSelectedText());
        if (link && restore(target)) run('addLink', link);
      }),
      cmd('code', '行內程式碼'), cmd('codeblock', '程式碼區塊', 'codeBlock'),
    ]);
    const focus = button('focus', '專注編輯 (Esc 離開)', () => {
      const on = document.body.classList.toggle('focus-editor');
      focus.setAttribute('aria-pressed', String(on));
      editor.focus();
    });
    if (options.focus !== false) group('檢視', [focus]);
    root.append(imageInput);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.body.classList.contains('focus-editor') && options.canExitFocus()) {
        document.body.classList.remove('focus-editor'); focus.setAttribute('aria-pressed', 'false');
      }
    });
    update(editor);
    return {
      setEditable(editable) { info.editable = editable; update(editor); },
      resetFocus() { document.body.classList.remove('focus-editor'); focus.setAttribute('aria-pressed', 'false'); },
    };
  }

  function update(editor) {
    const info = toolbars.get(editor);
    const state = views.get(editor)?.state;
    if (!info || !state) return;
    for (const b of info.root.querySelectorAll('button, select')) b.disabled = !info.editable;
    const marks = { bold: 'strong', italic: 'emph', strike: 'strike', code: 'code', underline: 'u', red: 'span', highlight: 'mark' };
    for (const [tool, name] of Object.entries(marks)) {
      const b = info.root.querySelector('[data-tool="' + tool + '"]');
      const on = hasMark(state, name, tool === 'red' ? RED : tool === 'highlight' ? HIGHLIGHT : null);
      b.setAttribute('aria-pressed', String(on));
    }
    const ancestors = new Set();
    const { $from } = state.selection;
    for (let d = 0; d <= $from.depth; d++) ancestors.add($from.node(d).type.name);
    for (const [tool, name] of [['ul', 'bulletList'], ['ol', 'orderedList'], ['task', 'taskList'], ['quote', 'blockQuote'], ['codeblock', 'codeBlock']]) {
      const on = name === 'taskList' ? [...Array($from.depth + 1).keys()].some((d) => $from.node(d).type.name === 'listItem' && $from.node(d).attrs.task) : ancestors.has(name);
      info.root.querySelector('[data-tool="' + tool + '"]').setAttribute('aria-pressed', String(on));
    }
    info.root.querySelector('[data-tool="table"]').disabled = !info.editable || ancestors.has('table');
    info.root.querySelector('select').value = $from.parent.type.name === 'heading' ? $from.parent.attrs.level : 0;
    info.options.onCount(state.doc.textContent.replace(/\s/g, '').length);
  }

  return { plugin, htmlRenderer, mount };
})();
