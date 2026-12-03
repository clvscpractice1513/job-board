/**
 * 中壢高商 就業機會卡系統 — Apps Script 後端
 * © 中壢高商實習處就業組
 *
 * 功能：
 *  1. doPost  ：接收廠商從 post.html 送出的就業機會卡，存進「職缺」工作表
 *  2. doGet   ：提供職缺牆 index.html 讀取「已核准、未到期」的職缺
 *  3. 審核通知：在試算表把「狀態」改成 已核准 / 退件 時，自動寄信給廠商
 *  4. 自動到期：每天凌晨把超過刊登截止日的職缺標為「已到期」
 *
 * 第一次使用：在試算表上方選單「就業機會卡 → 初始化（第一次執行）」
 */

// ===== 可調整的設定 =====
const CONFIG = {
  SPREADSHEET_ID: '1_b2XNwiHm1inmFkIsqf3yUmx01hLEbkf_q6pzJcHIcE', // 就業機會卡系統 試算表
  SHEET_NAME: '職缺',
  NOTIFY_EMAIL: 'practice1513@clvsc.tyc.edu.tw', // 新案件通知寄給誰
  OFFICE_NAME: '桃園市立中壢高商 實習處就業組',
  OFFICE_PHONE: '電話 03-4929871 分機 1513',
  BOARD_URL: 'https://clvscpractice1513.github.io/job-board/', // 職缺牆網址（部署後改成實際網址）

  // 薪資規定（法規調整時改這裡，前端 config.js 也要同步）
  // 最低工資（依生效日排列；調整時在最後加一行）
  WAGE_SCHEDULE: [
    { from: '2026-01-01', monthly: 29500, hourly: 196 },
    { from: '2027-01-01', monthly: 30900, hourly: 205 }
  ],
  DISCLOSE_THRESHOLD: 40000, // 經常性薪資未達此數不得寫「面議」（就業服務法第5條第2項第6款）
  MAX_POST_DAYS: 90          // 刊登最長天數
};

const STATUS = { PENDING: '待審核', APPROVED: '已核准', REJECTED: '退件', EXPIRED: '已到期', REMOVED: '已下架' };

// 欄位順序（試算表標題列）。key 對應前端送來的欄位名稱
const COLUMNS = [
  ['id', '編號'],
  ['submittedAt', '送出時間'],
  ['status', '狀態'],
  ['rejectReason', '退件原因'],
  ['publishDate', '公布日期'],
  ['deadline', '刊登截止日'],
  ['company', '公司名稱'],
  ['taxId', '統一編號'],
  ['isAlumni', '校友'],
  ['alumniInfo', '校友科別屆別'],
  ['contactName', '聯絡人'],
  ['contactPhone', '聯絡電話'],
  ['contactEmail', '聯絡Email'],
  ['companyAddress', '公司地址'],
  ['area', '工作地點區域'],
  ['workAddress', '工作地址'],
  ['title', '職稱'],
  ['jobType', '工作類型'],
  ['headcount', '需求人數'],
  ['timeStart', '工作時間起'],
  ['timeEnd', '工作時間迄'],
  ['timeNote', '工作時間備註'],
  ['payType', '薪資類型'],
  ['payMin', '薪資下限'],
  ['payMax', '薪資上限'],
  ['payNegotiable', '另可面議'],
  ['requirements', '雇用條件'],
  ['duties', '工作內容'],
  ['benefits', '待遇福利'],
  ['others', '其他'],
  ['freshGrad', '歡迎應屆畢業生'],
  ['students', '可配合在學生'],
  ['howToApply', '應徵方式'],
  ['flags', '系統提醒'],
  ['mailed', '已寄通知']
];

// 公開到職缺牆的欄位（不含統編、內部欄位）
const PUBLIC_KEYS = ['id', 'publishDate', 'deadline', 'company', 'isAlumni', 'alumniInfo', 'contactName',
  'contactPhone', 'contactEmail', 'area', 'workAddress', 'title', 'jobType', 'headcount', 'timeStart',
  'timeEnd', 'timeNote', 'payType', 'payMin', 'payMax', 'payNegotiable', 'requirements', 'duties',
  'benefits', 'others', 'freshGrad', 'students', 'howToApply'];

// 審核時提醒用的字詞
const SCAM_WORDS = ['保證金', '押金', '代辦費', '訓練費', '服裝費', '存摺', '提款卡', '金融卡', '帳戶', '網路銀行',
  '代收', '代購', '輕鬆賺', '日領', '高薪輕鬆', '在家工作', '免經驗高薪', 'LINE ID', '加賴'];
const DISCRIMINATION_WORDS = ['限男', '限女', '男性', '女性', '歲以下', '歲以上', '未婚', '已婚', '身高', '體重',
  '外貌', '五官端正', '相貌', '血型', '星座', '宗教', '原住民', '新住民', '懷孕'];

// ===== 選單 =====
function onOpen() {
  SpreadsheetApp.getUi().createMenu('就業機會卡')
    .addItem('初始化（第一次執行）', 'setup')
    .addItem('立即檢查到期職缺', 'expireOldPosts')
    .addToUi();
}

// ===== 初始化：建立工作表、下拉選單、觸發條件 =====
function setup() {
  const ss = ss_();
  ss.setSpreadsheetTimeZone('Asia/Taipei');
  let sh = ss.getSheetByName(CONFIG.SHEET_NAME);
  if (!sh) sh = ss.insertSheet(CONFIG.SHEET_NAME);

  const headers = COLUMNS.map(c => c[1]);
  sh.getRange(1, 1, 1, headers.length).setValues([headers])
    .setFontWeight('bold').setBackground('#1f4e79').setFontColor('#ffffff');
  sh.setFrozenRows(1);
  sh.setFrozenColumns(3);

  // 全部用純文字，避免電話開頭的 0 被吃掉、日期被自動轉換
  sh.getRange(2, 1, sh.getMaxRows() - 1, headers.length).setNumberFormat('@');

  // 狀態下拉選單
  const statusCol = colIndex_('status');
  const rule = SpreadsheetApp.newDataValidation()
    .requireValueInList(Object.values(STATUS), true).setAllowInvalid(false).build();
  sh.getRange(2, statusCol, sh.getMaxRows() - 1, 1).setDataValidation(rule);

  // 依狀態上色
  const statusRange = sh.getRange(2, statusCol, sh.getMaxRows() - 1, 1);
  const colors = [[STATUS.PENDING, '#fff2cc'], [STATUS.APPROVED, '#d9ead3'], [STATUS.REJECTED, '#f4cccc'],
    [STATUS.EXPIRED, '#e7e6e6'], [STATUS.REMOVED, '#e7e6e6']];
  sh.setConditionalFormatRules(colors.map(([t, c]) =>
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(t).setBackground(c).setRanges([statusRange]).build()));

  // 觸發條件：先清掉舊的再建立
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('onStatusEdit').forSpreadsheet(ss).onEdit().create();
  ScriptApp.newTrigger('expireOldPosts').timeBased().everyDays(1).atHour(1).create();

  Logger.log('初始化完成！');
}

// ===== 前端讀取職缺 =====
function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || 'list';
  if (action !== 'list') return json_({ ok: false, error: 'unknown action' });

  const today = today_();
  const rows = readAll_();
  const jobs = rows
    .filter(r => r.status === STATUS.APPROVED && (!r.deadline || r.deadline >= today))
    .map(r => {
      const o = {};
      PUBLIC_KEYS.forEach(k => o[k] = r[k]);
      return o;
    })
    .sort((a, b) => String(b.publishDate).localeCompare(String(a.publishDate)));
  return json_({ ok: true, updatedAt: now_(), jobs });
}

// ===== 廠商送出就業機會卡 =====
function doPost(e) {
  let data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: '資料格式錯誤' });
  }

  // 審核頁（admin.html）的請求
  if (data.action) return handleAdmin_(data);

  // 防機器人：隱藏欄位有填就當成垃圾訊息
  if (data.website) return json_({ ok: true, id: 'X' });

  const errors = validate_(data);
  if (errors.length) return json_({ ok: false, error: errors.join('\n') });

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_();
    const id = 'J' + Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyMMdd') + '-' +
      String(sh.getLastRow()).padStart(3, '0');

    const record = {};
    COLUMNS.forEach(([k]) => record[k] = clean_(data[k]));
    record.id = id;
    record.submittedAt = now_();
    record.status = STATUS.PENDING;
    record.rejectReason = '';
    record.publishDate = '';
    record.flags = reviewFlags_(data).join('；');
    record.mailed = '';

    sh.appendRow(COLUMNS.map(([k]) => record[k]));

    notifyOffice_(record);
    confirmToCompany_(record);
    return json_({ ok: true, id });
  } catch (err) {
    return json_({ ok: false, error: '系統忙碌中，請稍後再試（' + err.message + '）' });
  } finally {
    lock.releaseLock();
  }
}

// ===== 審核：改狀態時自動寄信 =====
function onStatusEdit(e) {
  const sh = e.range.getSheet();
  if (sh.getName() !== CONFIG.SHEET_NAME || e.range.getRow() < 2) return;
  const col = e.range.getColumn();
  if (col !== colIndex_('status') && col !== colIndex_('rejectReason')) return;
  const msg = applyStatus_(sh, e.range.getRow());
  if (msg) e.source.toast(msg, '就業機會卡', 6);
}

// 依目前狀態補公布日期、寄通知信（試算表手動修改與審核頁共用）
// 回傳需要提醒使用者的訊息（沒有則回傳空字串）
function applyStatus_(sh, rowNum) {
  const r = rowToObj_(sh.getRange(rowNum, 1, 1, COLUMNS.length).getValues()[0]);
  const set = (key, val) => sh.getRange(rowNum, colIndex_(key)).setValue(val);

  if (r.status === STATUS.APPROVED) {
    if (!r.publishDate) set('publishDate', today_());
    if (r.mailed.indexOf('核准') === -1 && r.contactEmail) {
      MailApp.sendEmail({
        to: r.contactEmail,
        subject: '【中壢高商】您的徵才資訊已公告：' + r.title,
        htmlBody: mailWrap_(
          `<p>${esc_(r.contactName)} 您好：</p>
           <p>貴公司「${esc_(r.company)}」的職缺 <b>${esc_(r.title)}</b>（編號 ${r.id}）已經本校實習處審核通過，
           並公告於本校徵才資訊頁，刊登至 <b>${r.deadline}</b>。</p>
           <p>職缺頁面：<a href="${CONFIG.BOARD_URL}">${CONFIG.BOARD_URL}</a></p>
           <p>如職缺提前額滿，或需修改內容，請回覆本信告知。</p>`)
      });
      set('mailed', (r.mailed ? r.mailed + '、' : '') + '核准 ' + now_());
    }
  }

  if (r.status === STATUS.REJECTED) {
    if (!r.rejectReason) return '請在「退件原因」欄填寫原因，填完後會自動寄信給廠商。';
    if (r.mailed.indexOf('退件') === -1 && r.contactEmail) {
      MailApp.sendEmail({
        to: r.contactEmail,
        subject: '【中壢高商】徵才資訊需補正：' + r.title,
        htmlBody: mailWrap_(
          `<p>${esc_(r.contactName)} 您好：</p>
           <p>貴公司「${esc_(r.company)}」的職缺 <b>${esc_(r.title)}</b>（編號 ${r.id}）經本校實習處審核，
           暫無法公告，原因如下：</p>
           <blockquote style="border-left:4px solid #c00;padding-left:12px;color:#333">${esc_(r.rejectReason)}</blockquote>
           <p>歡迎修正後重新填寫：<a href="${CONFIG.BOARD_URL}post.html">${CONFIG.BOARD_URL}post.html</a></p>`)
      });
      set('mailed', (r.mailed ? r.mailed + '、' : '') + '退件 ' + now_());
    }
  }
  return '';
}

// ===== 審核頁 API =====
// 審核金鑰存在「專案設定 → 指令碼屬性」的 ADMIN_KEY，不寫在程式碼裡
function showAdminKey() {
  const props = PropertiesService.getScriptProperties();
  let key = props.getProperty('ADMIN_KEY');
  if (!key) {
    key = Utilities.getUuid().replace(/-/g, '').slice(0, 20);
    props.setProperty('ADMIN_KEY', key);
  }
  Logger.log('審核金鑰：' + key);
}

function handleAdmin_(d) {
  const key = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
  if (!key || d.key !== key) {
    Utilities.sleep(800);
    return json_({ ok: false, auth: false, error: '審核金鑰不正確' });
  }
  const sh = sheet_();

  if (d.action === 'adminList') {
    const last = sh.getLastRow();
    const rows = last < 2 ? [] : sh.getRange(2, 1, last - 1, COLUMNS.length).getValues().map(rowToObj_);
    rows.reverse();
    return json_({ ok: true, sheetUrl: ss_().getUrl(), statuses: Object.values(STATUS), jobs: rows.slice(0, 500) });
  }

  if (d.action === 'adminUpdate') {
    if (Object.values(STATUS).indexOf(d.status) === -1) return json_({ ok: false, error: '狀態不正確' });
    if (d.status === STATUS.REJECTED && !String(d.rejectReason || '').trim()) return json_({ ok: false, error: '退件請填寫原因' });
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      const last = sh.getLastRow();
      const ids = last < 2 ? [] : sh.getRange(2, colIndex_('id'), last - 1, 1).getValues().map(r => String(r[0]));
      const i = ids.indexOf(String(d.id));
      if (i === -1) return json_({ ok: false, error: '找不到這筆案件' });
      const rowNum = i + 2;
      if (d.rejectReason !== undefined) sh.getRange(rowNum, colIndex_('rejectReason')).setValue(clean_(d.rejectReason));
      sh.getRange(rowNum, colIndex_('status')).setValue(d.status);
      SpreadsheetApp.flush();
      applyStatus_(sh, rowNum);
      const r = rowToObj_(sh.getRange(rowNum, 1, 1, COLUMNS.length).getValues()[0]);
      return json_({ ok: true, job: r });
    } finally {
      lock.releaseLock();
    }
  }
  return json_({ ok: false, error: 'unknown action' });
}

// ===== 每天自動把過期職缺標為已到期 =====
function expireOldPosts() {
  const sh = sheet_();
  const last = sh.getLastRow();
  if (last < 2) return;
  const statusCol = colIndex_('status');
  const deadlineCol = colIndex_('deadline');
  const values = sh.getRange(2, 1, last - 1, COLUMNS.length).getValues();
  const today = today_();
  let n = 0;
  values.forEach((row, i) => {
    const status = row[statusCol - 1];
    const deadline = fmtDate_(row[deadlineCol - 1]);
    if (status === STATUS.APPROVED && deadline && deadline < today) {
      sh.getRange(i + 2, statusCol).setValue(STATUS.EXPIRED);
      n++;
    }
  });
  if (n) Logger.log('已到期：' + n + ' 筆');
}

// ===== 驗證（前端也會檢查，這裡是最後一道關卡） =====
function validate_(d) {
  const err = [];
  const required = { company: '公司名稱', taxId: '統一編號', contactName: '聯絡人', contactPhone: '聯絡電話',
    contactEmail: '聯絡Email', area: '工作地點區域', title: '職稱', jobType: '工作類型', headcount: '需求人數',
    payType: '薪資類型', payMin: '薪資', duties: '工作內容', deadline: '刊登截止日', howToApply: '應徵方式' };
  Object.keys(required).forEach(k => { if (!String(d[k] || '').trim()) err.push('請填寫「' + required[k] + '」'); });
  if (d.agree !== true) err.push('請勾選確認聲明');

  if (d.taxId && !isValidTaxId_(String(d.taxId))) err.push('統一編號格式不正確');
  if (d.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.contactEmail)) err.push('Email 格式不正確');

  const min = Number(d.payMin), max = Number(d.payMax || d.payMin);
  if (d.payMin && (isNaN(min) || min <= 0)) err.push('薪資請填數字');
  const wf = { '月薪': 'monthly', '時薪': 'hourly' }[d.payType];
  const wage = wageAt_(today_());
  if (wf && min && min < wage.cur[wf]) err.push(d.payType + '不得低於最低工資 ' + wage.cur[wf] + ' 元');
  if (max && max < min) err.push('薪資上限不可小於下限');

  const today = today_();
  if (d.deadline) {
    const limit = Utilities.formatDate(new Date(Date.now() + CONFIG.MAX_POST_DAYS * 864e5), 'Asia/Taipei', 'yyyy-MM-dd');
    if (d.deadline < today) err.push('刊登截止日不可早於今天');
    if (d.deadline > limit) err.push('刊登期間最長 ' + CONFIG.MAX_POST_DAYS + ' 天');
  }
  return err;
}

// 統一編號檢查碼（財政部 2023 年起以 5 整除）
function isValidTaxId_(id) {
  if (!/^\d{8}$/.test(id)) return false;
  const w = [1, 2, 1, 2, 1, 2, 4, 1];
  let sum = 0;
  for (let i = 0; i < 8; i++) {
    const p = Number(id[i]) * w[i];
    sum += Math.floor(p / 10) + (p % 10);
  }
  if (sum % 5 === 0) return true;
  return id[6] === '7' && (sum + 1) % 5 === 0;
}

// 給審核者看的提醒（不擋件，只標註）
function reviewFlags_(d) {
  const flags = [];
  const text = [d.title, d.requirements, d.duties, d.benefits, d.others, d.howToApply].join(' ');
  const scam = SCAM_WORDS.filter(w => text.indexOf(w) !== -1);
  if (scam.length) flags.push('⚠️ 可疑字詞：' + scam.join('、'));
  const disc = DISCRIMINATION_WORDS.filter(w => String(d.requirements || '').indexOf(w) !== -1);
  if (disc.length) flags.push('⚠️ 可能涉及就業歧視：' + disc.join('、'));
  const max = Number(d.payMax), min = Number(d.payMin);
  if (max && min && max - min > 5000 && d.payType === '月薪') flags.push('薪資區間超過 5,000 元');
  if (d.howToApply && /line|賴/i.test(d.howToApply)) flags.push('應徵方式使用 LINE，請留意');
  const wf = { '月薪': 'monthly', '時薪': 'hourly' }[d.payType];
  const wage = wageAt_(today_());
  if (wf && wage.next && d.deadline >= wage.next.from && min < wage.next[wf]) {
    flags.push('刊登期間跨過 ' + wage.next.from + ' 最低工資調整，' + d.payType + ' ' + min + ' 低於新標準 ' + wage.next[wf]);
  }
  return flags;
}

// ===== 通知信 =====
function notifyOffice_(r) {
  const url = ss_().getUrl();
  MailApp.sendEmail({
    to: CONFIG.NOTIFY_EMAIL,
    subject: '【就業機會卡】新案件待審核：' + r.company + '／' + r.title,
    htmlBody: `<p>收到新的就業機會卡，編號 <b>${r.id}</b>。</p>
      <table cellpadding="4" style="border-collapse:collapse">
        <tr><td>公司</td><td>${esc_(r.company)}（統編 ${r.taxId}）${r.isAlumni === '是' ? '｜校友 ' + esc_(r.alumniInfo) : ''}</td></tr>
        <tr><td>職稱</td><td>${esc_(r.title)}｜${r.jobType}｜${r.headcount} 名</td></tr>
        <tr><td>薪資</td><td>${r.payType} ${r.payMin}${r.payMax && r.payMax !== r.payMin ? '～' + r.payMax : ''} 元</td></tr>
        <tr><td>聯絡</td><td>${esc_(r.contactName)}｜${esc_(r.contactPhone)}｜${esc_(r.contactEmail)}</td></tr>
        <tr><td>系統提醒</td><td style="color:#c00">${esc_(r.flags || '無')}</td></tr>
      </table>
      <p><a href="${CONFIG.BOARD_URL}admin.html">開啟審核頁</a>　｜　<a href="${url}">開啟試算表</a></p>
      <p style="color:#888">統編查詢：<a href="https://findbiz.nat.gov.tw/">經濟部商工登記公示資料查詢</a></p>`
  });
}

function confirmToCompany_(r) {
  if (!r.contactEmail) return;
  MailApp.sendEmail({
    to: r.contactEmail,
    subject: '【中壢高商】已收到您的就業機會卡（' + r.id + '）',
    htmlBody: mailWrap_(
      `<p>${esc_(r.contactName)} 您好：</p>
       <p>感謝貴公司「${esc_(r.company)}」提供職缺 <b>${esc_(r.title)}</b>，本校已收到資料（編號 ${r.id}）。</p>
       <p>實習處將於審核後公告，並以 Email 通知結果。</p>
       <p style="color:#666">提醒：本校僅代為公告，由學生／畢業生自行決定是否應徵，無法確保能找到合適人選。</p>`)
  });
}

function mailWrap_(inner) {
  return `<div style="font-family:'Microsoft JhengHei',sans-serif;line-height:1.7;color:#222">${inner}
    <hr style="border:none;border-top:1px solid #ddd">
    <p style="color:#666;font-size:13px">${CONFIG.OFFICE_NAME}<br>${CONFIG.OFFICE_PHONE}<br>${CONFIG.NOTIFY_EMAIL}</p></div>`;
}

// ===== 小工具 =====
function sheet_() {
  const sh = ss_().getSheetByName(CONFIG.SHEET_NAME);
  if (!sh) throw new Error('找不到「' + CONFIG.SHEET_NAME + '」工作表，請先執行初始化');
  return sh;
}
function wageAt_(date) {
  const list = CONFIG.WAGE_SCHEDULE;
  let cur = list[0], next = null;
  list.forEach((w, i) => { if (w.from <= date) { cur = w; next = list[i + 1] || null; } });
  return { cur, next };
}
function ss_() { return SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID); }
function colIndex_(key) { return COLUMNS.findIndex(c => c[0] === key) + 1; }
function rowToObj_(row) {
  const o = {};
  COLUMNS.forEach(([k], i) => o[k] = (row[i] instanceof Date) ? fmtDate_(row[i]) : String(row[i] == null ? '' : row[i]));
  return o;
}
function readAll_() {
  const sh = sheet_();
  const last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, COLUMNS.length).getValues().map(rowToObj_);
}
function clean_(v) {
  if (v === true) return '是';
  if (v === false) return '否';
  if (v == null) return '';
  let s = String(v).trim().slice(0, 2000);
  if (/^[=+\-@]/.test(s)) s = "'" + s; // 避免被當成試算表公式
  return s;
}
function fmtDate_(v) {
  if (!v) return '';
  if (v instanceof Date) return Utilities.formatDate(v, 'Asia/Taipei', 'yyyy-MM-dd');
  return String(v);
}
function today_() { return Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd'); }
function now_() { return Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd HH:mm'); }
function esc_(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
