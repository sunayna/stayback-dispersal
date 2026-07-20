/**
 * Batched sheet writer for BuildSheet.gs.
 *
 * Writing one Range property (value, font size, weight, color, background,
 * alignment, border, ...) per cell via individual Apps Script calls is slow
 * at scale — ~10 calls per cell, so ~30,000+ calls for a 100-student run
 * across all 4 sheets. SheetBuilder instead accumulates everything into
 * in-memory arrays as the sheet is built (same call pattern as before:
 * .cell() / .mergeRow() / .writeRow()) and applies it all in one flush() —
 * about a dozen bulk Range calls per sheet regardless of student count, plus
 * one merge() per merged region (title/section/group headers — a few dozen,
 * not thousands) and one setRowHeights() per contiguous run of same-height
 * rows.
 *
 * Properties that never vary per-cell in this project (font family, vertical
 * alignment, wrap, border style) are applied once over the whole range
 * instead of being tracked per-cell.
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

function SheetBuilder(sheet, numCols) {
  this.sheet = sheet;
  this.numCols = numCols;
  this.maxRow = 0;
  this.values = [];
  this.fontSizes = [];
  this.fontWeights = [];
  this.fontColors = [];
  this.backgrounds = [];
  this.hAligns = [];
  this.merges = [];
  this.rowHeights = {};
}

SheetBuilder.prototype.ensureRow_ = function (r) {
  while (this.values.length < r) {
    this.values.push(new Array(this.numCols).fill(''));
    this.fontSizes.push(new Array(this.numCols).fill(9));
    this.fontWeights.push(new Array(this.numCols).fill('normal'));
    this.fontColors.push(new Array(this.numCols).fill('#000000'));
    this.backgrounds.push(new Array(this.numCols).fill('#ffffff'));
    this.hAligns.push(new Array(this.numCols).fill('center'));
  }
  if (r > this.maxRow) this.maxRow = r;
};

/** opts: {fontSize, bold, fontColor, fill, align ('left'|'center'), height (points)}. 1-indexed r/c. */
SheetBuilder.prototype.cell = function (r, c, value, opts) {
  opts = opts || {};
  this.ensureRow_(r);
  var ri = r - 1, ci = c - 1;
  this.values[ri][ci] = value;
  this.fontSizes[ri][ci] = opts.fontSize || 9;
  this.fontWeights[ri][ci] = opts.bold ? 'bold' : 'normal';
  this.fontColors[ri][ci] = opts.fontColor ? hexColor_(opts.fontColor) : '#000000';
  if (opts.fill) this.backgrounds[ri][ci] = hexColor_(opts.fill);
  this.hAligns[ri][ci] = opts.align === 'left' ? 'left' : 'center';
  if (opts.height) this.rowHeights[r] = ptToPx_(opts.height);
  return this;
};

/** Reserves a blank spacer row with just a height, no content (e.g. an 8pt gap between sections). */
SheetBuilder.prototype.setRowHeight = function (r, heightPt) {
  this.ensureRow_(r);
  this.rowHeights[r] = ptToPx_(heightPt);
  return this;
};

SheetBuilder.prototype.mergeRow = function (r, c1, c2, value, opts) {
  opts = opts || {};
  this.cell(r, c1, value, opts);
  this.merges.push({ r: r, c1: c1, c2: c2 });
  if (opts.fill) {
    var ri = r - 1, bg = hexColor_(opts.fill);
    for (var c = c1; c <= c2; c++) this.backgrounds[ri][c - 1] = bg;
  }
  return this;
};

/** One data row of plain (unmerged) cells; centerCols is a 1-indexed column list. */
SheetBuilder.prototype.writeRow = function (r, vals, bgHex, centerCols) {
  for (var c = 0; c < vals.length; c++) {
    var col = c + 1;
    var isCenter = centerCols.indexOf(col) !== -1;
    this.cell(r, col, vals[c], {
      fontSize: 9,
      bold: (col === 2),
      align: isCenter ? 'center' : 'left',
      fill: bgHex,
      height: 15,
    });
  }
  return this;
};

/** Applies everything in bulk and freezes the given number of rows (if provided). */
SheetBuilder.prototype.flush = function (frozenRows) {
  var sheet = this.sheet;
  if (this.maxRow === 0) return;

  var range = sheet.getRange(1, 1, this.maxRow, this.numCols);
  range.setValues(this.values);
  range.setFontFamily('Arial');
  range.setFontSizes(this.fontSizes);
  range.setFontWeights(this.fontWeights);
  range.setFontColors(this.fontColors);
  range.setBackgrounds(this.backgrounds);
  range.setHorizontalAlignments(this.hAligns);
  range.setVerticalAlignment('middle');
  range.setWrap(true);
  range.setBorder(true, true, true, true, true, true, hexColor_('B8CCE4'), SpreadsheetApp.BorderStyle.SOLID);

  this.merges.forEach(function (m) {
    sheet.getRange(m.r, m.c1, 1, m.c2 - m.c1 + 1).merge();
  });

  var rowNums = Object.keys(this.rowHeights).map(Number).sort(function (a, b) { return a - b; });
  var i = 0;
  while (i < rowNums.length) {
    var startRow = rowNums[i];
    var h = this.rowHeights[startRow];
    var count = 1;
    while (i + count < rowNums.length && rowNums[i + count] === startRow + count && this.rowHeights[rowNums[i + count]] === h) {
      count++;
    }
    sheet.setRowHeights(startRow, count, h);
    i += count;
  }

  if (frozenRows !== undefined) sheet.setFrozenRows(frozenRows);
};
