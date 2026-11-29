// 共用 UI 小工具。刻意不引入任何框架：GitHub Pages 直接吃靜態檔，沒有 build step。

/**
 * 把值轉成要顯示的字串，並攔掉字面上的 "null" / "undefined"。
 *
 * 這是最後一道防線。上游任何一處漏了防呆（例如 `${a}${b}` 而 a、b 是 null），
 * 使用者看到的會是「nullnull」——在一份要交出去的監造表報上，那比空白糟得多。
 * 攔掉但同時在主控台留紀錄，這樣它仍然查得出來，只是不會被印出去。
 */
function displayText(v) {
  const s = String(v);
  if (!/null|undefined/.test(s)) return s;
  // \b 兩側的邊界確保只清掉獨立成詞的 null／undefined，
  // 「nullable」這種正常的字不會被動到。
  const cleaned = s.replace(/\b(?:null|undefined)+\b/g, '');
  if (cleaned !== s) console.warn('[ui] 攔下空值文字：', s);
  return cleaned;
}

/** 建立元素。children 可為字串、節點、或陣列。 */
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k === 'text') node.textContent = displayText(v);
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else if (v === true) node.setAttribute(k, '');
    else node.setAttribute(k, v);
  }
  for (const c of [].concat(children)) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(displayText(c)));
  }
  return node;
}

/**
 * 像 node.append()，但會跳過 null／undefined／false。
 *
 * 原生的 Node.append() 會把 null 轉成「字串 "null"」直接印在畫面上——
 * `wrap.append(a, cond ? b : null)` 這種很自然的寫法就會漏出來。
 * el() 的 children 早就有處理，但直接呼叫 .append() 的地方沒有，
 * 所以統一走這個。
 */
export function append(parent, ...children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    parent.append(c instanceof Node ? c : document.createTextNode(displayText(c)));
  }
  return parent;
}

let toastTimer = null;
export function toast(msg, ms = 2600) {
  const node = document.getElementById('toast');
  node.textContent = msg;
  node.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove('show'), ms);
}

/** 破壞性動作前的確認。body 可為字串或節點。 */
export function confirmDialog({ title, body = '', okLabel = '確定', danger = true }) {
  const dlg = document.getElementById('confirm-dialog');
  document.getElementById('confirm-title').textContent = title;
  const bodyNode = document.getElementById('confirm-body');
  bodyNode.replaceChildren(body instanceof Node ? body : el('p', { text: body, class: 'muted' }));
  const ok = document.getElementById('confirm-ok');
  ok.textContent = okLabel;
  ok.className = danger ? 'btn danger' : 'btn';
  dlg.returnValue = '';
  dlg.showModal();
  return new Promise((resolve) => {
    dlg.addEventListener('close', () => resolve(dlg.returnValue === 'ok'), { once: true });
  });
}

/** 取代 window.prompt()：同一套對話框外觀，Esc／返回手勢可取消。取消回傳 null。 */
export function promptDialog(title, value = '') {
  const dlg = document.getElementById('prompt-dialog');
  document.getElementById('prompt-title').textContent = title;
  const input = document.getElementById('prompt-input');
  input.value = value;
  dlg.returnValue = '';
  document.getElementById('prompt-cancel').onclick = () => dlg.close('cancel');
  dlg.showModal();
  input.focus();
  return new Promise((resolve) => {
    dlg.addEventListener('close', () => resolve(dlg.returnValue === 'ok' ? input.value : null), { once: true });
  });
}

// ---------- 搜尋 ----------

/** 查詢字串切成關鍵詞。空白或頓號分隔，全部都要命中（AND）。 */
export function parseQuery(q) {
  return (q || '').trim().split(/[\s、,，]+/).filter(Boolean).slice(0, 5);
}

export function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 把命中的關鍵詞包成 <mark>。回傳 DocumentFragment，
 * 不用 innerHTML——被搜尋的內容可能來自法規、也可能是使用者自己打的字，
 * 都不該有機會變成標記。
 */
export function highlight(text, words) {
  const frag = document.createDocumentFragment();
  const list = (words || []).filter(Boolean);
  if (!list.length) { frag.append(text); return frag; }

  const re = new RegExp(list.map(escapeRe).join('|'), 'g');
  let last = 0;
  for (const m of String(text).matchAll(re)) {
    if (m.index > last) frag.append(text.slice(last, m.index));
    const mark = document.createElement('mark');
    mark.textContent = m[0];
    frag.append(mark);
    last = m.index + m[0].length;
  }
  if (last < text.length) frag.append(text.slice(last));
  return frag;
}

// ---------- 日期時間 ----------

/** 本地時區的 YYYY-MM-DD。不能用 toISOString()，那是 UTC，跨日會錯一天。 */
export function today(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

export function fmtDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return `${dateStr}（${WEEKDAYS[d.getDay()]}）`;
}

export function fmtTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function fmtBytes(n) {
  if (!n) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(u.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  return `${(n / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${u[i]}`;
}

export function fmtDuration(sec) {
  if (!sec && sec !== 0) return '';
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// ---------- 表單 ----------

export function field(label, input, hint = '') {
  return el('label', { class: 'field' }, [
    el('span', { text: label }),
    input,
    hint ? el('div', { class: 'muted', text: hint, style: 'margin-top:4px' }) : null,
  ]);
}

export function input(attrs = {}) {
  return el('input', { type: 'text', ...attrs });
}

/**
 * 日期欄位。外面一定要再包一層 .datebox。
 *
 * iOS Safari 的 input[type=date] 是用內部的 shadow DOM 決定自己多寬的，
 * width、max-width、min-width 都壓不住它，「2026年8月14日」這種格式一長
 * 就會整個框凸出卡片外。與其跟它拗，不如讓它別參與版面計算：
 * 外框負責大小，input 絕對定位塞進去，它想多寬都影響不了任何人。
 */
export function dateField(label, node, hint = '') {
  return field(label, el('div', { class: 'datebox' }, [node]), hint);
}

export function textarea(attrs = {}) {
  return el('textarea', attrs);
}

/** 綁一組欄位到物件上，輸入即寫回（不自動存檔，由呼叫端決定何時存）。 */
export function bind(node, obj, key, onChange) {
  node.value = obj[key] ?? '';
  node.addEventListener('input', () => {
    obj[key] = node.value;
    onChange?.();
  });
  return node;
}

/** 存檔前先跑一次，避免 iOS 上使用者還在輸入法組字時值沒同步。 */
export function flushActiveInput() {
  const a = document.activeElement;
  if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) a.blur();
}

export function setTitle(text) {
  document.getElementById('title').textContent = text;
}

// ---------- 左上角的返回 ----------
//
// 返回是「往上一層」，不是 history.back()。存完一筆記錄會把「回到那天」推進歷史，
// history.back() 於是又把人送回剛剛在編輯的頁面——沒有人按返回是為了回到編輯畫面。
// 沒有自己點進去新增或編輯，就不該回得去。

let backTarget = '#/';

/**
 * 路由會依網址自動設好上一層，頁面自己更清楚時再覆寫（例如一筆記錄要回到它屬於的那一天）。
 * @param {string | (() => string)} target 給 function 的話是按下去的當下才算，
 *   頁面裡可以被改動的值（日期、分類）才不會用到舊的。
 */
export function setBack(target) {
  backTarget = target || '#/';
}

export function currentBack() {
  const t = typeof backTarget === 'function' ? backTarget() : backTarget;
  return t || '#/';
}

/** debounce，用在自動存檔。 */
export function debounce(fn, ms = 500) {
  let t = null;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}
