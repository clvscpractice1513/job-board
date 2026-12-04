// 就業機會快報圖產生器（審核頁用）© 中壢高商實習處就業組
// 用 Canvas 直接繪製，不需要外部套件。JobPoster.render(job) 回傳 Promise<canvas>
(function () {
  const W = 1080, PAD = 64, INNER = W - PAD * 2;
  const FONT = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
  const C = {
    bg: '#f6f4ef', card: '#ffffff', navy: '#1d3557', navy2: '#2b4a75', ink: '#1f2933', muted: '#66707c',
    line: '#e3e6ea', accent: '#e76f51', accentSoft: '#fdebe5', green: '#2a7d72', greenSoft: '#e0f3f0', chip: '#eef1f5'
  };
  const isYes = v => v === true || v === '是';
  const f = (size, weight) => `${weight || 400} ${size}px ${FONT}`;

  // 中文逐字斷行、英文數字整個單字不拆
  function wrap(ctx, text, maxW) {
    const out = [];
    String(text || '').split(/\n/).forEach(para => {
      const tokens = para.match(/[A-Za-z0-9@._:/#\-+()%,]+|\s+|./gu) || [''];
      let line = '';
      tokens.forEach(t => {
        const test = line + t;
        if (ctx.measureText(test).width > maxW && line.trim()) {
          out.push(line.trimEnd());
          line = /^\s+$/.test(t) ? '' : t;
          // 單一 token 本身超寬（很長的網址）時硬切
          while (ctx.measureText(line).width > maxW) {
            let i = line.length - 1;
            while (i > 1 && ctx.measureText(line.slice(0, i)).width > maxW) i--;
            out.push(line.slice(0, i)); line = line.slice(i);
          }
        } else line = test;
      });
      out.push(line.trimEnd());
    });
    return out;
  }

  const items = s => String(s || '').split(/\n+/).map(x => x.replace(/^\s*(\d+[.、)]|[-•・])\s*/, '').trim()).filter(Boolean);

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function payLine(j) {
    if (!j.payMin) return '面議';
    const unit = { '月薪': '元', '時薪': '元', '日薪': '元', '論件計酬': '元／件' }[j.payType] || '元';
    const n = v => Number(v).toLocaleString('zh-TW');
    const range = j.payMax && String(j.payMax) !== String(j.payMin) ? n(j.payMin) + '～' + n(j.payMax) : n(j.payMin) + (isYes(j.payNegotiable) ? ' 起' : '');
    return (j.payType && j.payType !== '論件計酬' ? j.payType + ' ' : '') + range + ' ' + unit;
  }

  // 主要排版：dry=true 時只計算高度
  function layout(ctx, j, logo, dry) {
    let y = 0;
    const draw = fn => { if (!dry) fn(); };

    // 背景
    draw(() => { ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, ctx.canvas.height); });

    // 頁首
    const HH = 230;
    draw(() => {
      ctx.fillStyle = C.navy; ctx.fillRect(0, 0, W, HH);
      ctx.fillStyle = C.accent; ctx.fillRect(0, HH - 10, W, 10);
      const r = 66, cx = PAD + r, cy = (HH - 10) / 2;
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx, cy, r + 4, 0, Math.PI * 2); ctx.fill();
      if (logo) ctx.drawImage(logo, cx - r, cy - r, r * 2, r * 2);
      const tx = cx + r + 30;
      ctx.fillStyle = '#c9d3e0'; ctx.font = f(30, 500); ctx.textBaseline = 'alphabetic';
      ctx.fillText('桃園市立中壢高級商業職業學校', tx, cy - 22);
      ctx.fillStyle = '#fff'; ctx.font = f(64, 900);
      ctx.fillText('就業機會快報', tx, cy + 50);
    });
    y = HH + 48;

    // 職稱、公司
    ctx.font = f(64, 900);
    const titleLines = wrap(ctx, j.title || '', INNER);
    titleLines.forEach(l => { draw(() => { ctx.fillStyle = C.ink; ctx.font = f(64, 900); ctx.fillText(l, PAD, y + 56); }); y += 82; });
    ctx.font = f(36, 500);
    wrap(ctx, j.company || '', INNER).forEach(l => { draw(() => { ctx.fillStyle = C.muted; ctx.font = f(36, 500); ctx.fillText(l, PAD, y + 34); }); y += 50; });
    y += 14;

    // 標籤
    const tags = [
      [j.jobType, C.chip, C.navy2], [j.area, C.chip, C.navy2], [j.headcount && '徵 ' + j.headcount + ' 名', C.chip, C.navy2],
      [isYes(j.freshGrad) && '歡迎應屆畢業生', C.greenSoft, C.green], [isYes(j.students) && '可配合在學生', C.greenSoft, C.green],
      [isYes(j.isAlumni) && ('壢商校友企業' + (j.alumniInfo ? '｜' + j.alumniInfo : '')), C.accentSoft, C.accent]
    ].filter(t => t[0]);
    ctx.font = f(28, 700);
    let tx = PAD;
    const TH = 50;
    tags.forEach(([label, bg, fg]) => {
      const w = ctx.measureText(label).width + 40;
      if (tx + w > W - PAD) { tx = PAD; y += TH + 12; }
      const xx = tx, yy = y;
      draw(() => { ctx.fillStyle = bg; roundRect(ctx, xx, yy, w, TH, 25); ctx.fill(); ctx.fillStyle = fg; ctx.font = f(28, 700); ctx.fillText(label, xx + 20, yy + 35); });
      tx += w + 12;
    });
    if (tags.length) y += TH + 30;

    // 薪資：標籤在上、金額在下；面議說明放得下就放右邊，否則換行
    const pay = payLine(j);
    let paySize = 56;
    ctx.font = f(paySize, 900);
    while (ctx.measureText(pay).width > INNER - 72 && paySize > 34) { paySize -= 2; ctx.font = f(paySize, 900); }
    const payW = ctx.measureText(pay).width;
    ctx.font = f(28, 500);
    const note = isYes(j.payNegotiable) ? '另可依能力面議' : '';
    const noteW = note ? ctx.measureText(note).width : 0;
    const noteInline = note && (36 + payW + 28 + noteW + 36 <= INNER);
    const payH = 150 + (note && !noteInline ? 44 : 0);
    const py = y;
    draw(() => {
      ctx.fillStyle = C.accentSoft; roundRect(ctx, PAD, py, INNER, payH, 22); ctx.fill();
      ctx.fillStyle = C.accent; ctx.font = f(28, 700); ctx.fillText('薪資待遇', PAD + 36, py + 50);
      ctx.font = f(paySize, 900); ctx.fillText(pay, PAD + 36, py + 116);
      if (note) {
        ctx.font = f(28, 500);
        if (noteInline) ctx.fillText(note, PAD + 36 + payW + 28, py + 114);
        else ctx.fillText(note, PAD + 36, py + 160);
      }
    });
    y += payH + 40;

    // 各段內容
    const time = j.timeStart && j.timeEnd ? j.timeStart + '～' + j.timeEnd + (j.timeNote ? '，' + j.timeNote : '') : (j.timeNote || '');
    const place = [j.area, j.workAddress].filter(Boolean).join('　');
    const sections = [
      ['工作時間', time ? [time] : []],
      ['工作地點', place ? [place] : []],
      ['工作內容', items(j.duties)],
      ['雇用條件', items(j.requirements)],
      ['待遇福利', items(j.benefits)],
      ['其他說明', items(j.others)]
    ].filter(s => s[1].length);

    sections.forEach(([label, list]) => {
      const sy = y;
      draw(() => {
        ctx.fillStyle = C.navy; ctx.fillRect(PAD, sy + 4, 8, 34);
        ctx.font = f(32, 900); ctx.fillText(label, PAD + 24, sy + 34);
      });
      y += 54;
      ctx.font = f(31, 400);
      const bullet = list.length > 1;
      list.forEach(item => {
        const lines = wrap(ctx, item, INNER - (bullet ? 48 : 24));
        lines.forEach((l, i) => {
          const ly = y;
          draw(() => {
            ctx.fillStyle = C.ink; ctx.font = f(31, 400);
            if (bullet && i === 0) { ctx.fillStyle = C.accent; ctx.beginPath(); ctx.arc(PAD + 34, ly + 22, 5, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = C.ink; }
            ctx.fillText(l, PAD + (bullet ? 52 : 24), ly + 32);
          });
          y += 46;
        });
      });
      y += 24;
    });

    // 應徵方式
    ctx.font = f(31, 400);
    const howLines = wrap(ctx, j.howToApply || '', INNER - 72);
    const contacts = [
      j.contactName && '聯絡人：' + j.contactName,
      j.contactPhone && '電話：' + j.contactPhone,
      j.contactEmail && 'Email：' + j.contactEmail
    ].filter(Boolean);
    const contactLines = [];
    contacts.forEach(c => wrap(ctx, c, INNER - 72).forEach(l => contactLines.push(l)));
    const boxH = 40 + 46 + howLines.length * 46 + 14 + contactLines.length * 46 + 30;
    const by = y;
    draw(() => {
      ctx.fillStyle = C.greenSoft; roundRect(ctx, PAD, by, INNER, boxH, 22); ctx.fill();
      ctx.fillStyle = C.green; ctx.font = f(32, 900); ctx.fillText('怎麼應徵', PAD + 36, by + 64);
      let yy = by + 86;
      ctx.fillStyle = C.ink; ctx.font = f(31, 500);
      howLines.forEach(l => { ctx.fillText(l, PAD + 36, yy + 32); yy += 46; });
      yy += 14;
      ctx.font = f(31, 400); ctx.fillStyle = C.ink;
      contactLines.forEach(l => { ctx.fillText(l, PAD + 36, yy + 32); yy += 46; });
    });
    y += boxH + 28;

    // 刊登期間
    const period = (j.publishDate ? j.publishDate.replace(/-/g, '/') : '') + '　至　' + (j.deadline ? j.deadline.replace(/-/g, '/') : '');
    const pdy = y;
    draw(() => {
      ctx.fillStyle = C.muted; ctx.font = f(28, 500);
      ctx.fillText('刊登期間：' + period, PAD, pdy + 30);
      ctx.textAlign = 'right'; ctx.fillText('編號 ' + (j.id || ''), W - PAD, pdy + 30); ctx.textAlign = 'left';
    });
    y += 64;

    // 頁尾
    ctx.font = f(25, 400);
    const notice = wrap(ctx, '本校僅代為公告職缺，請求職者自行評估。任何要求先繳保證金、訓練費，或要求交出存摺、提款卡、密碼的工作，都是詐騙！', INNER);
    const fh = 34 + notice.length * 38 + 24 + 40 + 34;
    const fy = y;
    draw(() => {
      ctx.fillStyle = '#888888'; ctx.fillRect(0, fy, W, fh);
      let yy = fy + 34;
      ctx.fillStyle = '#ffffff'; ctx.font = f(25, 400);
      notice.forEach(l => { ctx.fillText(l, PAD, yy + 26); yy += 38; });
      yy += 24;
      ctx.font = f(27, 700);
      ctx.fillText('桃園市立中壢高商 實習處就業組　03-4929871 分機 1513', PAD, yy + 28);
    });
    y += fh;
    return y;
  }

  function loadLogo() {
    return new Promise(res => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => res(null);
      img.src = 'img/logo-512.png';
    });
  }

  async function render(job) {
    try { await Promise.all([document.fonts.load(f(40, 400)), document.fonts.load(f(40, 900)), document.fonts.load(f(40, 700)), document.fonts.load(f(40, 500))]); } catch (e) { }
    const logo = await loadLogo();
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = 10;
    let ctx = canvas.getContext('2d');
    ctx.textBaseline = 'alphabetic';
    const h = Math.ceil(layout(ctx, job, logo, true));
    canvas.height = h;
    ctx = canvas.getContext('2d');
    ctx.textBaseline = 'alphabetic';
    layout(ctx, job, logo, false);
    return canvas;
  }

  function fileName(j) {
    const clean = s => String(s || '').replace(/[\\/:*?"<>|\s]+/g, '').slice(0, 20);
    return `就業機會快報_${clean(j.company)}_${clean(j.title)}.png`;
  }

  window.JobPoster = { render, fileName };
})();
