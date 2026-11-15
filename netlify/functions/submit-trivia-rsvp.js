const { randomUUID } = require("crypto");
const { getSheetsClient, requiredEnv } = require("./lib/google-auth");

const DEFAULT_TAB = "Trivia RSVPs";
const HEADERS = ["RSVP ID", "Submitted At", "Name", "Email", "Size", "Instagram"];

const jsonResponse = (statusCode, body) => ({
  statusCode,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

const cleanText = (value, maxLength) => String(value || "").trim().slice(0, maxLength);

const safeSheetValue = (value) => {
  const text = String(value || "");
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
};

const getTabName = () => process.env.GOOGLE_TRIVIA_RSVP_SHEET_TAB || DEFAULT_TAB;

const sheetRange = (range) => {
  const escapedTab = getTabName().replace(/'/g, "''");
  return `'${escapedTab}'!${range}`;
};

const ensureTriviaTab = async (sheets, spreadsheetId) => {
  const spreadsheet = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: "sheets.properties.title",
  });
  const tabName = getTabName();
  const tabExists = (spreadsheet.data.sheets || []).some(
    (sheet) => sheet.properties?.title === tabName,
  );

  if (!tabExists) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests: [{ addSheet: { properties: { title: tabName } } }] },
    });
  }

  const headerResponse = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: sheetRange("1:1"),
  });

  if (!headerResponse.data.values?.[0]?.length) {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: sheetRange("A1:F1"),
      valueInputOption: "RAW",
      requestBody: { values: [HEADERS] },
    });
  }
};

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return jsonResponse(405, { error: "Method not allowed." });
  }

  let payload;
  try {
    payload = JSON.parse(event.body || "{}");
  } catch (error) {
    return jsonResponse(400, { error: "Invalid request body." });
  }

  const data = {
    name: cleanText(payload.name, 120),
    email: cleanText(payload.email, 254).toLowerCase(),
    groupSize: String(payload.groupSize ?? payload.size ?? "").trim(),
    instagram: cleanText(payload.instagram, 100),
  };

  if (!data.name || !data.email) {
    return jsonResponse(400, { error: "Name and email are required." });
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    return jsonResponse(400, { error: "Enter a valid email address." });
  }

  if (!/^(?:[1-9]|1[0-5])$/.test(data.groupSize)) {
    return jsonResponse(400, { error: "Select a group size from 1 to 15." });
  }

  try {
    const sheets = await getSheetsClient();
    const spreadsheetId = requiredEnv("GOOGLE_SHEET_ID");
    await ensureTriviaTab(sheets, spreadsheetId);

    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: sheetRange("A:F"),
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: {
        values: [[
          randomUUID(),
          new Date().toISOString(),
          safeSheetValue(data.name),
          safeSheetValue(data.email),
          safeSheetValue(data.groupSize),
          safeSheetValue(data.instagram),
        ]],
      },
    });

    return jsonResponse(200, { ok: true });
  } catch (error) {
    console.error("Unable to save Trivia Night RSVP", error);
    return jsonResponse(500, {
      error: "Your RSVP could not be saved. Please try again.",
    });
  }
};
