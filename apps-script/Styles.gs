/**
 * Cell styling helpers for BuildSheet.gs.
 * Mirrors scripts/styles.py, adapted to Sheets' Range API (RGB only, no alpha;
 * pixel-based column widths and row heights instead of Excel's units).
 */

function hexColor_(argbOrRgb) {
  var s = argbOrRgb.replace('#', '');
  if (s.length === 8) s = s.substring(2); // strip ARGB alpha prefix if present
  return '#' + s;
}

function ptToPx_(pt) {
  return Math.round(pt * 4 / 3);
}

function excelColToPx_(charWidth) {
  return Math.round(charWidth * 7);
}

/** Blends a hex color toward white by `amount` (0 = unchanged, 1 = white). Used for auto-generated subzone header shades. */
function lighten_(hex, amount) {
  var h = hexColor_(hex).replace('#', '');
  var r = parseInt(h.substring(0, 2), 16);
  var g = parseInt(h.substring(2, 4), 16);
  var b = parseInt(h.substring(4, 6), 16);
  var mix = function (c) { return Math.round(c + (255 - c) * amount); };
  var toHex = function (c) { return ('0' + c.toString(16)).slice(-2); };
  return '#' + toHex(mix(r)) + toHex(mix(g)) + toHex(mix(b));
}

function applyCellStyle_(range, opts) {
  opts = opts || {};
  range.setFontFamily('Arial');
  range.setFontSize(opts.fontSize || 9);
  range.setFontWeight(opts.bold ? 'bold' : 'normal');
  range.setFontColor(opts.fontColor ? hexColor_(opts.fontColor) : '#000000');
  if (opts.fill) range.setBackground(hexColor_(opts.fill));
  range.setHorizontalAlignment(opts.align === 'left' ? 'left' : 'center');
  range.setVerticalAlignment('middle');
  range.setWrap(true);
  range.setBorder(true, true, true, true, false, false, hexColor_('B8CCE4'), SpreadsheetApp.BorderStyle.SOLID);
}

function setCell_(sheet, r, c, value, opts) {
  opts = opts || {};
  var range = sheet.getRange(r, c);
  range.setValue(value);
  applyCellStyle_(range, opts);
  if (opts.height) sheet.setRowHeight(r, ptToPx_(opts.height));
  return range;
}

function mergeRow_(sheet, r, c1, c2, value, opts) {
  opts = opts || {};
  var range = sheet.getRange(r, c1, 1, c2 - c1 + 1);
  range.merge();
  range.setValue(value);
  applyCellStyle_(range, opts);
  if (opts.height) sheet.setRowHeight(r, ptToPx_(opts.height));
}

/** Writes one data row of plain (unmerged) cells; centerCols is a 1-indexed column list. */
function writeRow_(sheet, r, vals, bgHex, centerCols) {
  for (var c = 0; c < vals.length; c++) {
    var col = c + 1;
    var isCenter = centerCols.indexOf(col) !== -1;
    setCell_(sheet, r, col, vals[c], {
      fontSize: 9,
      bold: (col === 2),
      align: isCenter ? 'center' : 'left',
      fill: bgHex,
      height: 15,
    });
  }
}
