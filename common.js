// 就業機會卡系統 共用函式 © 中壢高商實習處就業組
(function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const money = n => {
    const v = Number(n);
    return isNaN(v) || !n ? '' : v.toLocaleString('zh-TW');
  };

  const isYes = v => v === true || v === '是';

  function payText(j) {
    if (!j.payMin) return '面議';
    const unit = { '月薪': '元/月', '時薪': '元/時', '日薪': '元/日', '論件計酬': '元/件' }[j.payType] || '元';
    const range = j.payMax && String(j.payMax) !== String(j.payMin)
      ? money(j.payMin) + '～' + money(j.payMax) : money(j.payMin) + (isYes(j.payNegotiable) ? ' 起' : '');
    return { main: range, unit: unit + (isYes(j.payNegotiable) ? '，可面議' : '') };
  }

  const lines = s => String(s || '').split(/\n+/).map(x => x.replace(/^\s*(\d+[.、)]|[-•・])\s*/, '').trim()).filter(Boolean);

  function list(s) {
    const arr = lines(s);
    if (!arr.length) return '';
    if (arr.length === 1) return '<p>' + esc(arr[0]) + '</p>';
    return '<ul>' + arr.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>';
  }

  function daysLeft(deadline) {
    if (!deadline) return null;
    const d = new Date(deadline + 'T23:59:59+08:00');
    return Math.ceil((d - new Date()) / 864e5);
  }

  function renderJobCard(j, opts) {
    opts = opts || {};
    const pay = payText(j);
    const time = j.timeStart && j.timeEnd ? j.timeStart + '～' + j.timeEnd : '';
    const left = daysLeft(j.deadline);
    const tags = [
      j.jobType && `<span class="tag">${esc(j.jobType)}</span>`,
      j.area && `<span class="tag">📍 ${esc(j.area)}</span>`,
      j.headcount && `<span class="tag">徵 ${esc(j.headcount)} 名</span>`,
      isYes(j.freshGrad) && '<span class="tag green">歡迎應屆畢業生</span>',
      isYes(j.students) && '<span class="tag green">可配合在學生</span>',
      isYes(j.isAlumni) && `<span class="tag accent">壢商校友企業${j.alumniInfo ? '｜' + esc(j.alumniInfo) : ''}</span>`
    ].filter(Boolean).join('');

    const sec = (title, body) => body ? `<div class="job-section"><h4>${title}</h4>${body}</div>` : '';

    return `
    <article class="job-card${isYes(j.isAlumni) ? ' alumni' : ''}${opts.open ? ' open' : ''}" data-id="${esc(j.id)}">
      <div class="job-top">
        <div>
          <h3 class="job-title">${esc(j.title) || '（職稱）'}</h3>
          <div class="job-company">${esc(j.company) || '（公司名稱）'}</div>
        </div>
        <div class="job-pay">${esc(pay.main || pay)}<small>${esc(pay.unit || '')}</small></div>
      </div>
      <div class="tags">${tags}</div>
      ${time || j.timeNote || j.workAddress ? `<dl class="job-meta">
        ${time || j.timeNote ? `<dt>時間</dt><dd>${esc(time)}${time && j.timeNote ? '，' : ''}${esc(j.timeNote)}</dd>` : ''}
        ${j.workAddress ? `<dt>地點</dt><dd>${esc(j.workAddress)}</dd>` : ''}
      </dl>` : ''}
      <div class="job-details">
        ${sec('工作內容', list(j.duties))}
        ${sec('雇用條件', list(j.requirements))}
        ${sec('待遇福利', list(j.benefits))}
        ${sec('其他', list(j.others))}
        <div class="apply-box">
          <b>怎麼應徵？</b><br>${esc(j.howToApply).replace(/\n/g, '<br>')}
          <div class="contact-line"><span class="ci">聯絡人：${esc(j.contactName)}</span>${j.contactPhone ? '<span class="ci">☎ <a href="tel:' + esc(String(j.contactPhone).replace(/[^\d+#]/g, '')) + '">' + esc(j.contactPhone) + '</a></span>' : ''}${j.contactEmail ? '<span class="ci">✉ <a href="mailto:' + esc(j.contactEmail) + '">' + esc(j.contactEmail) + '</a></span>' : ''}</div>
        </div>
      </div>
      <div class="job-foot">
        <span>${j.publishDate ? '公布 ' + esc(j.publishDate) + '｜' : ''}${j.deadline ? '刊登至 ' + esc(j.deadline) : ''}${left !== null && left <= 7 && left >= 0 ? ' <b style="color:var(--accent)">（剩 ' + left + ' 天）</b>' : ''}</span>
        ${opts.noToggle ? '' : '<button class="toggle-btn" type="button">詳細內容 ▾</button>'}
      </div>
    </article>`;
  }

  // 依日期取得當時的最低工資；next 為之後的下一次調整
  function wageAt(date) {
    const list = (window.JOB_CONFIG && window.JOB_CONFIG.WAGE_SCHEDULE) || [];
    let cur = list[0], next = null;
    list.forEach((w, i) => { if (w.from <= date) { cur = w; next = list[i + 1] || null; } });
    return { cur, next };
  }

  window.JobUI = { esc, money, payText, renderJobCard, daysLeft, isYes, wageAt };
})();
