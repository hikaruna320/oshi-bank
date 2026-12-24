/* 推活存錢筒 - 周邊理智消費追蹤工具
 * 資料只存在這支手機的瀏覽器（localStorage），不會上傳。
 */
'use strict';

const KEY = 'oshibank.v1';
const KINDS = [['normal', '一般'], ['preorder', '預購'], ['blind', '盲抽'], ['lottery', '抽選'], ['event', '活動／咖啡廳']];
const KIND = Object.fromEntries(KINDS);
const MOTIVES = [['love', '是，真的喜歡']];
const MOTIVE = { love: '真的喜歡', unsure: '還在想', complete: '想補齊', both: '喜歡也想補齊' };
const LOVE_WORDS = ['', '普通', '有點喜歡', '喜歡', '很喜歡', '超級喜歡'];
const DEFAULT_TAGS = ['五夏', '咒術迴戰', '同人'];
const WHY_CHIPS = ['本命', '圖太好看', '新造型', '實用', '想補齊', '限定・限量', '紀念'];
const DEST_NOTE = {
  cool: d => `還沒決定要不要買。先等 ${d} 天，時間到再回來決定。`,
  wish: d => `現在不打算買，先記著，沒有要做決定的時間壓力。冷靜期一樣照算（${d} 天），之後預算夠了再買；去活動前也可以先列在這裡，到現場就能直接買。`,
  pre: () => '開始記帳前就已經下單的東西。只記錄、看得到，不扣預算。'
};
const RATE = [[1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5']];
const STATUS = { cooling: '冷靜中', wish: '願望清單', dropped: '已放棄', missed: '錯過了', ordered: '已下單', done: '已到貨', cancelled: '已取消', lost: '沒抽中' };
const OVER_TYPES = [['衝動', '衝動'], ['估價不準', '估價不準'], ['其他', '其他']];
const KIND_NOTE = {
  normal: '',
  preorder: '預購可以先下單、之後付款；下單時會檢查「到付款月為止的預算」夠不夠。',
  blind: '每一抽都算。先寫下最多抽幾次；抽不到想要的角色、改收指定角，要另外記一筆。',
  lottery: '要先申請、抽中才能買的商品（例如官方抽選販售）。送出申請就先鎖定金額，沒抽中再解除。',
  event: '聯名咖啡廳、展覽、活動現場。填門票＋餐點＋特典＋週邊的預估總額，現場在這個金額內自由花，回來再填實際金額。'
};

let S = null;
const UI = { tab: 'home', wantSeg: 'cooling', orderSeg: 'active', month: null, more: null, editReview: false, editFinal: false };
let ORD = null;

/* ---------- 小工具 ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => 'NT$' + Math.round(n).toLocaleString('en-US');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = n => String(n).padStart(2, '0');
const todayStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const monthOf = ds => ds.slice(0, 7);
function addMonths(m, k) {
  let [y, mo] = m.split('-').map(Number);
  mo += k; y += Math.floor((mo - 1) / 12); mo = ((mo - 1) % 12 + 12) % 12 + 1;
  return `${y}-${pad(mo)}`;
}
function monthDiff(a, b) { const [ay, am] = a.split('-').map(Number), [by, bm] = b.split('-').map(Number); return (by - ay) * 12 + (bm - am); }
const mLabel = m => `${Number(m.slice(5))} 月`;
const ymLabel = m => `${m.slice(0, 4)} 年 ${Number(m.slice(5))} 月`;
const dLabel = ds => ds ? `${Number(ds.slice(5, 7))}/${Number(ds.slice(8, 10))}` : '';
const span = (a, b) => a === b ? mLabel(a) : `${mLabel(a)}–${mLabel(b)}`;
function lastDay(m) { const [y, mo] = m.split('-').map(Number); return new Date(y, mo, 0).getDate(); }
function daysUntil(ds) { return Math.round((new Date(ds + 'T00:00:00') - new Date(todayStr() + 'T00:00:00')) / 864e5); }
const segHTML = (name, opts, sel, cls = '') =>
  `<div class="seg ${cls}" data-name="${name}">${opts.map(([v, l]) => `<button type="button" data-act="seg" data-v="${v}" class="${String(v) === String(sel) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
const segVal = (root, name) => { const b = root.querySelector(`.seg[data-name="${name}"] .on`); return b ? b.dataset.v : null; };
const X = '<button type="button" class="x" data-act="close" aria-label="關閉">✕</button>';

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2400);
}

/* ---------- 儲存 ---------- */
function defaultState(start, budget) {
  return {
    v: 1, createdAt: todayStr(),
    settings: {
      trialStart: start, trialMonths: 3,
      budget: [{ from: start, amount: budget }],
      horizon: [{ from: start, months: 4 }],
      coolNormal: 3, coolLong: 7, coolThreshold: 300, buffer: 15,
      tags: DEFAULT_TAGS.slice()
    },
    items: [], breaks: [], reviews: {}, final: null, log: [], lastBackup: null
  };
}
function migrate(d) {
  d.items ||= []; d.breaks ||= []; d.reviews ||= {}; d.log ||= []; if (d.final === undefined) d.final = null;
  d.settings.tags ||= DEFAULT_TAGS.slice();
  d.items.forEach(i => { if (!i.tags) i.tags = i.tag ? [i.tag] : []; if (i.buffer === undefined) i.buffer = d.settings.buffer; });
  return d;
}
function load() { try { const raw = localStorage.getItem(KEY); return raw ? migrate(JSON.parse(raw)) : null; } catch (e) { return null; } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('儲存失敗：' + e.message); } }

/* ---------- 設定與月份 ---------- */
function histAt(h, m) { let v = h[0]; for (const e of h) if (e.from <= m) v = e; return v; }
const budgetAt = m => histAt(S.settings.budget, m).amount;
const horizonAt = m => histAt(S.settings.horizon, m).months;
const beforeTrial = () => todayStr() < S.settings.trialStart + '-01';
function curMonth() { const t = monthOf(todayStr()); return t < S.settings.trialStart ? S.settings.trialStart : t; }
const clampM = m => m < S.settings.trialStart ? S.settings.trialStart : m;
const nextEffective = () => beforeTrial() ? S.settings.trialStart : addMonths(curMonth(), 1);
const trialLast = () => addMonths(S.settings.trialStart, S.settings.trialMonths - 1);
function setHist(key, from, obj) {
  const h = S.settings[key].filter(e => e.from < from);
  h.push(Object.assign({ from }, obj));
  S.settings[key] = h;
}
function canReview(m) {
  if (beforeTrial()) return false;
  const c = curMonth();
  return m < c || (m === c && new Date().getDate() >= lastDay(m) - 4);
}

/* ---------- 商品 ---------- */
const byId = id => S.items.find(i => i.id === id);
// 估價緩衝用記下當時的比例，之後改設定不影響已經記下的商品
const planOf = i => i.estimated ? Math.round(i.est * (1 + (i.buffer ?? S.settings.buffer) / 100)) : i.est;
const totalOf = i => (i.payments || []).reduce((a, p) => a + p.amount, 0);
const isActive = i => !i.preTrial && (i.status === 'ordered' || i.status === 'done');
const coolDaysFor = (kind, est) => (kind === 'preorder' || est >= S.settings.coolThreshold) ? S.settings.coolLong : S.settings.coolNormal;
function coolUntilFor(created, days, deadline) {
  let until = created + days * 864e5; const min = created + 864e5; let tight = false;
  if (deadline) {
    const dl = new Date(deadline + 'T23:59:59').getTime();
    if (dl < until) until = Math.max(dl, min);
    if (dl < min) tight = true;
  }
  return { until, tight };
}
function coolLeft(i) {
  const ms = i.coolUntil - Date.now();
  if (ms <= 0) return null;
  let d = Math.floor(ms / 864e5), h = Math.ceil((ms % 864e5) / 36e5);
  if (h === 24) { d++; h = 0; }
  return d ? (h ? `${d} 天 ${h} 小時` : `${d} 天`) : `${h} 小時`;
}

/* ---------- 預算計算 ----------
 * 以實際付款日記帳。已付款 → 付款月；未付款 → 鎖定（算在付款月，不能拿去買別的）。
 * 月底結餘為負 → 下個月歸零重新入帳，超支金額另外記。 */
function ledger() {
  const st = S.settings.trialStart, c = curMonth(), paidBy = {};
  for (const i of S.items) {
    if (!isActive(i)) continue;
    for (const p of i.payments || []) if (p.paid) { const m = clampM(monthOf(p.paidAt)); paidBy[m] = (paidBy[m] || 0) + p.amount; }
  }
  const rows = []; let bal = 0;
  for (let m = st; m <= c; m = addMonths(m, 1)) {
    const income = budgetAt(m), paid = paidBy[m] || 0, raw = bal + income - paid;
    rows.push({ m, start: bal, income, paid, raw, over: Math.max(0, -raw), end: Math.max(0, raw) });
    bal = Math.max(0, raw);
  }
  return { rows, cur: rows[rows.length - 1] };
}
function projection(extra = []) {
  const c = curMonth(), L = ledger(), row = L.cur;
  const base = row.start + row.income - row.paid;
  const due = {}; let locked = 0, extraLast = c;
  const add = (m, a) => { m = m < c ? c : m; due[m] = (due[m] || 0) + a; return m; };
  for (const i of S.items) {
    if (!isActive(i)) continue;
    for (const p of i.payments || []) if (!p.paid) { add(monthOf(p.due), p.amount); locked += p.amount; }
  }
  for (const e of extra) { const m = add(monthOf(e.due), e.amount); if (m > extraLast) extraLast = m; }
  let last = addMonths(c, 2);
  for (const m in due) if (m > last) last = m;
  const months = []; let cum = base, min = Infinity;
  for (let k = c; k <= last; k = addMonths(k, 1)) {
    if (k !== c) cum += budgetAt(k);
    cum -= (due[k] || 0);
    months.push({ m: k, bal: cum, due: due[k] || 0 });
    if (cum < min) min = cum;
  }
  // 每個月「可自由花用」＝那個月之後所有月份預計結餘的最小值（花掉之後，之後的付款仍然付得出來）
  let sufMin = Infinity;
  for (let j = months.length - 1; j >= 0; j--) { sufMin = Math.min(sufMin, months[j].bal); months[j].free = sufMin; }
  return { base, months, free: min, locked, extraLast, L };
}
function checkOrder(rows) {
  const c = curMonth(), maxM = addMonths(c, horizonAt(c) - 1);
  const far = rows.filter(r => monthOf(r.due) > maxM);
  const P = projection(rows.map(r => ({ due: r.due, amount: r.amount })));
  const money = P.free >= 0;
  return { ok: money && !far.length, money, far, maxM, P, c };
}
function checkHTML(ck, total) {
  if (ck.ok) {
    const free = fmt(Math.max(0, ck.P.free));
    if (ck.P.extraLast === ck.c) return `<div class="check ok">預算檢查通過 ✓<br>這筆會用掉本月預算 ${fmt(total)}，之後可自由花用：<b>${free}</b></div>`;
    return `<div class="check ok">預算檢查通過 ✓<br>這筆會鎖住 ${span(ck.c, ck.P.extraLast)}的預算共 ${fmt(total)}，這段期間可自由花用：<b>${free}</b></div>`;
  }
  const parts = [];
  if (!ck.money) {
    const short = -ck.P.free, per = budgetAt(ck.c) || 1;
    parts.push(`預算不夠，還差 ${fmt(short)}（大約要再存 ${Math.ceil(short / per)} 個月）`);
  }
  if (ck.far.length) parts.push(`付款月太遠：最遠只能到 ${ymLabel(ck.maxM)}`);
  return `<div class="check bad">${parts.join('<br>')}<br><span class="muted small">真的要買的話，在下面寫一句原因再按「確定下單」。</span></div>`;
}

/* ---------- 共用片段 ---------- */
function itemHead(i) {
  const ordered = i.status === 'ordered' || i.status === 'done';
  const amount = ordered && (i.payments || []).length ? totalOf(i) : planOf(i);
  return `<div class="row between"><b class="nm">${esc(i.name)}</b><span class="num">${fmt(amount)}</span></div>
    <div class="tags"><span class="tag ghost">${KIND[i.kind] || '一般'}</span>${(i.tags || []).map(t => `<span class="tag ghost">${esc(t)}</span>`).join('')}
    ${i.estimated && !ordered ? '<span class="tag ghost">含 ' + (i.buffer ?? S.settings.buffer) + '% 緩衝</span>' : ''}
    ${i.preTrial ? '<span class="tag ghost">記帳前</span>' : ''}
    ${i.lottery && i.won === null && i.status === 'ordered' ? '<span class="tag">抽選中</span>' : ''}</div>`;
}
const whyText = i => [...(i.whyTags || []), i.why].filter(Boolean).join('・');
const delLink = i => `<button class="link" data-act="del" data-id="${i.id}">刪除這筆紀錄</button>`;
function pageHead(title, back) {
  return `<div class="pagehead">${back ? `<button class="x" data-act="back" aria-label="返回">←</button>` : ''}<h2>${title}</h2></div>`;
}

/* ---------- 首頁 ---------- */
function vHome() {
  const c = curMonth(), P = projection(), row = P.L.cur;
  const free = Math.max(0, P.free), st = S.settings.trialStart, idx = monthDiff(st, c) + 1, n = S.settings.trialMonths;
  let progress = '';

  const reviewDue = (() => {
    for (let m = st; m <= c; m = addMonths(m, 1)) if (canReview(m) && !(S.reviews[m] && S.reviews[m].doneAt)) return m;
    return null;
  })();

  const waits = [];
  for (const i of S.items) if (isActive(i)) for (const p of i.payments) if (!p.paid) waits.push({ i, p });
  waits.sort((a, b) => a.p.due.localeCompare(b.p.due));
  const cooling = S.items.filter(i => i.status === 'cooling');
  const ready = cooling.filter(i => !coolLeft(i)).length;
  const coolSum = cooling.reduce((a, i) => a + planOf(i), 0);
  const pre = S.items.filter(i => i.preTrial && (i.status === 'ordered' || i.status === 'done'));

  return `
  <div class="top"><h1>推活存錢筒</h1>${ART.icon('spark', 20)}</div>
  <div class="sub">周邊理智消費追蹤工具</div>
  ${progress}
  <section class="hero">
    <div><div class="lbl">${mLabel(c)}・可自由花用</div><div class="big num">${fmt(free)}</div>
    ${P.free < 0 ? `<div class="note">已超出 ${fmt(-P.free)}，月底記一下原因就好</div>` : ''}</div>
    ${ART.pig({ face: P.free < 0 ? 'sigh' : 'smile', size: 104 })}
  </section>
  <div class="grid2">
    <div class="stat"><div class="lbl">本月已付款</div><div class="v num">${fmt(row.paid)}</div></div>
    <div class="stat lemon"><div class="lbl">已鎖定 ${ART.icon('lock', 14)}</div><div class="v num">${fmt(P.locked)}</div></div>
  </div>
  ${reviewDue ? `<div class="card lemon row between"><span>${ART.icon('calendar', 20)} ${mLabel(reviewDue)}的月底檢查可以做了</span><button class="btn small" data-act="go" data-tab="review" data-month="${reviewDue}">去檢查</button></div>` : ''}
  ${waits.length ? `<h3>等待中</h3><div class="card plain">${waits.slice(0, 6).map(({ i, p }) => {
      const d = daysUntil(p.due);
      return `<div class="wait">${ART.icon('calendar', 20)}<div><div>${esc(i.name)}</div><div class="d">${dLabel(p.due)} 付款・${d > 0 ? `還有 ${d} 天` : d === 0 ? '今天' : '已到付款日，記得更新'}</div></div><b class="num">${fmt(p.amount)}</b></div>`;
    }).join('')}</div>` : ''}
  ${cooling.length ? `<h3>冷靜中</h3><div class="card row between" data-act="go" data-tab="want" data-seg="cooling" role="button" tabindex="0">
      <span class="row">${ART.icon('hourglass', 22)}<span>${cooling.length} 件${ready ? `，<b>${ready} 件可以決定了</b>` : ''}</span></span><span>›</span></div>
      ${coolSum > free ? `<div class="check bad">冷靜中的全部買下來合計 ${fmt(coolSum)}，會超出 ${fmt(coolSum - free)}</div>` : ''}` : ''}
  <h3>接下來可自由花用 <span class="muted small">（這段期間都不買的話）</span></h3>
  <div class="grid3 months num">${P.months.slice(0, 3).map(x => `<div><div class="m">${mLabel(x.m)}</div><div class="v">${fmt(Math.max(0, x.free))}</div></div>`).join('')}</div>
  ${P.locked ? `<p class="muted small">已鎖定的金額會在付款月扣掉，所以存下來的錢要留著付款。</p>` : ''}
  ${pre.length ? `<p class="muted small" style="margin-top:14px">開始記帳前的訂單 ${pre.length} 筆，共 ${fmt(pre.reduce((a, i) => a + totalOf(i), 0))}（不扣預算）</p>` : ''}
  `;
}

/* ---------- 想買 ---------- */
function coolCard(i) {
  const left = coolLeft(i);
  const passed = i.deadline && daysUntil(i.deadline) < 0;
  return `<article class="it">${itemHead(i)}
    ${whyText(i) ? `<p class="why">${esc(whyText(i))}</p>` : ''}
    <div class="meta muted">${MOTIVE[i.motive] || ''}・喜歡度 ${i.love}/5${i.deadline ? `・截止 ${dLabel(i.deadline)}${passed ? '（已過）' : ''}` : ''}${i.kind === 'blind' ? `・最多 ${i.draws} 抽` : ''}</div>
    ${i.tight ? `<div class="check bad small">截止前不到 24 小時。依規則，只能買事先就在願望清單上的東西。</div>` : ''}
    ${left ? `<div class="row cool">${ART.icon('hourglass', 20)}<span>冷靜期還要 <b>${left}</b></span></div>`
      : `<div class="row cool ready">${ART.icon('spark', 20)}<b>冷靜期結束了，還想買嗎？</b></div>`}
    <div class="actions">
      ${left ? '' : `<button class="btn small" data-act="order" data-id="${i.id}">還是想買</button>`}
      <button class="btn ghost small" data-act="toWish" data-id="${i.id}">放進願望清單</button>
      <button class="btn ghost small" data-act="drop" data-id="${i.id}">不想要了</button>
    </div>
    <div class="row between">${left ? `<button class="link" data-act="early" data-id="${i.id}">我還是買了…</button>` : '<span></span>'}${delLink(i)}</div>
  </article>`;
}
function wishCard(i, free) {
  const c = curMonth(), plan = planOf(i);
  const locked = i.wishEarliest && i.wishEarliest > c;
  const passed = i.deadline && daysUntil(i.deadline) < 0;
  const pct = plan > 0 ? Math.min(100, Math.round(free / plan * 100)) : 100;
  const left = i.coolUntil ? coolLeft(i) : null;
  return `<article class="it">${itemHead(i)}
    ${whyText(i) ? `<p class="why">${esc(whyText(i))}</p>` : ''}
    <div class="meta muted">放進清單 ${dLabel(i.wishSince)}${i.deadline ? `・截止 ${dLabel(i.deadline)}${passed ? '（已過，月底記一下感受）' : ''}` : ''}</div>
    ${locked ? `<div class="check small">臨時追加的商品，最快 ${ymLabel(i.wishEarliest)} 再評估。</div>`
      : `<div class="bar"><span style="width:${pct}%"></span></div>
         <div class="muted small" style="margin-top:4px">${free >= plan ? '目前的預算夠了' : `目前可自由花用 ${fmt(free)}，還差 ${fmt(plan - free)}`}${i.kind === 'preorder' ? '（預購可以用到付款月的預算）' : ''}</div>`}
    ${left && !locked ? `<div class="row cool">${ART.icon('hourglass', 20)}<span>冷靜期還要 <b>${left}</b>，之後才能下單</span></div>` : ''}
    <div class="actions">
      ${locked || passed || left ? '' : `<button class="btn small" data-act="order" data-id="${i.id}">準備下單</button>`}
      <button class="btn ghost small" data-act="drop" data-id="${i.id}">移除</button>
    </div>
    <div class="row between">${locked ? `<button class="link" data-act="addonBuy" data-id="${i.id}">我還是買了…</button>` : left && !passed ? `<button class="link" data-act="early" data-id="${i.id}">我還是買了…</button>` : '<span></span>'}${delLink(i)}</div>
  </article>`;
}
function vWant() {
  const cooling = S.items.filter(i => i.status === 'cooling').sort((a, b) => a.coolUntil - b.coolUntil);
  const wish = S.items.filter(i => i.status === 'wish');
  const gone = S.items.filter(i => i.status === 'dropped' || i.status === 'missed').reverse();
  const free = Math.max(0, projection().free);
  const seg = UI.wantSeg;
  let body = '';
  if (seg === 'cooling') {
    const ready = cooling.filter(i => !coolLeft(i)).length;
    const readyBox = ready ? `${ART.scene('coolReady')}<p style="text-align:center;margin-top:-4px"><b>有 ${ready} 件冷靜期結束了</b><br><span class="muted small">想清楚了嗎？還想買、先放清單，或放棄都可以。</span></p>` : '';
    body = cooling.length ? readyBox + cooling.map(coolCard).join('') :
      `<div class="empty">${ART.scene('coolEmpty')}<p>現在沒有在冷靜中的東西。</p><p class="small">看到想買的，先按「＋ 想買」記下來。</p></div>`;
  } else if (seg === 'wish') {
    body = wish.length ? wish.map(i => wishCard(i, free)).join('') :
      `<div class="empty">${ART.scene('wishEmpty')}<p>願望清單是空的。</p><p class="small">預算不夠或臨時想追加的，會先放在這裡。</p></div>`;
  } else {
    body = gone.length ? gone.map(i => `<article class="it">${itemHead(i)}<div class="meta muted">${STATUS[i.status]}${i.droppedAt ? '・' + dLabel(i.droppedAt) : ''}${i.missedFeeling ? `・錯過的感受 ${i.missedFeeling}/5` : ''}${i.dropReason ? '・' + esc(i.dropReason) : ''}</div><div class="row between"><span></span>${delLink(i)}</div></article>`).join('') :
      `<div class="empty">${ART.scene('goneEmpty')}<p>還沒有放棄的東西。</p><p class="small">冷靜下來覺得不需要的，會收在這裡。放棄也是一種選擇。</p></div>`;
  }
  return `${pageHead('想買')}
    ${segHTML('wantSeg', [['cooling', `冷靜中 ${cooling.length}`], ['wish', `願望清單 ${wish.length}`], ['gone', `已放棄 ${gone.length}`]], seg, 'tabs2')}
    ${body}`;
}

/* ---------- 訂單 ---------- */
function orderCard(i) {
  const pays = (i.payments || []).map((p, k) => `<div class="payline">
      <span>${i.payments.length > 1 ? `第 ${k + 1} 筆・` : ''}${dLabel(p.paid ? p.paidAt : p.due)}${p.paid ? ' 已付' : ' 付款'}</span>
      <span class="num">${fmt(p.amount)}</span>
      ${p.paid ? `<button class="tag mint" data-act="pay" data-id="${i.id}" data-pid="${p.id}">已付 ✓</button>`
        : `<button class="btn small lemon" data-act="pay" data-id="${i.id}" data-pid="${p.id}">記錄付款</button>`}
    </div>`).join('');
  const lotteryPending = i.lottery && i.won === null && i.status === 'ordered';
  return `<article class="it">${itemHead(i)}
    <div class="meta muted">下單 ${dLabel(i.orderedAt)}${i.status === 'done' ? `・到貨 ${dLabel(i.arrivedAt)}` : ''}</div>
    <div class="pays">${pays}</div>
    ${i.status === 'done' ? `<div class="check ok">滿意度 <b>${i.satisfaction || '-'}/5</b>${i.satNote ? `・${esc(i.satNote)}` : ''}</div>` : ''}
    <div class="actions">
      ${lotteryPending ? `<button class="btn small" data-act="won" data-id="${i.id}">抽中了</button><button class="btn ghost small" data-act="lost" data-id="${i.id}">沒抽中</button>` : ''}
      ${i.status === 'ordered' && !lotteryPending ? `<button class="btn small" data-act="arrive" data-id="${i.id}">到貨了</button>` : ''}
      ${i.status === 'done' ? `<button class="btn ghost small" data-act="arrive" data-id="${i.id}">修改滿意度</button>` : ''}
      ${i.status === 'ordered' ? `<button class="btn ghost small" data-act="cancel" data-id="${i.id}">取消訂單</button>` : ''}
    </div>
    <div class="row between"><span></span>${delLink(i)}</div>
  </article>`;
}
function vOrders() {
  const seg = UI.orderSeg;
  const active = S.items.filter(i => !i.preTrial && i.status === 'ordered');
  const done = S.items.filter(i => !i.preTrial && i.status === 'done');
  const closed = S.items.filter(i => i.status === 'cancelled' || i.status === 'lost');
  const pre = S.items.filter(i => i.preTrial && (i.status === 'ordered' || i.status === 'done'));
  let body = '';
  if (seg === 'active') {
    body = active.length ? active.map(orderCard).join('') :
      `<div class="empty">${ART.scene('orderEmpty')}<p>目前沒有進行中的訂單。</p></div>`;
    if (pre.length) body += `<h3>開始記帳前的訂單 <span class="muted small">（不扣預算）</span></h3>${pre.map(orderCard).join('')}`;
  } else if (seg === 'done') {
    body = done.length ? done.slice().reverse().map(orderCard).join('') : `<div class="empty">${ART.scene('doneEmpty')}<p>還沒有到貨的商品。</p><p class="small">收到寶物時，記得回來按「到貨了」評分。</p></div>`;
  } else {
    body = closed.length ? closed.slice().reverse().map(i => `<article class="it">${itemHead(i)}<div class="meta muted">${STATUS[i.status]}</div><div class="row between"><span></span>${delLink(i)}</div></article>`).join('') : `<div class="empty">${ART.scene('closedEmpty')}<p>沒有取消或沒抽中的訂單。</p><p class="small">一切順順利利。</p></div>`;
  }
  return `${pageHead('訂單')}
    ${segHTML('orderSeg', [['active', `進行中 ${active.length}`], ['done', `已到貨 ${done.length}`], ['closed', `取消・沒中 ${closed.length}`]], seg, 'tabs2')}
    ${body}`;
}

/* ---------- 月底檢查 ---------- */
function vReview() {
  if (UI.month === 'final') return vFinal();
  if (UI.month) return vMonth(UI.month);
  const st = S.settings.trialStart, c = curMonth(), all = [];
  for (let m = c; m >= st; m = addMonths(m, -1)) all.push(m);   // 最新的月份排最上面
  const years = [...new Set(all.map(m => m.slice(0, 4)))];
  const year = years.includes(UI.reviewYear) ? UI.reviewYear : years[0];
  const list = all.filter(m => m.slice(0, 4) === year);
  const yearSeg = years.length > 1 ? segHTML('reviewYear', years.map(y => [y, `${y} 年`]), year, 'tabs2') : '';
  const rowsByM = Object.fromEntries(ledger().rows.map(r => [r.m, r]));
  return `${pageHead('月底檢查')}
    <p class="muted small">每月底檢查一次就好，大約 10 分鐘。平常不用每天檢討自己。</p>
    ${yearSeg}
    <div class="menu">${list.map(m => {
      const done = S.reviews[m] && S.reviews[m].doneAt, row = rowsByM[m];
      return `<button data-act="month" data-m="${m}">${ART.icon('calendar', 22)}<span class="grow">${ymLabel(m)}${done ? ' <span class="tag mint">已檢查</span>' : ''}<span class="d">${spendComment(row)}</span></span>
        <span class="amt"><span class="d">本月花費</span><span class="num">${fmt(row.paid)}</span></span></button>`;
    }).join('')}</div>`;
}
function finalAvailable() {
  const lastT = trialLast(), c = curMonth();
  return !beforeTrial() && (c > lastT || (c === lastT && canReview(c)));
}
// 依當月花費比例給一句稱讚或鼓勵（比例＝實際付款 ÷ 當月可用額度）
function spendComment(row) {
  const avail = row.start + row.income;
  if (row.raw < 0) return '超出一點也沒關係，記下原因，下個月重新來過。';
  if (row.paid === 0) return '一塊錢都沒花，存錢筒吃得飽飽的！';
  if (row.raw === 0) return '剛好用完，下個月又是新的開始。';
  if (row.paid / avail > 0.5) return '快到上限了，剩下的就留給下個月吧。';
  return '花了一點，還在掌握之中，很穩。';
}
function monthData(m) {
  const L = ledger(), row = L.rows.find(r => r.m === m);
  const inM = ds => ds && clampM(monthOf(ds)) === m;
  const newCommit = S.items.filter(i => !i.preTrial && inM(i.orderedAt) && !['cancelled', 'lost'].includes(i.status)).reduce((a, i) => a + totalOf(i), 0);
  const arrived = S.items.filter(i => !i.preTrial && i.arrivedAt && monthOf(i.arrivedAt) === m);
  const brks = S.breaks.filter(b => b.month === m);
  return { row, newCommit, arrived, brks };
}
function vMonth(m) {
  const c = curMonth(), D = monthData(m), row = D.row, R = S.reviews[m] || {};
  const can = canReview(m);
  const stats = `<div class="card plain"><div class="kv num">
      <span>上月結餘＋本月入帳</span><span class="v">${fmt(row.start + row.income)}</span>
      <span>本月實際付款</span><span class="v">${fmt(row.paid)}</span>
      <span>本月新增承諾（下單總額）</span><span class="v">${fmt(D.newCommit)}</span>
      <span>${m === c ? '目前結餘' : '月底結餘'}</span><span class="v">${row.raw < 0 ? '超支 ' + fmt(-row.raw) : fmt(row.raw)}</span>
      ${m === c ? (() => { const P = projection(); return `<span>已鎖定（未來要付）</span><span class="v">${fmt(P.locked)}</span>${P.free < 0 ? `<span>預計付款時會不夠</span><span class="v">${fmt(-P.free)}</span>` : ''}`; })() : ''}
    </div><p class="muted small" style="margin-bottom:0">${spendComment(row)}</p></div>`;
  let brks = D.brks.length ? `<h3>破例紀錄</h3>${D.brks.map(b => `<div class="card warn small"><b>${b.types.join('、')}</b>・${esc(b.name)}${b.amount ? `・超出 ${fmt(b.amount)}` : ''}<br>${esc(b.reason)}</div>`).join('')}` : '';
  // 最近三個月裡有兩個月以上超支，溫和提醒可以找專業的人聊聊
  const recent = [addMonths(m, -2), addMonths(m, -1), m];
  const overCnt = ledger().rows.filter(r => recent.includes(r.m) && (r.over > 0 || S.breaks.some(b => b.month === r.m && b.types.includes('超出預算')))).length;
  if (overCnt >= 2) brks += helpCard();

  if (!can) {
    return `${pageHead(ymLabel(m), true)}${stats}${brks}
      <div class="empty">${ART.scene('notYet')}<p>平常不用每天檢討自己。</p></div>`;
  }
  if (R.doneAt && !UI.editReview) {
    return `${pageHead(ymLabel(m), true)}${stats}${brks}
      <div class="card"><div class="kv">
        <span>找商品的頻率</span><span class="v">${R.freq}/5</span>
        <span>儲蓄與投資</span><span class="v">${esc(R.savings)}</span>
        ${R.overType ? `<span>超支原因</span><span class="v">${esc(R.overType)}</span>` : ''}
      </div>${R.overReason ? `<p class="small">${esc(R.overReason)}</p>` : ''}${R.note ? `<p>「${esc(R.note)}」</p>` : ''}
      <p class="muted small">完成於 ${dLabel(R.doneAt)}</p></div>
      <button class="btn ghost block" data-act="editReview">重新填寫</button>`;
  }
  const needRate = D.arrived.filter(i => !i.satisfaction);
  const wishes = S.items.filter(i => i.status === 'wish');
  const passed = wishes.filter(i => i.deadline && daysUntil(i.deadline) < 0);
  const keep = wishes.filter(i => !(i.deadline && daysUntil(i.deadline) < 0));
  return `${pageHead(ymLabel(m), true)}${stats}${brks}
    <div id="rv">
    ${row.over > 0 ? `<h3>這個月超支了 ${fmt(row.over)}</h3><p class="muted small">記一下原因就好，下個月結餘歸零、恢復原本的規則。</p>
      ${segHTML('overType', OVER_TYPES, R.overType)}<textarea id="rv-over" rows="2" placeholder="當時的狀況">${esc(R.overReason || '')}</textarea>` : ''}
    ${D.arrived.length ? `<h3>這個月到貨的商品</h3>${D.arrived.map(i => `<div class="card"><b>${esc(i.name)}</b>${i.satisfaction ? `<div class="small">滿意度 ${i.satisfaction}/5</div>` : `<div class="small muted">滿意嗎？（1 不太滿意 … 5 非常滿意）</div>${segHTML('arr-' + i.id, RATE, null, 'rate')}`}</div>`).join('')}` : ''}
    ${needRate.length ? '' : ''}
    ${wishes.length ? `<h3>整理願望清單</h3>
      ${passed.map(i => `<div class="card lemon"><b>${esc(i.name)}</b> <span class="small muted">已過截止日</span><div class="small">錯過了，感受如何？（1 很遺憾 … 5 完全可以接受）</div>${segHTML('miss-' + i.id, RATE, null, 'rate')}</div>`).join('')}
      ${keep.map(i => `<div class="card"><b>${esc(i.name)}</b> <span class="num small muted">${fmt(planOf(i))}</span>${segHTML('keep-' + i.id, [['keep', '還想要'], ['drop', '移除']], 'keep')}</div>`).join('')}` : ''}
    <h3>這個月找商品的頻率</h3>${segHTML('freq', RATE, R.freq, 'rate')}<div class="scale"><span>幾乎沒找</span><span>一直在找</span></div>
    <h3>儲蓄與投資有照計畫嗎？</h3>${segHTML('savings', [['照計畫', '照計畫'], ['差一點', '差一點'], ['沒有', '沒有']], R.savings)}
    <h3>一句話心得</h3><textarea id="rv-note" rows="2" placeholder="這個月的收藏心情">${esc(R.note || '')}</textarea>
    <div id="rv-err" class="err"></div>
    <button class="btn lemon block" data-act="saveReview" data-m="${m}">完成，並備份資料</button>
    </div>`;
}

/* ---------- 三個月回顧 ---------- */
function trialStats() {
  const st = S.settings.trialStart, lastT = trialLast();
  const inT = m => m >= st && m <= lastT;
  const L = ledger(), rows = L.rows.filter(r => r.m <= lastT);
  const breaks = S.breaks.filter(b => inT(b.month));
  const byType = {}; breaks.forEach(b => b.types.forEach(t => { byType[t] = (byType[t] || 0) + 1; }));
  const ordered = S.items.filter(i => !i.preTrial && i.orderedAt && inT(clampM(monthOf(i.orderedAt))) && !['cancelled', 'lost'].includes(i.status));
  const committed = ordered.reduce((a, i) => a + totalOf(i), 0);
  let later = 0;
  ordered.forEach(i => i.payments.forEach(p => { const m = p.paid ? clampM(monthOf(p.paidAt)) : monthOf(p.due); if (m > lastT) later += p.amount; }));
  const rated = S.items.filter(i => !i.preTrial && i.satisfaction);
  const avgSat = rated.length ? rated.reduce((a, i) => a + i.satisfaction, 0) / rated.length : null;
  const dropped = S.items.filter(i => i.status === 'dropped').length;
  const missed = S.items.filter(i => i.status === 'missed');
  const avgMiss = missed.length ? missed.reduce((a, i) => a + (i.missedFeeling || 0), 0) / missed.length : null;
  const tagSum = {}; ordered.forEach(i => (i.tags || []).forEach(t => { tagSum[t] = (tagSum[t] || 0) + totalOf(i); }));
  const created = S.items.filter(i => !i.preTrial && inT(clampM(todayStr(new Date(i.createdAt)).slice(0, 7))));
  const ideas = created.length;
  const reasons = {}; created.forEach(i => (i.whyTags || []).forEach(w => { reasons[w] = (reasons[w] || 0) + 1; }));
  const months = []; for (let m = st; m <= lastT; m = addMonths(m, 1)) months.push(m);
  const overMonths = rows.filter(r => r.over > 0 || breaks.some(b => b.month === r.m && b.types.some(t => t === '超出預算' || t === '付款月太遠'))).length;
  return { rows, breaks, byType, committed, later, rated, avgSat, dropped, missed, avgMiss, tagSum, ideas, reasons, months, overMonths };
}
const SIGNALS = [
  ['over2', '3 個月中有 2 個月以上超支'],
  ['cantStop', '超支原因多次是「明知道不該買但停不下來」'],
  ['credit', '使用刷卡分期、循環利息，或動用儲蓄／投資的錢'],
  ['hide', '會隱瞞購買、刻意不記錄'],
  ['anxiety', '買不到或沒買時，焦慮影響到睡眠或工作']
];
function vFinal() {
  const T = trialStats(), F = S.final || {}, st = S.settings.trialStart, lastT = trialLast(), c = curMonth();
  const avail = finalAvailable();
  const stats = `
    <h3>每個月的狀況</h3>
    <div class="card plain"><div class="kv num">${T.months.map(m => {
      const r = T.rows.find(x => x.m === m), rv = S.reviews[m] || {};
      return r ? `<span>${mLabel(m)}・預算 ${fmt(budgetAt(m))}</span><span class="v">付 ${fmt(r.paid)}${r.over ? `・超支 ${fmt(r.over)}` : ''}${rv.freq ? `・找商品 ${rv.freq}/5` : ''}</span>` : `<span>${mLabel(m)}</span><span class="v muted">還沒到</span>`;
    }).join('')}</div></div>
    <div class="card"><div class="kv num">
      <span>遵守預算的月份</span><span class="v">${T.rows.length - T.overMonths} / ${T.rows.length}</span>
      <span>記下的「想買」</span><span class="v">${T.ideas} 件</span>
      <span>最常見的原因</span><span class="v">${Object.keys(T.reasons).length ? Object.entries(T.reasons).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${v}`).join('、') : '-'}</span>
      <span>試行期間下單總額</span><span class="v">${fmt(T.committed)}</span>
      <span>其中試行結束後才付款</span><span class="v">${fmt(T.later)}</span>
      <span>到貨平均滿意度</span><span class="v">${T.avgSat ? T.avgSat.toFixed(1) + ' / 5' : '-'}</span>
      <span>放棄的商品</span><span class="v">${T.dropped} 件</span>
      <span>錯過的商品・平均感受</span><span class="v">${T.missed.length} 件${T.avgMiss ? '・' + T.avgMiss.toFixed(1) + '/5' : ''}</span>
      <span>各標籤花費</span><span class="v">${Object.keys(T.tagSum).length ? Object.entries(T.tagSum).map(([k, v]) => `${esc(k)} ${fmt(v)}`).join('<br>') : '-'}</span>
      <span>破例紀錄</span><span class="v">${T.breaks.length ? Object.entries(T.byType).map(([k, v]) => `${k} ${v}`).join('、') : '0'}</span>
      <span>設定調整次數</span><span class="v">${S.log.length}</span>
    </div>${S.log.length ? `<ul class="loglist">${S.log.map(l => `<li>${dLabel(l.at)} ${esc(l.field)}：${esc(l.from)} → ${esc(l.to)}（${esc(l.reason)}）</li>`).join('')}</ul>` : ''}</div>`;
  if (!avail) {
    return `${pageHead('三個月回顧', true)}<div class="empty">${ART.scene('notYet')}<p>${ymLabel(lastT)}底（${Number(lastT.slice(5))}/${lastDay(lastT) - 4} 之後）開放。</p><p class="small">下面是目前為止的數據。</p></div>${stats}`;
  }
  const autoOver = T.overMonths >= 2;
  if (F.doneAt && !UI.editFinal) {
    const sig = SIGNALS.filter(([k]) => (F.signals || {})[k]).length;
    return `${pageHead('三個月回顧', true)}${ART.scene('finalDone')}${stats}
      <div class="card">${FINAL_Q.map(([k, q]) => `<p><b>${q}</b><br>${esc((F.q || {})[k] || '-')}${(F.n || {})[k] ? `・${esc(F.n[k])}` : ''}</p>`).join('')}
      <p><b>接下來</b><br>${esc(F.next || '-')}</p></div>
      ${sig >= 2 ? helpCard() : ''}
      <button class="btn ghost block" data-act="editFinal">重新填寫</button>`;
  }
  return `${pageHead('三個月回顧', true)}${stats}
    <div id="fv">
    ${FINAL_Q.map(([k, q, opts]) => `<h3>${q}</h3>${segHTML('q-' + k, opts.map(o => [o, o]), (F.q || {})[k])}<input id="n-${k}" placeholder="補充（選填）" value="${esc((F.n || {})[k] || '')}" style="margin-top:8px">`).join('')}
    <h3>有沒有以下狀況？</h3><p class="muted small">符合任兩項，建議找身心科或臨床心理師聊聊。</p>
    ${SIGNALS.map(([k, t]) => `<label class="chk"><input type="checkbox" id="s-${k}" ${(k === 'over2' && autoOver) || (F.signals || {})[k] ? 'checked' : ''} ${k === 'over2' ? 'disabled' : ''}>${t}${k === 'over2' ? '（自動判斷）' : ''}</label>`).join('')}
    <h3>接下來要怎麼做？</h3>${segHTML('next', [['繼續照這套規則', '繼續照這套規則'], ['調整規則再試', '調整規則再試'], ['尋求專業協助', '尋求專業協助']], F.next)}
    <div id="fv-err" class="err"></div>
    <button class="btn lemon block" data-act="saveFinal">完成三個月回顧</button></div>`;
}
const FINAL_Q = [
  ['budget', '是否遵守每月預算？', ['大多有', '一半一半', '常常沒有']],
  ['search', '是否仍然頻繁想找商品？', ['變少了', '差不多', '變多了']],
  ['miss', '沒買到喜歡的商品，能接受嗎？', ['可以', '有點難', '很難']],
  ['sat', '買到的商品真的讓自己滿意嗎？', ['大多滿意', '一半一半', '不太滿意']],
  ['save', '有影響原本的儲蓄與投資嗎？', ['沒有', '有一點', '有']]
];
function helpCard() {
  return `<div class="card warn"><b>可以找人一起看看</b>
    <p class="small">這不是失敗。只靠預算管理有時候不夠，找身心科或臨床心理師聊聊，可以更了解自己為什麼停不下來。</p>
    <p class="small">想先找人說說話：衛福部安心專線 <b>1925</b>（24 小時、免付費）。</p></div>`;
}

/* ---------- 更多 ---------- */
function vMore() {
  if (UI.more === 'rules') return vRules();
  if (UI.more === 'final') return vFinal();
  if (UI.more === 'settings') return vSettings();
  if (UI.more === 'backup') return vBackup();
  return `${pageHead('更多')}<div class="menu">
    <button data-act="more" data-v="rules">${ART.icon('book', 22)}<span>規則<span class="d">忘記時隨時查</span></span></button>
    <button data-act="more" data-v="settings">${ART.icon('gear', 22)}<span>設定<span class="d">預算、冷靜期、標籤</span></span></button>
    <button data-act="more" data-v="backup">${ART.icon('backup', 22)}<span>備份<span class="d">${S.lastBackup ? `上次備份 ${dLabel(S.lastBackup)}` : '還沒有備份過'}・匯出／還原</span></span></button>
  </div>
  <p class="muted small" style="text-align:center;margin-top:24px">推活存錢筒・資料只存在這支手機裡</p>`;
}
function vRules() {
  const s = S.settings, c = curMonth();
  const sec = (icon, title, tone, items) => `<section class="card rule ${tone}"><h3>${ART.icon(icon, 24)}${title}</h3><ol>${items.map(t => `<li>${t}</li>`).join('')}</ol></section>`;
  return `${pageHead('規則', true)}
  <p class="muted small" style="text-align:center">了解自己的消費習慣、練習克制。<br>不追求零犯錯，也不讓收藏變成另一份工作。</p>
  <div class="rules">
  ${sec('coin', '預算', 'lemon', [
    `每月預算 <b>${fmt(budgetAt(c))}</b>，每月 1 日入帳。`,
    '沒用完的額度<b>累積</b>到下個月。',
    '預算可以調整，<b>下個月 1 日生效</b>，要寫一句原因。',
    '所有花在推活周邊上的錢都算（官方、同人、展覽門票）。'])}
  ${sec('calendar', '記帳方式', '', [
    '<b>以實際付款日記帳</b>。訂金、尾款、二補運費各自依付款日記。',
    '付款日＝錢離開你手上的那天（刷卡日、轉帳日、付給代購的日子），不是信用卡帳單繳費日。<b>信用卡分期以刷卡日全額計算</b>。',
    `金額＝實際付出的總額（商品＋運費＋代購費＋手續費＋關稅）。還不確定時先用估價＋${s.buffer}%。`,
    '已下單、還沒付款的金額會被<b>鎖定</b>，不能拿去買別的。',
    '取消或退款：已付的退回原付款月，沒付的解除鎖定。',
    '轉賣收入不加回預算。'])}
  ${sec('lock', '預購', 'lemon', [
    '預購可以先下單，下單時可以把<b>到付款月為止</b>每個月的預算算進來，只要每筆付款到期時都付得出來。',
    `付款月最遠：含本月在內 <b>${horizonAt(c)} 個月</b>以內。`,
    '下單前會顯示這筆會鎖住哪幾個月、還剩多少可以自由花用。',
    '鎖定期間超支，照樣記原因；預購的付款仍然要付。'])}
  ${sec('bag', '特殊購買', '', [
    '盲抽／一番賞／扭蛋：每一抽都算，抽之前寫下最多抽幾次；收指定角算新的一筆。',
    '抽選：送出申請就先鎖定，沒中再解除。',
    '聯名咖啡廳／展覽：預約時先記一筆預估總額並走冷靜期，現場在這個金額內自由花。',
    '活動場販：事先列清單和金額上限；現場第一次看到的先放進願望清單。'])}
  ${sec('hourglass', '購買前', 'lemon', [
    '先記下：名稱、總價、為什麼想買、喜歡度、截止日，最後確認「是真的喜歡」。',
    `冷靜期：一般 <b>${s.coolNormal} 天</b>；NT$${s.coolThreshold} 以上或預購 <b>${s.coolLong} 天</b>。截止日比較早就至少等 24 小時；連 24 小時都不能等的，只能買事先在願望清單上的。`,
    '直接放進願望清單的，冷靜期一樣照算。',
    '冷靜期結束後還想買、預算也夠，就下單；不然放進願望清單或放棄。',
    '<b>不為了湊整套破例</b>：臨時想追加的同系列商品，記錄時先放進願望清單，不要當下一起買。'])}
  ${sec('heart', '超支', '', [
    '記下原因就好。月底結餘是負數的話，<b>下個月歸零重新入帳</b>，不往後扣。',
    '重點是觀察自己能否逐漸遵守，不是一次都不犯錯。'])}
  ${sec('spark', '檢查', 'lemon', [
    '平時不檢討，<b>每月底檢查一次</b>。',
    '如果常常超支、明知道不該買卻停不下來、動用分期或儲蓄、隱瞞購買，或焦慮影響到生活，只靠預算管理可能不夠，建議找身心科或臨床心理師聊聊。'])}
  </div>`;
}
function vSettings() {
  const s = S.settings, c = curMonth(), eff = nextEffective();
  const fut = (h, f) => h.filter(e => e.from > c).map(e => `<div class="small muted">${ymLabel(e.from)}起：${f(e)}</div>`).join('');
  return `${pageHead('設定', true)}
  <div class="card plain">
    <b>每月預算</b><div class="num">目前 ${fmt(budgetAt(c))}</div>${fut(s.budget, e => fmt(e.amount))}
    <div class="grid2"><input id="st-budget" type="number" inputmode="numeric" placeholder="新的金額"><input id="st-budget-r" placeholder="調整原因"></div>
    <button class="btn small block" data-act="setBudget">從 ${ymLabel(eff)} 開始生效</button>
  </div>
  <div class="card plain">
    <b>預購付款月最遠範圍</b><div>目前含本月 ${horizonAt(c)} 個月</div>${fut(s.horizon, e => e.months + ' 個月')}
    <div class="grid2"><input id="st-hz" type="number" inputmode="numeric" min="1" max="12" placeholder="幾個月"><input id="st-hz-r" placeholder="調整原因"></div>
    <button class="btn small block" data-act="setHorizon">從 ${ymLabel(eff)} 開始生效</button>
  </div>
  <div class="card plain">
    <b>冷靜期與估價緩衝</b><p class="muted small">修改後，新記下的商品才會套用。</p>
    <div class="grid2">
      <div><label for="st-cn">一般（天）</label><input id="st-cn" type="number" inputmode="numeric" value="${s.coolNormal}"></div>
      <div><label for="st-cl">預購／高價（天）</label><input id="st-cl" type="number" inputmode="numeric" value="${s.coolLong}"></div>
      <div><label for="st-ct">高價門檻（NT$）</label><input id="st-ct" type="number" inputmode="numeric" value="${s.coolThreshold}"></div>
      <div><label for="st-bf">估價緩衝（%）</label><input id="st-bf" type="number" inputmode="numeric" value="${s.buffer}"></div>
    </div>
    <label for="st-cool-r">調整原因</label><input id="st-cool-r">
    <button class="btn small block" data-act="setCool">儲存</button>
  </div>
  <div class="card plain">
    <b>標籤</b>
    <div class="seg" style="margin-top:8px">${S.settings.tags.map(t => `<button type="button" data-act="tagDel" data-v="${esc(t)}" aria-label="刪除標籤 ${esc(t)}">${esc(t)} ✕</button>`).join('')}</div>
    <div class="grid2" style="margin-top:10px"><input id="st-tag" maxlength="10" placeholder="新標籤名稱"><button class="btn small" data-act="tagNew">新增標籤</button></div>
    <p class="muted small">點標籤可以刪除；已經記下的商品不受影響。記「想買」時也可以直接新增。</p>
  </div>
  <div class="card plain">
    <b>開始記帳的月份</b><div>${ymLabel(s.trialStart)}</div>
    ${beforeTrial() ? `<label for="st-start">還沒開始前可以修改</label><input id="st-start" type="month" value="${s.trialStart}"><button class="btn small block" data-act="setStart">儲存</button>` : ''}
  </div>
  <h3>變更紀錄</h3>
  ${S.log.length ? `<ul class="loglist">${S.log.slice().reverse().map(l => `<li>${dLabel(l.at)} ${esc(l.field)}：${esc(l.from)} → ${esc(l.to)}${l.effective ? `（${ymLabel(l.effective)}起）` : ''}・${esc(l.reason)}</li>`).join('')}</ul>` : '<p class="muted small">還沒有調整過。</p>'}`;
}
function vBackup() {
  return `${pageHead('備份', true)}
  <div class="card lemon">
    <p class="small" style="margin-top:0">資料只存在這支手機裡。換手機或清除瀏覽器資料前，一定要先備份。</p>
    <div class="kv small"><span>上次備份</span><span class="v">${S.lastBackup || '還沒有備份過'}</span><span>持久儲存</span><span class="v" id="persist">檢查中…</span></div>
    <button class="btn lemon block" data-act="exportJson">匯出備份檔</button>
    <p class="muted small">手機上會跳出分享選單，可以存到雲端硬碟或 LINE Keep。</p>
  </div>
  <div class="card plain">
    <b>還原</b>
    <p class="muted small">換新手機或資料不見時，選之前匯出的備份檔。會取代這支手機上目前的資料。</p>
    <button class="btn ghost block" data-act="importJson">從備份檔還原</button>
  </div>
  <div class="card plain">
    <b>匯出 CSV</b>
    <p class="muted small">把所有紀錄匯出成表格，可以用 Excel 或 Google 試算表打開。</p>
    <button class="btn ghost block" data-act="exportCsv">匯出 CSV</button>
  </div>
  <h3>清除資料</h3>
  <button class="btn ghost block" data-act="wipe">清除這支手機上的所有資料</button>`;
}

/* ---------- 歡迎頁 ---------- */
function vWelcome() {
  const t = todayStr(), def = new Date().getDate() >= 20 ? addMonths(monthOf(t), 1) : monthOf(t);
  return `<section>${ART.scene('welcome')}
    <h1 style="text-align:center">推活存錢筒</h1><p class="sub" style="text-align:center">周邊理智消費追蹤工具</p>
    <div class="card"><ol class="intro">
      <li>想買的東西先記下來，等冷靜期過了再決定。</li>
      <li>每月預算可以累積；預購可以用到付款月為止的預算。</li>
      <li>每月底檢查一次就好，平常不用檢討自己。</li></ol></div>
    <label for="w-start">從哪個月開始記帳</label><input type="month" id="w-start" value="${def}">
    <label for="w-budget">每月預算（NT$）</label><input type="number" id="w-budget" value="500" inputmode="numeric">
    <p class="muted small">資料只存在這支手機裡，不會上傳。記得每月檢查時備份。</p>
    <div id="w-err" class="err"></div>
    <button class="btn lemon block" data-act="start">開始使用</button>
    <div style="text-align:center"><button class="link" data-act="importJson">從備份檔還原</button></div>
  </section>`;
}

/* ---------- 新增想買 ---------- */
function dlgNew() {
  openDlg(`<div class="dlg">
    <div class="row between"><h2>想買什麼？</h2>${X}</div>
    <label for="f-name">商品名稱</label><input id="f-name" maxlength="60" placeholder="○○ 壓克力立牌">
    <label>類型</label>${segHTML('kind', KINDS, 'normal')}
    <p id="f-kind-note" class="muted small"></p>
    <div id="f-price"><label for="f-est" id="f-est-l">實際總價（含運費、代購費、手續費）</label><input id="f-est" type="number" inputmode="numeric" min="0" class="num"></div>
    <div id="f-blind" hidden><div class="grid2">
      <div><label for="f-unit">單抽價格</label><input id="f-unit" type="number" inputmode="numeric" class="num"></div>
      <div><label for="f-draws">最多抽幾次</label><input id="f-draws" type="number" inputmode="numeric" class="num"></div></div></div>
    <label class="chk"><input type="checkbox" id="f-estimated">金額還不確定（自動加 ${S.settings.buffer}% 緩衝）</label>
    <label>標籤 <span class="muted small">（可以選好幾個）</span></label>${tagSegHTML(['五夏'])}
    <label>為什麼想買？ <span class="muted small">（可以選好幾個）</span></label>
    <div class="seg" data-name="why">${WHY_CHIPS.map(w => `<button type="button" data-act="tagToggle" data-v="${w}">${w}</button>`).join('')}</div>
    <input id="f-why" maxlength="40" placeholder="或自己寫一句（選填）" aria-label="自己寫的原因" style="margin-top:8px">
    <label for="f-love">喜歡度</label>
    <input type="range" id="f-love" class="slider" min="1" max="5" step="1" value="3">
    <div class="ticks" aria-hidden="true">${[1, 2, 3, 4, 5].map(n => `<span style="--i:${n - 1}" data-n="${n}"><b>${n}</b><br>${LOVE_WORDS[n]}</span>`).join('')}</div>
    <label for="f-deadline">購買截止日（選填）</label><input id="f-deadline" type="date">
    <p class="muted small">預購截止、販售結束、抽選截止這類「過了就買不到」的日期。冷靜期會配合它縮短，但至少等 24 小時。</p>
    <div id="f-dest-wrap"><label>要怎麼處理？</label>${segHTML('dest', [['cool', '開始冷靜期'], ['wish', '先放願望清單']], 'cool')}
    <p id="f-dest-note" class="muted small"></p></div>
    <div id="f-preview"></div>
    <div id="f-motive-wrap"><label>是真的喜歡？</label>${segHTML('motive', MOTIVES, null)}</div>
    <div id="f-err" class="err"></div>
    <button class="btn lemon block" data-act="saveNew">送出</button>
  </div>`, root => {
    const upd = () => updNew(root);
    root.addEventListener('input', upd); root.addEventListener('change', upd); root.addEventListener('segchange', upd);
    upd();
  });
}
function tagSegHTML(sel) {
  return `<div class="seg" data-name="tags">${S.settings.tags.map(t => `<button type="button" data-act="tagToggle" data-v="${esc(t)}" class="${sel.includes(t) ? 'on' : ''}">${esc(t)}</button>`).join('')}<button type="button" class="add" data-act="tagAdd">＋ 新增</button></div>`;
}
const TAG_ADD_BTN = '<button type="button" class="add" data-act="tagAdd">＋ 新增</button>';
function readNew(root) {
  const kind = segVal(root, 'kind') || 'normal';
  let est, unit = null, draws = null;
  if (kind === 'blind') { unit = Number($('#f-unit').value) || 0; draws = Number($('#f-draws').value) || 0; est = unit * draws; }
  else est = Number($('#f-est').value) || 0;
  return {
    kind, est, unit, draws, name: $('#f-name').value.trim(), estimated: $('#f-estimated').checked,
    tags: $$('.seg[data-name="tags"] button.on[data-v]', root).map(b => b.dataset.v),
    whyTags: $$('.seg[data-name="why"] button.on', root).map(b => b.dataset.v),
    why: $('#f-why').value.trim(), motive: segVal(root, 'motive'),
    love: Number($('#f-love').value) || 3, deadline: $('#f-deadline').value || null,
    addon: false, dest: segVal(root, 'dest') || 'cool'
  };
}
function updNew(root) {
  const f = readNew(root);
  $('#f-kind-note').textContent = KIND_NOTE[f.kind];
  $('#f-blind').hidden = f.kind !== 'blind'; $('#f-price').hidden = f.kind === 'blind';
  $('#f-est-l').textContent = f.kind === 'event' ? '預估總額（門票＋餐點＋特典＋週邊）' : '實際總價（含運費、代購費、手續費）';
  $('#f-love').style.setProperty('--p', ((f.love - 1) / 4 * 100) + '%');
  $$('.ticks span', root).forEach(s => s.classList.toggle('on', Number(s.dataset.n) === f.love));
  $('#f-motive-wrap').hidden = f.dest === 'pre';
  const planNow = f.estimated ? Math.round(f.est * (1 + S.settings.buffer / 100)) : f.est;
  $('#f-dest-note').textContent = DEST_NOTE[f.dest](coolDaysFor(f.kind, planNow || 0)) +
    (f.dest === 'cool' ? `（一般 ${S.settings.coolNormal} 天；預購或 NT$${S.settings.coolThreshold} 以上 ${S.settings.coolLong} 天）` : '');
  const box = $('#f-preview');
  if (f.dest === 'pre') { box.innerHTML = '<div class="check">開始記帳前就下單的商品：看得到，但不扣預算。下一步填付款資料。</div>'; return; }
  if (!f.est) { box.innerHTML = ''; return; }
  const plan = f.estimated ? Math.round(f.est * (1 + S.settings.buffer / 100)) : f.est;
  const free = Math.max(0, projection().free);
  const lines = [];
  lines.push(`這件 ${fmt(plan)}${f.estimated ? '（含緩衝）' : ''}，目前可自由花用 ${fmt(free)}：${plan <= free ? '在預算內' : `會超出 ${fmt(plan - free)}`}${plan > free && f.kind === 'preorder' ? '（預購下單時會再算到付款月的預算）' : ''}`);
  if (f.addon) lines.push(`臨時追加的同系列商品會直接放進願望清單，最快 ${ymLabel(addMonths(curMonth(), 1))} 再評估。`);
  else if (f.dest === 'cool') {
    const days = coolDaysFor(f.kind, plan), now = Date.now(), cu = coolUntilFor(now, days, f.deadline);
    const d = new Date(cu.until);
    if (cu.tight) lines.push('截止前不到 24 小時。依規則，只能買事先就在願望清單上的東西。');
    else lines.push(`冷靜期 ${cu.until < now + days * 864e5 ? '到截止日前' : days + ' 天'}，${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())} 之後可以決定。`);
  }
  box.innerHTML = `<div class="check ${plan <= free ? 'ok' : 'bad'}">${lines.join('<br>')}</div>`;
}
function saveNew() {
  const root = $('#dlgBody'), f = readNew(root), err = $('#f-err');
  if (!f.name) return err.textContent = '寫一下商品名稱';
  if (!(f.est > 0)) return err.textContent = f.kind === 'blind' ? '填單抽價格和最多抽幾次' : '填一下總價';
  if (f.dest !== 'pre') {
    if (!f.why && !f.whyTags.length) return err.textContent = '選一個想買的原因，或自己寫一句';
    if (!f.motive) return err.textContent = '送出前，按一下「是，真的喜歡」確認';
  }
  const it = { id: uid(), createdAt: Date.now(), name: f.name, kind: f.kind, tags: f.tags, est: f.est, unit: f.unit, draws: f.draws, estimated: f.estimated, buffer: S.settings.buffer, whyTags: f.whyTags, why: f.why, motive: f.motive || 'love', love: f.love || 3, deadline: f.deadline, addon: f.addon, payments: [] };
  if (f.dest === 'pre') { closeDlg(); dlgOrder(it, 'pre', true); return; }
  if (f.addon) {
    Object.assign(it, { status: 'wish', wishSince: todayStr(), wishEarliest: addMonths(curMonth(), 1) });
    S.items.push(it); save(); closeDlg(); UI.tab = 'want'; UI.wantSeg = 'wish'; render(); toast('先放進願望清單，下個月再評估'); return;
  }
  if (f.dest === 'wish') {
    // 直接放進願望清單的，冷靜期一樣照算（避免「先放清單、馬上下單」跳過冷靜期）
    const wd = coolDaysFor(f.kind, planOf(it)), wc = coolUntilFor(it.createdAt, wd, f.deadline);
    Object.assign(it, { status: 'wish', wishSince: todayStr(), coolDays: wd, coolUntil: wc.until, tight: wc.tight });
    S.items.push(it); save(); closeDlg(); UI.tab = 'want'; UI.wantSeg = 'wish'; render(); toast('已放進願望清單'); return;
  }
  const days = coolDaysFor(f.kind, planOf(it)), cu = coolUntilFor(it.createdAt, days, f.deadline);
  Object.assign(it, { status: 'cooling', coolDays: days, coolUntil: cu.until, tight: cu.tight });
  S.items.push(it); save(); closeDlg(); UI.tab = 'want'; UI.wantSeg = 'cooling'; render();
  toast('記下來了，先關掉去做別的事吧');
}

/* ---------- 下單 ---------- */
function payRow(p) {
  return `<div class="pay"><input type="date" class="o-due" value="${p.due || ''}" aria-label="付款日">
    <input type="number" class="o-amt num" inputmode="numeric" min="0" value="${p.amount || ''}" aria-label="金額">
    <label class="chk"><input type="checkbox" class="o-paid" ${p.paid ? 'checked' : ''}>已付</label>
    <button type="button" class="x" data-act="delRow" aria-label="刪除這筆付款">✕</button></div>`;
}
function readRows() {
  return $$('#o-rows .pay').map(r => ({ due: $('.o-due', r).value, amount: Number($('.o-amt', r).value) || 0, paid: $('.o-paid', r).checked }));
}
function dlgOrder(item, mode, draft = false) {
  ORD = { item, mode, draft };
  const plan = planOf(item), today = todayStr();
  const defPaid = !(item.kind === 'preorder' || item.kind === 'lottery');
  let note = '';
  if (mode === 'early') note = `<div class="check bad">冷靜期還沒結束（還要 ${coolLeft(item)}）。真的要現在買，需要寫下原因。</div>`;
  if (mode === 'addon') note = `<div class="check bad">這是臨時追加的同系列商品，依規則最快 ${ymLabel(item.wishEarliest)} 才能再評估。真的要現在買，需要寫下原因。</div>`;
  if (mode === 'pre') note = `<div class="check">開始記帳前就下單的商品：看得到，但不扣預算。</div>`;
  openDlg(`<div class="dlg">
    <div class="row between"><h2>${mode === 'pre' ? '記錄開始記帳前的訂單' : item.kind === 'lottery' ? '送出抽選申請' : '下單'}</h2>${X}</div>
    <p><b>${esc(item.name)}</b>　<span class="num muted small">預估 ${fmt(plan)}</span></p>
    ${note}
    <label for="o-date">${item.kind === 'lottery' ? '申請日' : '下單日'}</label><input type="date" id="o-date" value="${today}" max="${today}">
    <label>付款</label>
    <div id="o-rows">${payRow({ due: defPaid ? today : '', amount: plan, paid: defPaid && mode !== 'pre' })}</div>
    <button type="button" class="btn ghost small" data-act="addRow">＋ 加一筆付款（訂金／尾款／二補）</button>
    <p class="muted small">付款日＝錢離開你手上的那天：刷卡日、轉帳日、付給代購的日子。信用卡分期請在刷卡日填全額。</p>
    <div id="o-check"></div>
    <div id="o-force" hidden><label for="o-reason">為什麼還是要買？（必填）</label><textarea id="o-reason" rows="2" placeholder="寫下當下的想法就好"></textarea></div>
    <div id="o-err" class="err"></div>
    <div id="o-actions"></div></div>`, root => { root.addEventListener('input', updOrder); root.addEventListener('change', updOrder); updOrder(); });
}
function updOrder() {
  if (!ORD) return;
  const rows = readRows(), valid = rows.length && rows.every(r => r.due && r.amount > 0);
  const total = rows.reduce((a, r) => a + r.amount, 0), box = $('#o-check'), act = $('#o-actions');
  if (ORD.mode === 'pre') { box.innerHTML = ''; act.innerHTML = '<button type="button" class="btn lemon block" data-act="confirmOrder">儲存</button>'; return; }
  if (!valid) { box.innerHTML = '<div class="check">填好每筆付款的日期和金額，就會自動檢查預算。</div>'; act.innerHTML = ''; return; }
  const ck = checkOrder(rows);
  box.innerHTML = checkHTML(ck, total);
  const blocked = ORD.mode === 'early' || ORD.mode === 'addon' || !ck.ok;
  // 主要按鈕是「確定下單」；不買的選項放在下面的小字連結
  // 沒通過規則（冷靜期沒到、預算不夠…）時，要先寫一句原因才能下單
  $('#o-force').hidden = !blocked;
  const alt = ORD.item.status === 'cooling' && !ORD.draft
    ? '<button type="button" class="link" data-act="toWishFromOrder">先放進願望清單</button>'
    : '<button type="button" class="link" data-act="close">先不買</button>';
  act.innerHTML = `<button type="button" class="btn lemon block" data-act="confirmOrder"${blocked ? ' data-force="1"' : ''}>確定下單</button>
    <div style="text-align:center">${alt}</div>`;
}
function confirmOrder(b) {
  const rows = readRows(), err = $('#o-err'), today = todayStr(), date = $('#o-date').value || today;
  if (!rows.length || !rows.every(r => r.due && r.amount > 0)) return err.textContent = '每筆付款都要有日期和金額';
  if (rows.some(r => r.paid && r.due > today)) return err.textContent = '已付款的日期不能晚於今天';
  const it = ORD.item, force = b.dataset.force === '1', types = [];
  let amount = 0;
  if (ORD.mode !== 'pre') {
    const ck = checkOrder(rows);
    if (ORD.mode === 'early') types.push('沒等冷靜期');
    if (ORD.mode === 'addon') types.push('臨時追加');
    if (!ck.money) { types.push('超出預算'); amount = Math.round(-ck.P.free); }
    if (ck.far.length) types.push('付款月太遠');
    if (types.length && !force) return;
    if (types.length) {
      const reason = $('#o-reason').value.trim();
      if (!reason) return err.textContent = '寫一句原因就好';
      S.breaks.push({ id: uid(), at: today, month: curMonth(), itemId: it.id, name: it.name, types, reason, amount });
    }
  }
  it.payments = rows.map(r => ({ id: uid(), due: r.due, amount: r.amount, planned: r.amount, paid: r.paid, paidAt: r.paid ? r.due : null }));
  it.status = 'ordered'; it.orderedAt = date;
  if (it.kind === 'lottery') { it.lottery = true; it.won = null; }
  if (ORD.mode === 'pre') it.preTrial = true;
  if (ORD.draft) S.items.push(it);
  save(); closeDlg(); ORD = null;
  UI.tab = 'orders'; UI.orderSeg = 'active'; render();
  if (types.length) dlgSigh();
  else toast(it.preTrial ? '已記錄開始記帳前的訂單' : it.lottery ? '已送出申請，金額先鎖定' : '已下單，付款時回來更新');
}
function dlgSigh() {
  openDlg(`<div class="dlg">${ART.scene('sigh')}
    <h2 style="text-align:center">記下來了</h2>
    <p style="text-align:center">重點是觀察自己，不是一次都不犯錯。<br>接下來照原本的規則就好。</p>
    <button class="btn block" data-act="close">好</button></div>`);
}

/* ---------- 對話框 ---------- */
function openDlg(html, onMount) {
  // 每次換一個新的容器，避免上一個對話框的事件監聽殘留
  const d = $('#dlg'), old = $('#dlgBody'), body = old.cloneNode(false);
  old.replaceWith(body); body.innerHTML = html;
  if (!d.open) d.showModal();
  d.scrollTop = 0;
  if (onMount) onMount($('#dlgBody'));
}
function closeDlg() { const d = $('#dlg'); if (d.open) d.close(); ORD = null; }
// App 內的確認視窗（取代瀏覽器的 confirm，手機上比較好按，也不會被擋掉）
let CONFIRM = null;
function askConfirm(title, msg, okLabel, onOk) {
  CONFIRM = onOk;
  openDlg(`<div class="dlg"><h2>${title}</h2><p>${msg}</p>
    <button type="button" class="btn lemon block" data-act="confirmOk">${okLabel}</button>
    <button type="button" class="btn ghost block" data-act="close">先不要</button></div>`);
}
function notice(title, msg) {
  openDlg(`<div class="dlg"><h2>${title}</h2><p>${msg}</p><button type="button" class="btn block" data-act="close">好</button></div>`);
}

/* ---------- 備份 ---------- */
function markBackup() { S.lastBackup = todayStr(); save(); }
async function exportBackup() {
  const name = `oshi-bank-backup-${todayStr().replace(/-/g, '')}.json`;
  const file = new File([JSON.stringify(S, null, 1)], name, { type: 'application/json' });
  const mobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
  if (mobile && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: '推活存錢筒備份' }); markBackup(); toast('已備份'); return true; }
    catch (e) { if (e.name === 'AbortError') return false; }
  }
  downloadFile(file, name); markBackup(); toast('備份檔已下載'); return true;
}
function downloadFile(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
function exportCsv() {
  const head = ['名稱', '類型', '標籤', '狀態', '預估', '實際總額', '記下日', '下單日', '付款明細', '到貨日', '滿意度', '為什麼想買', '喜歡／補齊', '喜歡度', '記帳前'];
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [head.map(q).join(',')];
  for (const i of S.items) {
    lines.push([i.name, KIND[i.kind], (i.tags || []).join('、'), STATUS[i.status], planOf(i), (i.payments || []).length ? totalOf(i) : '', todayStr(new Date(i.createdAt)), i.orderedAt || '',
      (i.payments || []).map(p => `${p.paid ? p.paidAt : p.due} ${p.amount}${p.paid ? ' 已付' : ' 未付'}`).join('；'),
      i.arrivedAt || '', i.satisfaction || '', whyText(i), MOTIVE[i.motive] || '', i.love || '', i.preTrial ? '是' : ''].map(q).join(','));
  }
  downloadFile(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv' }), `oshi-bank-${todayStr().replace(/-/g, '')}.csv`);
}
function importFile(file) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const d = JSON.parse(r.result);
      if (!d || d.v !== 1 || !d.settings || !Array.isArray(d.items)) throw new Error('bad');
      const apply = () => { S = migrate(d); save(); UI.tab = 'home'; UI.more = null; UI.month = null; render(); toast('已從備份還原'); };
      if (S) askConfirm('從備份還原？', '匯入會取代這支手機上目前的所有資料。', '還原', apply);
      else apply();
    } catch (e) { notice('沒辦法還原', '這個檔案不是推活存錢筒的備份檔。'); }
  };
  r.readAsText(file);
}

/* ---------- 動作 ---------- */
const ACT = {
  tab(b) { UI.tab = b.dataset.tab; UI.month = null; UI.more = null; UI.editReview = false; UI.editFinal = false; render(); window.scrollTo(0, 0); },
  go(b) {
    UI.tab = b.dataset.tab; UI.month = b.dataset.month || null; UI.more = b.dataset.more || null;
    if (b.dataset.seg) UI.wantSeg = b.dataset.seg;
    render(); window.scrollTo(0, 0);
  },
  seg(b) {
    const g = b.closest('.seg');
    $$('button', g).forEach(x => x.classList.toggle('on', x === b));
    if (g.dataset.name === 'wantSeg') { UI.wantSeg = b.dataset.v; render(); return; }
    if (g.dataset.name === 'orderSeg') { UI.orderSeg = b.dataset.v; render(); return; }
    if (g.dataset.name === 'reviewYear') { UI.reviewYear = b.dataset.v; render(); return; }
    g.dispatchEvent(new Event('segchange', { bubbles: true }));
  },
  close: closeDlg,
  new: dlgNew,
  tagToggle(b) { b.classList.toggle('on'); b.closest('.seg').dispatchEvent(new Event('segchange', { bubbles: true })); },
  tagAdd(b) {
    b.outerHTML = '<span class="tagnew"><input id="f-newtag" maxlength="10" placeholder="新標籤"><button type="button" class="btn small" data-act="tagAddOk">加入</button></span>';
    $('#f-newtag').focus();
  },
  tagAddOk(b) {
    const span = b.closest('.tagnew'), seg = span.closest('.seg'), v = $('#f-newtag').value.trim();
    if (v) {
      if (!S.settings.tags.includes(v)) { S.settings.tags.push(v); save(); }
      const btn = $$('button[data-v]', seg).find(x => x.dataset.v === v);
      if (btn) btn.classList.add('on');
      else span.insertAdjacentHTML('beforebegin', `<button type="button" data-act="tagToggle" data-v="${esc(v)}" class="on">${esc(v)}</button>`);
    }
    span.outerHTML = TAG_ADD_BTN;
  },
  tagNew() {
    const v = $('#st-tag').value.trim();
    if (!v) return toast('填一下標籤名稱');
    if (S.settings.tags.includes(v)) return toast('已經有這個標籤了');
    S.settings.tags.push(v); save(); render(); toast('已新增標籤');
  },
  tagDel(b) {
    const v = b.dataset.v;
    askConfirm('刪除標籤？', `「${esc(v)}」刪除後，已經記下的商品不受影響。`, '刪除', () => {
      S.settings.tags = S.settings.tags.filter(t => t !== v); save(); render();
    });
  },
  saveNew,
  back() { if (UI.month) { UI.month = null; UI.editReview = false; } else { UI.more = null; UI.editFinal = false; } render(); window.scrollTo(0, 0); },
  month(b) { UI.month = b.dataset.m; UI.editReview = false; render(); window.scrollTo(0, 0); },
  more(b) { UI.more = b.dataset.v; render(); window.scrollTo(0, 0); },
  order(b) {
    const it = byId(b.dataset.id);
    if ((it.status === 'cooling' || it.status === 'wish') && it.coolUntil && coolLeft(it)) return dlgOrder(it, 'early');
    if (it.status === 'wish' && it.wishEarliest && it.wishEarliest > curMonth()) return dlgOrder(it, 'addon');
    dlgOrder(it, 'normal');
  },
  early(b) { dlgOrder(byId(b.dataset.id), 'early'); },
  addonBuy(b) { dlgOrder(byId(b.dataset.id), 'addon'); },
  addRow() { $('#o-rows').insertAdjacentHTML('beforeend', payRow({ due: '', amount: '', paid: false })); updOrder(); },
  delRow(b) { if ($$('#o-rows .pay').length > 1) { b.closest('.pay').remove(); updOrder(); } },
  forceShow() { $('#o-force').hidden = false; updOrder(); $('#o-reason').focus(); },
  confirmOrder,
  toWishFromOrder() { const it = ORD.item; it.status = 'wish'; it.wishSince = todayStr(); save(); closeDlg(); UI.wantSeg = 'wish'; render(); toast('已放進願望清單'); },
  toWish(b) { const it = byId(b.dataset.id); it.status = 'wish'; it.wishSince = todayStr(); save(); render(); toast('已放進願望清單'); },
  drop(b) {
    const it = byId(b.dataset.id);
    openDlg(`<div class="dlg"><div class="row between"><h2>不想要了</h2>${X}</div><p><b>${esc(it.name)}</b></p>
      <label for="d-r">想記一下原因嗎？（選填）</label><input id="d-r" placeholder="冷靜下來覺得沒那麼需要">
      <button class="btn block" data-act="saveDrop" data-id="${it.id}">放棄這件</button></div>`);
  },
  saveDrop(b) { const it = byId(b.dataset.id); it.status = 'dropped'; it.droppedAt = todayStr(); it.dropReason = $('#d-r').value.trim(); save(); closeDlg(); render(); toast('放棄也是一種選擇'); },
  pay(b) {
    const it = byId(b.dataset.id), p = it.payments.find(x => x.id === b.dataset.pid), t = todayStr();
    openDlg(`<div class="dlg"><div class="row between"><h2>記錄付款</h2>${X}</div><p><b>${esc(it.name)}</b></p>
      <label for="p-amt">實際付款金額</label><input id="p-amt" type="number" inputmode="numeric" class="num" value="${p.amount}">
      <label for="p-date">付款日</label><input id="p-date" type="date" value="${p.paid ? p.paidAt : (p.due <= t ? p.due : t)}" max="${t}">
      <p class="muted small">跟預估不同也沒關係，照實際填。付款日是刷卡或轉帳那天。</p><div id="p-err" class="err"></div>
      <button class="btn lemon block" data-act="savePay" data-id="${it.id}" data-pid="${p.id}">儲存</button>
      ${p.paid ? `<button class="btn ghost block" data-act="unpay" data-id="${it.id}" data-pid="${p.id}">改回還沒付款</button>` : ''}</div>`);
  },
  savePay(b) {
    const it = byId(b.dataset.id), p = it.payments.find(x => x.id === b.dataset.pid);
    const amt = Number($('#p-amt').value), d = $('#p-date').value;
    if (!(amt >= 0) || !d) return $('#p-err').textContent = '填一下金額和日期';
    if (d > todayStr()) return $('#p-err').textContent = '付款日不能晚於今天';
    p.amount = amt; p.paid = true; p.paidAt = d; save(); closeDlg(); render(); toast('已記錄付款');
  },
  unpay(b) { const it = byId(b.dataset.id), p = it.payments.find(x => x.id === b.dataset.pid); p.paid = false; p.paidAt = null; save(); closeDlg(); render(); },
  arrive(b) {
    const it = byId(b.dataset.id), t = todayStr();
    openDlg(`<div class="dlg"><div class="row between"><h2>到貨了</h2>${X}</div><p><b>${esc(it.name)}</b></p>
      <label>滿意嗎？</label>${segHTML('sat', RATE, it.satisfaction, 'rate')}<div class="scale"><span>不太滿意</span><span>非常滿意</span></div>
      <label for="a-note">一句心得（選填）</label><input id="a-note" value="${esc(it.satNote || '')}" placeholder="實物比照片更好看">
      <label for="a-date">到貨日</label><input id="a-date" type="date" value="${it.arrivedAt || t}" max="${t}">
      <div id="a-err" class="err"></div>
      <button class="btn lemon block" data-act="saveArrive" data-id="${it.id}">儲存</button></div>`);
  },
  saveArrive(b) {
    const it = byId(b.dataset.id), root = $('#dlgBody'), sat = Number(segVal(root, 'sat'));
    if (!sat) return $('#a-err').textContent = '選一下滿意度';
    it.status = 'done'; it.satisfaction = sat; it.satNote = $('#a-note').value.trim(); it.arrivedAt = $('#a-date').value || todayStr();
    save(); closeDlg(); render(); toast('收到好物了');
  },
  cancel(b) {
    const it = byId(b.dataset.id);
    askConfirm('取消訂單？', `「${esc(it.name)}」已付的金額會退回原付款月，沒付的解除鎖定。`, '取消這筆訂單', () => {
      it.status = 'cancelled'; it.cancelledAt = todayStr(); save(); render(); toast('已取消');
    });
  },
  confirmOk() { const f = CONFIRM; CONFIRM = null; closeDlg(); if (f) f(); },
  won(b) { const it = byId(b.dataset.id); it.won = true; save(); render(); toast('恭喜抽中！付款時回來更新'); },
  lost(b) { const it = byId(b.dataset.id); it.won = false; it.status = 'lost'; save(); render(); toast('沒抽中，金額已解除鎖定'); },
  del(b) {
    const it = byId(b.dataset.id);
    askConfirm('刪除這筆紀錄？', `「${esc(it.name)}」刪除後就找不回來了。<br><span class="muted small">如果只是不想買了，用「不想要了」比較好，之後回顧時還看得到。</span>`, '刪除', () => {
      S.items = S.items.filter(x => x !== it); save(); render(); toast('已刪除');
    });
  },
  editReview() { UI.editReview = true; render(); },
  editFinal() { UI.editFinal = true; render(); },
  async saveReview(b) {
    const m = b.dataset.m, root = $('#rv'), err = $('#rv-err'), D = monthData(m);
    const freq = Number(segVal(root, 'freq')), savings = segVal(root, 'savings');
    if (!freq) return err.textContent = '選一下找商品的頻率';
    if (!savings) return err.textContent = '選一下儲蓄與投資的狀況';
    const R = { freq, savings, note: $('#rv-note').value.trim(), doneAt: todayStr() };
    if (D.row.over > 0) { R.overType = segVal(root, 'overType') || '其他'; R.overReason = $('#rv-over').value.trim(); }
    D.arrived.forEach(i => { const v = Number(segVal(root, 'arr-' + i.id)); if (v) i.satisfaction = v; });
    S.items.filter(i => i.status === 'wish').forEach(i => {
      const miss = Number(segVal(root, 'miss-' + i.id));
      if (miss) { i.status = 'missed'; i.missedFeeling = miss; i.missedAt = todayStr(); return; }
      if (segVal(root, 'keep-' + i.id) === 'drop') { i.status = 'dropped'; i.droppedAt = todayStr(); i.dropReason = '月底整理移除'; }
    });
    S.reviews[m] = R; UI.editReview = false; save(); render(); window.scrollTo(0, 0);
    openDlg(`<div class="dlg">${ART.scene('reviewDone')}<h2 style="text-align:center">${mLabel(m)}檢查完成</h2>
      <p style="text-align:center">辛苦了，下個月底再見。<br>接下來把備份檔存到雲端硬碟或 LINE Keep。</p>
      <button class="btn lemon block" data-act="backupNow">備份資料</button><button class="btn ghost block" data-act="close">之後再說</button></div>`);
  },
  async backupNow() { closeDlg(); await exportBackup(); render(); },
  saveFinal() {
    const root = $('#fv'), err = $('#fv-err'), q = {}, n = {}, signals = {};
    for (const [k] of FINAL_Q) { q[k] = segVal(root, 'q-' + k); n[k] = $('#n-' + k).value.trim(); if (!q[k]) return err.textContent = '每一題都選一個答案'; }
    SIGNALS.forEach(([k]) => { signals[k] = $('#s-' + k).checked; });
    const next = segVal(root, 'next'); if (!next) return err.textContent = '選一下接下來要怎麼做';
    S.final = { q, n, signals, next, doneAt: todayStr() }; UI.editFinal = false; save(); render(); window.scrollTo(0, 0);
  },
  setBudget() {
    const v = Number($('#st-budget').value), r = $('#st-budget-r').value.trim(), eff = nextEffective();
    if (!(v >= 0) || $('#st-budget').value === '') return toast('填一下新的金額');
    if (!r) return toast('寫一句調整原因');
    S.log.push({ at: todayStr(), field: '每月預算', from: fmt(budgetAt(eff)), to: fmt(v), effective: eff, reason: r });
    setHist('budget', eff, { amount: v }); save(); render(); toast(`${ymLabel(eff)}起改為 ${fmt(v)}`);
  },
  setHorizon() {
    const v = Math.round(Number($('#st-hz').value)), r = $('#st-hz-r').value.trim(), eff = nextEffective();
    if (!(v >= 1 && v <= 12)) return toast('填 1 到 12 個月');
    if (!r) return toast('寫一句調整原因');
    S.log.push({ at: todayStr(), field: '付款月最遠範圍', from: horizonAt(eff) + ' 個月', to: v + ' 個月', effective: eff, reason: r });
    setHist('horizon', eff, { months: v }); save(); render(); toast(`${ymLabel(eff)}起改為 ${v} 個月`);
  },
  setCool() {
    const s = S.settings, r = $('#st-cool-r').value.trim();
    const nv = { coolNormal: Number($('#st-cn').value), coolLong: Number($('#st-cl').value), coolThreshold: Number($('#st-ct').value), buffer: Number($('#st-bf').value) };
    if (Object.values(nv).some(x => !(x >= 0))) return toast('數字填得不太對');
    const names = { coolNormal: '一般冷靜期', coolLong: '預購／高價冷靜期', coolThreshold: '高價門檻', buffer: '估價緩衝' };
    const changed = Object.keys(nv).filter(k => nv[k] !== s[k]);
    if (!changed.length) return toast('沒有變更');
    if (!r) return toast('寫一句調整原因');
    changed.forEach(k => { S.log.push({ at: todayStr(), field: names[k], from: String(s[k]), to: String(nv[k]), effective: null, reason: r }); s[k] = nv[k]; });
    save(); render(); toast('已儲存');
  },
  setStart() {
    const v = $('#st-start').value; if (!v) return;
    const s = S.settings;
    ['budget', 'horizon'].forEach(k => { s[k] = s[k].map(e => Object.assign({}, e, { from: e.from < v ? v : e.from })); });
    s.trialStart = v; save(); render(); toast(`改從 ${ymLabel(v)} 開始記帳`);
  },
  exportJson() { exportBackup().then(() => render()); },
  importJson() { $('#file-in').value = ''; $('#file-in').click(); },
  exportCsv,
  wipe() {
    askConfirm('清除所有資料？', '這支手機上的所有紀錄都會被刪除。', '繼續', () => {
      askConfirm('再確認一次', '清除後無法復原，建議先匯出備份。真的要清除嗎？', '清除所有資料', () => {
        localStorage.removeItem(KEY); S = null; UI.tab = 'home'; UI.more = null; UI.month = null; render();
      });
    });
  },
  start() {
    const st = $('#w-start').value, bg = Number($('#w-budget').value);
    if (!st) return $('#w-err').textContent = '選一下開始月份';
    if (!(bg >= 0) || $('#w-budget').value === '') return $('#w-err').textContent = '填一下每月預算';
    S = defaultState(st, bg); save(); requestPersist(); render(); window.scrollTo(0, 0);
  }
};

/* ---------- 畫面 ---------- */
function render() {
  document.body.classList.toggle('welcome-mode', !S);
  if (!S) { $('#view').innerHTML = vWelcome(); $('#fab').hidden = true; return; }
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === UI.tab));
  const views = { home: vHome, want: vWant, orders: vOrders, review: vReview, more: vMore };
  $('#view').innerHTML = (views[UI.tab] || vHome)();
  $('#fab').hidden = !(UI.tab === 'home' || UI.tab === 'want');
  const ps = $('#persist');
  if (ps) {
    if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(v => { ps.textContent = v ? '已開啟（系統不會隨便清掉資料）' : '未開啟（加到主畫面後通常會自動開啟）'; });
    else ps.textContent = '這個瀏覽器不支援';
  }
}
function requestPersist() { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); }

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const f = ACT[b.dataset.act];
  if (f) { e.preventDefault(); f(b); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'f-newtag') { e.preventDefault(); const ok = $('[data-act="tagAddOk"]'); if (ok) ok.click(); return; }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role="button"][data-act]')) { e.preventDefault(); e.target.click(); }
});
$('#dlg').addEventListener('click', e => { if (e.target.id === 'dlg') closeDlg(); });
$('#dlg').addEventListener('close', () => { ORD = null; });
$('#file-in').addEventListener('change', e => { const f = e.target.files[0]; if (f) importFile(f); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('#dlg').open) render(); });
setInterval(() => {
  if (S && !$('#dlg').open && (UI.tab === 'home' || UI.tab === 'want') && !document.activeElement.matches('input,textarea')) render();
}, 60000);

S = load();
if (S) requestPersist();
render();

const noSW = location.hostname === 'localhost' && !location.search.includes('sw=1');
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !noSW) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
