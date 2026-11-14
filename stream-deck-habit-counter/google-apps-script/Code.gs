/**
 * Habit Streak Counter — Google Sheets receiver.
 * Paste this into Extensions → Apps Script of your spreadsheet, then
 * Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone).
 *
 * Tabs it maintains:
 *   Log      – one row for every button event (start, check-in, new-day, reset)
 *   Current  – one row per habit with the live streak, best streak and reset count
 */
const LOG_HEADERS = ["Timestamp", "Date", "Time", "Habit", "Event", "Day", "Streak Ended At", "Best Streak"];
const CURRENT_HEADERS = ["Habit", "Current Day", "Best Streak", "Total Resets", "Last Reset", "Last Check-in", "Updated"];

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const row = JSON.parse(e.postData.contents);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const log = sheet_(ss, "Log", LOG_HEADERS);
    log.appendRow([
      row.timestamp ? new Date(row.timestamp) : new Date(),
      row.localDate || "",
      row.localTime || "",
      row.habit || "",
      row.event || "",
      row.day === "" ? "" : Number(row.day),
      row.previousStreak === "" || row.previousStreak == null ? "" : Number(row.previousStreak),
      row.best === "" || row.best == null ? "" : Number(row.best),
    ]);
    if (row.habit && row.event !== "test") updateCurrent_(ss, row);
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

// Lets you open the web app URL in a browser to check it's live.
function doGet() {
  return json_({ ok: true, message: "Habit Streak Counter is listening." });
}

function updateCurrent_(ss, row) {
  const cur = sheet_(ss, "Current", CURRENT_HEADERS);
  const data = cur.getDataRange().getValues();
  let r = data.findIndex((line, i) => i > 0 && line[0] === row.habit);
  let values;
  if (r === -1) {
    values = [row.habit, 0, 0, 0, "", "", ""];
    cur.appendRow(values);
    r = cur.getLastRow() - 1;
  } else {
    values = data[r];
  }
  values[1] = Number(row.day) || 0;
  values[2] = Math.max(Number(values[2]) || 0, Number(row.best) || 0, Number(row.day) || 0);
  if (row.event === "reset") {
    values[3] = (Number(values[3]) || 0) + 1;
    values[4] = row.localDate;
  }
  if (row.event === "check-in") values[5] = row.localDate + " " + (row.localTime || "");
  values[6] = new Date();
  cur.getRange(r + 1, 1, 1, values.length).setValues([values]);
}

function sheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.appendRow(headers);
    sh.getRange(1, 1, 1, headers.length).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
