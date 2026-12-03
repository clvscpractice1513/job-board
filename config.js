// ===== 就業機會卡系統 前端設定 =====
// © 中壢高商實習處就業組
window.JOB_CONFIG = {
  // 部署 Apps Script 網頁應用程式後，把網址貼在這裡（結尾是 /exec）
  // 留空 = 示範模式：職缺牆顯示範例資料，表單送出不會真的寄出
  API_URL: 'https://script.google.com/macros/s/AKfycbwZsxHEuVnBatK1uqET2jf7SHPO43oaJ5yCGkDQM2u3YudUZ9ZM2xYOABNmGhiEBIby/exec',

  // 薪資規定（法規調整時改這裡，Apps Script 的 CONFIG 也要同步）
  // 最低工資（依生效日排列；調整時在最後加一行，Apps Script 的 CONFIG 也要同步）
  WAGE_SCHEDULE: [
    { from: '2026-01-01', monthly: 29500, hourly: 196 },
    { from: '2027-01-01', monthly: 30900, hourly: 205 }
  ],
  DISCLOSE_THRESHOLD: 40000, // 月薪未達此數不得只寫「面議」（就業服務法第5條第2項第6款）
  MAX_POST_DAYS: 90,         // 刊登最長天數
  DEFAULT_POST_DAYS: 30,     // 預設刊登天數

  OFFICE_EMAIL: 'practice1513@clvsc.tyc.edu.tw',
  OFFICE_UNIT: '實習處就業組',
  OFFICE_PHONE: '03-4929871 分機 1513',

  AREAS: ['中壢區', '平鎮區', '桃園區', '八德區', '龜山區', '蘆竹區', '大園區', '大溪區', '楊梅區',
    '龍潭區', '新屋區', '觀音區', '復興區', '新北市', '新竹縣市', '其他縣市', '遠端／居家'],
  JOB_TYPES: ['全職', '兼職', '工讀']
};
