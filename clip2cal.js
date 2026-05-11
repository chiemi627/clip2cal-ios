// clip2cal for Scriptable (iOS)
// クリップボードまたは共有シートからテキストを受け取り、
// 予定を抽出してiOSカレンダーに登録する

// ===== 設定 =====
const CONFIG = {
  periods: {
    "1": ["09:00", "10:30"],
    "2": ["10:40", "12:10"],
    "3": ["13:00", "14:30"],
    "4": ["14:40", "16:10"],
    "5": ["16:20", "17:50"],
    "6": ["18:00", "19:30"],
  },
  defaultStartTime: "09:00",
  defaultEndTime: "10:00",
  locationKeywords: ["号室", "号館", "会議室", "教室", "ホール", "ラウンジ", "センター", "棟"],
  calendarName: "", // 空欄ならデフォルトカレンダー
};

const WEEKDAY_MAP = { "月": 1, "火": 2, "水": 3, "木": 4, "金": 5, "土": 6, "日": 0 };
const TODAY = new Date();

// ===== 日付パース =====
function parseDates(text) {
  const dates = [];

  for (const m of text.matchAll(/(\d{4})[年\/\-](\d{1,2})[月\/\-](\d{1,2})日?/g)) {
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    if (!isNaN(d)) dates.push({ date: d, pos: m.index + m[0].length });
  }

  for (const m of text.matchAll(/(?<!\d[年\/\-])(\d{1,2})月(\d{1,2})日/g)) {
    let d = new Date(TODAY.getFullYear(), +m[1] - 1, +m[2]);
    if (d < new Date(TODAY.getTime() - 30 * 86400000)) {
      d = new Date(TODAY.getFullYear() + 1, +m[1] - 1, +m[2]);
    }
    if (!isNaN(d)) dates.push({ date: d, pos: m.index + m[0].length });
  }

  for (const m of text.matchAll(/(今週|来週|再来週)の?([月火水木金土日])曜?日?/g)) {
    const weekOffset = { "今週": 0, "来週": 1, "再来週": 2 }[m[1]];
    const targetWd = WEEKDAY_MAP[m[2]];
    const currentWd = TODAY.getDay();
    let daysAhead = targetWd - currentWd + 7 * weekOffset;
    if (weekOffset === 0 && daysAhead < 0) daysAhead += 7;
    const d = new Date(TODAY);
    d.setDate(d.getDate() + daysAhead);
    dates.push({ date: d, pos: m.index + m[0].length });
  }

  for (const m of text.matchAll(/(今日|本日|明日|明後日)/g)) {
    const offset = { "今日": 0, "本日": 0, "明日": 1, "明後日": 2 }[m[1]];
    const d = new Date(TODAY);
    d.setDate(d.getDate() + offset);
    dates.push({ date: d, pos: m.index + m[0].length });
  }

  for (const m of text.matchAll(/(?<![:\d])(\d{1,2})\/(\d{1,2})(?![:\/\d])/g)) {
    const mo = +m[1], dy = +m[2];
    if (mo >= 1 && mo <= 12 && dy >= 1 && dy <= 31) {
      let d = new Date(TODAY.getFullYear(), mo - 1, dy);
      if (d < new Date(TODAY.getTime() - 30 * 86400000)) {
        d = new Date(TODAY.getFullYear() + 1, mo - 1, dy);
      }
      if (!isNaN(d)) dates.push({ date: d, pos: m.index + m[0].length });
    }
  }

  return dates;
}

// ===== 時刻パース =====
function parseTimes(text) {
  const times = [];

  for (const m of text.matchAll(/(\d)限[〜~\-ー](\d)限/g)) {
    const p1 = m[1], p2 = m[2];
    if (CONFIG.periods[p1] && CONFIG.periods[p2]) {
      times.push({ start: CONFIG.periods[p1][0], end: CONFIG.periods[p2][1], pos: m.index, endPos: m.index + m[0].length });
    }
  }

  for (const m of text.matchAll(/(\d)限/g)) {
    if (times.some(t => m.index >= t.pos && m.index < t.endPos)) continue;
    const p = m[1];
    if (CONFIG.periods[p]) {
      times.push({ start: CONFIG.periods[p][0], end: CONFIG.periods[p][1], pos: m.index, endPos: m.index + m[0].length });
    }
  }

  for (const m of text.matchAll(/(\d{1,2}):(\d{2})\s*[〜~\-ー]\s*(\d{1,2}):(\d{2})/g)) {
    times.push({
      start: `${String(+m[1]).padStart(2, "0")}:${m[2]}`,
      end: `${String(+m[3]).padStart(2, "0")}:${m[4]}`,
      pos: m.index, endPos: m.index + m[0].length,
    });
  }

  for (const m of text.matchAll(/(\d{1,2})時(\d{1,2})分?\s*[〜~\-ー]\s*(\d{1,2})時(\d{1,2})分?/g)) {
    times.push({
      start: `${String(+m[1]).padStart(2, "0")}:${String(+m[2]).padStart(2, "0")}`,
      end: `${String(+m[3]).padStart(2, "0")}:${String(+m[4]).padStart(2, "0")}`,
      pos: m.index, endPos: m.index + m[0].length,
    });
  }

  for (const m of text.matchAll(/(\d{1,2})時\s*[〜~\-ー]\s*(\d{1,2})時/g)) {
    times.push({
      start: `${String(+m[1]).padStart(2, "0")}:00`,
      end: `${String(+m[2]).padStart(2, "0")}:00`,
      pos: m.index, endPos: m.index + m[0].length,
    });
  }

  for (const m of text.matchAll(/(?<!\d)(\d{1,2}):(\d{2})(?!\s*[〜~\-ー])/g)) {
    if (times.some(t => m.index >= t.pos && m.index < t.endPos)) continue;
    const h = +m[1];
    times.push({
      start: `${String(h).padStart(2, "0")}:${m[2]}`,
      end: `${String(h + 1).padStart(2, "0")}:${m[2]}`,
      pos: m.index, endPos: m.index + m[0].length,
    });
  }

  for (const m of text.matchAll(/(?<!\d)(\d{1,2})時(?!\d)(?!\s*[〜~\-ー])/g)) {
    if (times.some(t => m.index >= t.pos && m.index < t.endPos)) continue;
    const h = +m[1];
    times.push({
      start: `${String(h).padStart(2, "0")}:00`,
      end: `${String(h + 1).padStart(2, "0")}:00`,
      pos: m.index, endPos: m.index + m[0].length,
    });
  }

  return times;
}

// ===== 場所パース =====
function parseLocation(text) {
  const labelMatch = text.match(/(?:場所|会場|教室|部屋)[：:\s]\s*(.+?)(?:\n|$|[。、])/);
  if (labelMatch) return labelMatch[1].trim();

  const atMatch = text.match(/(?:於|at)[：:\s]\s*(.+?)(?:\n|$|[。、])/);
  if (atMatch) return atMatch[1].trim();

  if (CONFIG.locationKeywords.length > 0) {
    const kwPattern = new RegExp(`(\\S*(?:${CONFIG.locationKeywords.join("|")})\\S*)`);
    const kwMatch = text.match(kwPattern);
    if (kwMatch) return kwMatch[1].trim();
  }

  return "";
}

// ===== タイトルパース =====
function parseTitle(text) {
  for (const pat of [/(?:件名|Subject|Re:)[：:\s]\s*(.+?)(?:\n|$)/, /(?:会議名|タイトル|議題)[：:\s]\s*(.+?)(?:\n|$)/]) {
    const m = text.match(pat);
    if (m) return m[1].trim();
  }
  const firstLine = text.trim().split("\n")[0].trim();
  if (firstLine.length > 0 && firstLine.length <= 50) return firstLine;
  return "予定";
}

// ===== イベント抽出 =====
function extractEvents(text) {
  const dates = parseDates(text);
  const times = parseTimes(text);
  const location = parseLocation(text);
  const title = parseTitle(text);
  const defStart = CONFIG.defaultStartTime;
  const defEnd = CONFIG.defaultEndTime;

  if (dates.length === 0 && times.length === 0) return [];

  const events = [];

  if (dates.length > 0 && times.length > 0) {
    const usedTimes = new Set();
    for (const { date, pos: dpos } of dates) {
      let bestIdx = -1, bestDist = Infinity;
      for (let i = 0; i < times.length; i++) {
        if (usedTimes.has(i)) continue;
        const dist = Math.abs(times[i].pos - dpos);
        if (dist < bestDist) { bestDist = dist; bestIdx = i; }
      }
      if (bestIdx >= 0) {
        usedTimes.add(bestIdx);
        events.push({ title, date, start: times[bestIdx].start, end: times[bestIdx].end, location, description: text });
      } else {
        events.push({ title, date, start: defStart, end: defEnd, location, description: text });
      }
    }
  } else if (dates.length > 0) {
    for (const { date } of dates) {
      events.push({ title, date, start: defStart, end: defEnd, location, description: text });
    }
  } else {
    for (const t of times) {
      events.push({ title, date: new Date(TODAY), start: t.start, end: t.end, location, description: text });
    }
  }

  return events;
}

// ===== Date オブジェクト作成 =====
function makeDate(date, timeStr) {
  const [h, m] = timeStr.split(":").map(Number);
  const d = new Date(date);
  d.setHours(h, m, 0, 0);
  return d;
}

// ===== メイン処理 =====
async function main() {
  let inputText = "";
  if (args.plainTexts && args.plainTexts.length > 0) {
    inputText = args.plainTexts[0];
  } else {
    inputText = Pasteboard.paste();
  }

  if (!inputText || inputText.trim() === "") {
    const alert = new Alert();
    alert.title = "clip2cal";
    alert.message = "テキストが取得できませんでした。\n予定を含むテキストをコピーしてから再実行してください。";
    alert.addAction("OK");
    await alert.present();
    return;
  }

  const events = extractEvents(inputText);

  if (events.length === 0) {
    events.push({
      title: "予定",
      date: new Date(TODAY),
      start: CONFIG.defaultStartTime,
      end: CONFIG.defaultEndTime,
      location: "",
      description: inputText,
    });
  }

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];

    const alert = new Alert();
    alert.title = `予定 [${i + 1}/${events.length}]`;
    alert.message = "内容を確認・編集してください";
    const dateStr = `${ev.date.getFullYear()}-${String(ev.date.getMonth() + 1).padStart(2, "0")}-${String(ev.date.getDate()).padStart(2, "0")}`;

    alert.addTextField("イベント名", ev.title);
    alert.addTextField("開始 (YYYY-MM-DD HH:MM)", `${dateStr} ${ev.start}`);
    alert.addTextField("終了 (YYYY-MM-DD HH:MM)", `${dateStr} ${ev.end}`);
    alert.addTextField("場所", ev.location);
    alert.addAction("登録");
    alert.addCancelAction("スキップ");

    const idx = await alert.present();
    if (idx === -1) continue;

    const editedTitle = alert.textFieldValue(0);
    const editedStart = alert.textFieldValue(1);
    const editedEnd = alert.textFieldValue(2);
    const editedLocation = alert.textFieldValue(3);

    const startMatch = editedStart.match(/(\d{4})-(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{2})/);
    const endMatch = editedEnd.match(/(\d{4})-(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{2})/);

    let startDate, endDate;
    if (startMatch) {
      startDate = new Date(+startMatch[1], +startMatch[2] - 1, +startMatch[3], +startMatch[4], +startMatch[5]);
    } else {
      startDate = makeDate(ev.date, ev.start);
    }
    if (endMatch) {
      endDate = new Date(+endMatch[1], +endMatch[2] - 1, +endMatch[3], +endMatch[4], +endMatch[5]);
    } else {
      endDate = makeDate(ev.date, ev.end);
    }

    const calendar = CONFIG.calendarName
      ? await Calendar.forEventsByTitle(CONFIG.calendarName)
      : await Calendar.defaultForEvents();

    const calEvent = new CalendarEvent();
    calEvent.title = editedTitle;
    calEvent.startDate = startDate;
    calEvent.endDate = endDate;
    calEvent.location = editedLocation;
    calEvent.notes = ev.description;
    calEvent.calendar = calendar;
    calEvent.save();

    const doneAlert = new Alert();
    doneAlert.title = "clip2cal";
    doneAlert.message = `「${editedTitle}」を登録しました`;
    doneAlert.addAction("OK");
    await doneAlert.present();
  }
}

await main();
