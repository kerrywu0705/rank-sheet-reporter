/**
 * Rank export for a Google Sheets dashboard.
 *
 * Pulls the top search results for every tracked keyword in every market from
 * the rank-tracking vendor's REST API, writes them to the Export tab, and adds
 * a lookup formula that marks the client's own sites. The Dashboard tab reads
 * Export with formulas.
 *
 * Script Properties needed: CLIENT_ID, CLIENT_SECRET, AUTH_URL, BASE_URL, ACCOUNT_ID.
 * Account, workspace and search engine IDs in this file are placeholders.
 */

// Name of the tab that raw API data is written to.
const SHEET_NAME = 'Export';

// ID of the spreadsheet to write to. Needed because the Web App has no active
// spreadsheet context. Paste the ID from the Sheet URL between /d/ and /edit.
const SPREADSHEET_ID = 'PASTE_SPREADSHEET_ID_HERE';

// Shared secret required as the ?key= query parameter on Web App requests.
const ACCESS_KEY = 'PASTE_ACCESS_KEY_HERE';

//Builds the custom "Rank Data" menu used to trigger a manual fetch.
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Rank Data')
    .addItem('Fetch data for a date', 'promptForDateAndRun')
    .addToUi();
}

//Menu entry point. Asks the user for a START and END date.
function promptForDateAndRun() {
  const ui = SpreadsheetApp.getUi();

  const startResp = ui.prompt(
    'Fetch Rank Data',
    'Enter the START date (format YYYY-MM-DD, e.g. 2026-07-20):',
    ui.ButtonSet.OK_CANCEL
  );
  if (startResp.getSelectedButton() !== ui.Button.OK) return;
  const startStr = startResp.getResponseText().trim();
  if (!isValidDate_(startStr)) {
    ui.alert('Invalid START date. Please use YYYY-MM-DD, e.g. 2026-07-20.');
    return;
  }

  const endResp = ui.prompt(
    'Fetch Rank Data',
    'Enter the END date (format YYYY-MM-DD, e.g. 2026-07-21):',
    ui.ButtonSet.OK_CANCEL
  );
  if (endResp.getSelectedButton() !== ui.Button.OK) return;
  const endStr = endResp.getResponseText().trim();
  if (!isValidDate_(endStr)) {
    ui.alert('Invalid END date. Please use YYYY-MM-DD, e.g. 2026-07-21.');
    return;
  }

  const dates = startStr === endStr ? [startStr] : [startStr, endStr];

  try {
    const total = mainPosUS(dates);
    ui.alert('Done! Wrote ' + total + ' rows for: ' + dates.join(', ') + '.');
  } catch (e) {
    ui.alert('Failed: ' + e.message);
    Logger.log(e.stack);
  }
}

//Web App entry point. Runs the same fetch as the menu, but under my account
//(Execute as: Me) so the collaborator never has to authorise anything.
function doGet(e) {
  //Reject anyone who doesn't supply the correct shared secret.
  if (!e || !e.parameter || e.parameter.key !== ACCESS_KEY) {
    return HtmlService.createHtmlOutput('Unauthorized');
  }

  const startStr = (e.parameter.start || '').trim();
  const endStr = (e.parameter.end || '').trim();

  //Validate both dates using the same helper the menu uses.
  if (!isValidDate_(startStr) || !isValidDate_(endStr)) {
    return HtmlService.createHtmlOutput(
      'Usage: ?key=ACCESS_KEY&start=YYYY-MM-DD&end=YYYY-MM-DD ' +
      '(e.g. ?key=...&start=2026-07-20&end=2026-07-21). ' +
      'Both start and end must be valid dates in YYYY-MM-DD format.'
    );
  }

  //Same logic as promptForDateAndRun: one element if start === end, else two.
  const dates = startStr === endStr ? [startStr] : [startStr, endStr];

  try {
    const total = mainPosUS(dates);
    return HtmlService.createHtmlOutput(
      'Done! Wrote ' + total + ' rows for: ' + dates.join(', ') + '.'
    );
  } catch (err) {
    Logger.log(err.stack);
    return HtmlService.createHtmlOutput('Failed: ' + err.message);
  }
}

//Returns true only if the string is in YYYY-MM-DD format AND is a real date.
function isValidDate_(s) {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s).getTime());
}

 /* Main orchestrator. Clears the sheet, then loops over every workspace/search
 engine combination and every requested date, fetching and collecting rows,
 and finally writes them all to the sheet. Reports progress via toasts.*/
function mainPosUS(dates) {
  const sheet = getOrCreateSheet_(SHEET_NAME);

  toast_('Clearing existing data...');
  clearDataRows_(sheet);

  ensureHeaders_(sheet);

  // [workspace id, market, search engine id, search engine name, search term group id]
  // IDs are placeholders; the real ones come from the vendor account.
  const idList = [
    [1001, 'Argentina', 1, 'Google AR', 5001],
    [1001, 'Argentina', 2, 'Google AR (Mobile)', 5001],
    [1002, 'Belgium', 3, 'Google BE (Dutch, Mobile)', 5002],
    [1002, 'Belgium', 4, 'Google BE (French, Mobile)', 5002],
    [1002, 'Belgium', 5, 'Google BE (English, Mobile)', 5002],
    [1003, 'Brazil', 6, 'Google BR', 5003],
    [1003, 'Brazil', 7, 'Google BR (Mobile)', 5003],
    [1004, 'Canada', 8, 'Google CA (English, Mobile)', 5004],
    [1005, 'Chile', 9, 'Google CL', 5005],
    [1005, 'Chile', 10, 'Google CL (Mobile)', 5005],
    [1006, 'Colombia', 11, 'Google CO', 5006],
    [1006, 'Colombia', 12, 'Google CO (Mobile)', 5006],
    [1007, 'Croatia', 13, 'Google HR (Mobile)', 5007],
    [1008, 'Denmark', 14, 'Google DK (Danish, Mobile)', 5008],
    [1009, 'Estonia', 15, 'Google EE', 5009],
    [1009, 'Estonia', 16, 'Google EE (Mobile)', 5009],
    [1009, 'Estonia', 17, 'Google EE (Russian)', 5009],
    [1009, 'Estonia', 18, 'Google EE (Russian, Mobile)', 5009],
    [1010, 'Finland', 19, 'Google FI (Finnish)', 5010],
    [1010, 'Finland', 20, 'Google FI (Finnish, Mobile)', 5010],
    [1011, 'France', 21, 'Google FR (French, Mobile)', 5011],
    [1012, 'Greece', 22, 'Google GR', 5012],
    [1012, 'Greece', 23, 'Google GR (Mobile)', 5012],
    [1013, 'Italy', 24, 'Google IT (Italian)', 5013],
    [1013, 'Italy', 25, 'Google IT (Italian, Mobile)', 5013],
    [1014, 'Latvia', 26, 'Google LV', 5014],
    [1014, 'Latvia', 27, 'Google LV (Mobile)', 5014],
    [1014, 'Latvia', 28, 'Google LV (Russian)', 5014],
    [1014, 'Latvia', 29, 'Google LV (Russian, Mobile)', 5014],
    [1015, 'Lithuania', 30, 'Google LT', 5015],
    [1015, 'Lithuania', 31, 'Google LT (Mobile)', 5015],
    [1016, 'Mexico', 32, 'Google MX (Spanish)', 5016],
    [1016, 'Mexico', 33, 'Google MX (Spanish, Mobile)', 5016],
    [1017, 'Norway', 34, 'Google NO (Norwegian, Mobile)', 5017],
    [1017, 'Norway', 35, 'Google NO (English, Mobile)', 5017],
    [1018, 'Paraguay', 36, 'Google PY (Mobile)', 5018],
    [1019, 'Peru', 37, 'Google PE', 5019],
    [1019, 'Peru', 38, 'Google PE (Mobile)', 5019],
    [1020, 'Spain', 39, 'Google ES (Mobile)', 5020],
    [1021, 'Sweden', 40, 'Google SE (Swedish)', 5021],
    [1021, 'Sweden', 41, 'Google SE (Swedish, Mobile)', 5021]
  ];

  toast_('Getting access token...');
  const accessToken = getAccessToken_();
  let allRows = [];

  const totalSteps = idList.length * dates.length;
  let step = 0;

  for (let entry of idList) {
    const wID = entry[0];
    const wName = entry[1];
    const seID = entry[2];
    const seName = entry[3];
    const kgID = entry[4];

    for (let date of dates) {
      step++;
      toast_('Fetching ' + step + '/' + totalSteps + ': ' + wName + ' (' + date + ')');
      const rows = grabPositionsUS(wID, wName, seID, seName, kgID, date, accessToken);
      if (rows.length) {
        allRows = allRows.concat(rows);
      }
    }
  }

  toast_('Writing ' + allRows.length + ' rows...');
  writeRowsToSheet_(sheet, allRows);
  toast_('Done! Wrote ' + allRows.length + ' rows.');
  return allRows.length;
}

//Returns the named sheet on the target spreadsheet, creating it if missing.
//Opens by ID so it works in the Web App, which has no active spreadsheet.
function getOrCreateSheet_(sheetName) {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sheet = ss.getSheetByName(sheetName);

  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }

  return sheet;
}

//Clears all data rows (row 2 onward), keeping the header row intact.
function clearDataRows_(sheet) {
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow < 2) return;
  sheet.getRange(2, 1, lastRow - 1, lastCol).clearContent();
}

//Logs a progress message. Uses Logger.log so it works in the Web App, which
//has no active spreadsheet to show a toast on.
function toast_(msg) {
  Logger.log(msg);
}

//Writes the header row if the sheet is completely empty.
function ensureHeaders_(sheet) {
  const headers = [
    'Date',
    'Category',
    'SearchTerm',
    'URL',
    'Position',
    'SERPFeature',
    'PageTitle',
    'SearchEngine',
    'Attributes'
  ];

  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  }
}

//Appends rows to the sheet (columns A-I) and adds the matching lookup formula in column J for each new row.
function writeRowsToSheet_(sheet, rows) {
  if (!rows || rows.length === 0) {
    Logger.log('No rows to write.');
    return;
  }

  const startRow = sheet.getLastRow() + 1;

  sheet.getRange(startRow, 1, rows.length, rows[0].length).setValues(rows);

  const formulas = [];
  for (let i = 0; i < rows.length; i++) {
    const rowNum = startRow + i;
    formulas.push([
      `=IFERROR(COUNTIF(Dashboard!Q$3:Q,SUBSTITUTE(INDEX(SPLIT(D${rowNum},"/",0),1,2),"www.","")),"")`
    ]);
  }

  sheet.getRange(startRow, 10, rows.length, 1).setFormulas(formulas);

  Logger.log('Wrote ' + rows.length + ' rows + formulas.');
}

//Requests an OAuth access token from the vendor API using the client credentials
//stored in Script Properties (CLIENT_ID, CLIENT_SECRET, AUTH_URL).
function getAccessToken_() {
  const props = PropertiesService.getScriptProperties();
  const clientID = props.getProperty('CLIENT_ID');
  const clientSecret = props.getProperty('CLIENT_SECRET');
  const url = props.getProperty('AUTH_URL');

  const data = {
    "grant_type": 'client_credentials',
    "client_id": clientID,
    "client_secret": clientSecret
  };

  const options = {
    method: 'post',
    payload: data,
    muteHttpExceptions: true
  };

  const response = UrlFetchApp.fetch(url, options);
  const json = JSON.parse(response.getContentText());

  if (!json.access_token) {
    throw new Error('Failed to get access token: ' + response.getContentText());
  }

  return json.access_token;
}

//Fetches bulk search results for one workspace/search engine on one date, and flattens the nested JSON response into rows for the sheet.
function grabPositionsUS(wID, wName, seID, seName, kgID, date, accessToken) {
  const headers = {
    Authorization: 'Bearer ' + accessToken
  };

  const props = PropertiesService.getScriptProperties();
  const positionRequest =
    props.getProperty('BASE_URL') +
    '/api/accounts/' + props.getProperty('ACCOUNT_ID') + '/workspaces/' +
    wID +
    '/search-data/bulk-search-results?search-engine-id=' +
    seID +
    '&number-of-results=100&ranking-mode=classic&search-term-group-id[]=' +
    kgID +
    '&period=' +
    date;

  Logger.log(positionRequest);

  const requestOptions = {
    method: 'get',
    headers: headers,
    muteHttpExceptions: true
  };

  const response = UrlFetchApp.fetch(positionRequest, requestOptions);
  const responseText = response.getContentText();
  const parsed = JSON.parse(responseText);
  const positionData = parsed.data || {};

  let finalTable = [];

  for (let term in positionData) {
    if (positionData.hasOwnProperty(term)) {
      const st = positionData[term].searchTerm;
      let previousPosition = null;

      if (positionData[term].results && positionData[term].results.length > 0) {
        for (let result of positionData[term].results) {
          const url = result.url || '';
          const feat = result.feature || '';
          const pos = result.position !== null && result.position !== undefined
            ? result.position
            : previousPosition;
          const title = result.title || '';
          const att = result.attributes ? JSON.stringify(result.attributes) : '';

          finalTable.push([
            date,
            wName,
            st,
            url,
            pos,
            feat,
            title,
            seName,
            att
          ]);

          previousPosition = pos;
        }
      } else {
        finalTable.push([
          date,
          wName,
          st,
          '',
          previousPosition,
          '',
          '',
          seName,
          ''
        ]);
      }
    }
  }

  return finalTable;
}
