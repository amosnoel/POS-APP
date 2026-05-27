let _ExcelJS = null;

async function getExcelJS() {
  if (!_ExcelJS) {
    const mod = await import("exceljs");
    _ExcelJS = mod.default ?? mod;
  }
  return _ExcelJS;
}

const BLUE  = "FF2563EB";
const NAVY  = "FF1E3A5F";
const LIGHT = "FFE8F0FE";
const WHITE = "FFFFFFFF";
const GRAY  = "FF64748B";
const RED   = "FFDC2626";

export async function makeWorkbook() {
  const ExcelJS = await getExcelJS();
  const wb = new ExcelJS.Workbook();
  wb.creator = "POS App";
  wb.created = new Date();
  return wb;
}

export function addCoverSheet(wb, { title, range, filters = {}, disclaimer = null }) {
  const ws = wb.addWorksheet("Info");
  ws.columns = [{ width: 32 }, { width: 64 }];

  const titleRow = ws.addRow([title]);
  titleRow.getCell(1).font = { bold: true, size: 18, color: { argb: BLUE } };
  ws.addRow([]);

  const entries = [
    ["Gjeneruar më", new Date().toLocaleString("sq-AL")],
    ["Periudha", range],
    ...Object.entries(filters)
      .filter(([, v]) => v && v !== "Të gjitha" && v !== "Të gjithë")
      .map(([k, v]) => [k, String(v)]),
  ];
  for (const [k, v] of entries) {
    const r = ws.addRow([k, v]);
    r.getCell(1).font = { bold: true, color: { argb: NAVY } };
  }

  if (disclaimer) {
    ws.addRow([]);
    const d = ws.addRow(["Shënim", disclaimer]);
    d.getCell(1).font = { bold: true, color: { argb: RED } };
    d.getCell(2).font = { italic: true, color: { argb: GRAY }, size: 10 };
    d.getCell(2).alignment = { wrapText: true };
    ws.getRow(ws.rowCount).height = 70;
  }

  return ws;
}

export function addSheet(wb, name, headers) {
  const ws = wb.addWorksheet(name);
  const r = ws.addRow(headers);
  r.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BLUE } };
    cell.font = { bold: true, color: { argb: WHITE }, size: 11 };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = { bottom: { style: "medium", color: { argb: NAVY } } };
  });
  r.height = 22;
  ws.views = [{ state: "frozen", ySplit: 1 }];
  return ws;
}

export function addDataRows(ws, rows) {
  rows.forEach((row, i) => {
    const r = ws.addRow(row);
    if (i % 2 === 1) {
      r.eachCell({ includeEmpty: true }, (cell) => {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: LIGHT } };
      });
    }
    r.eachCell((cell) => {
      cell.alignment = { ...cell.alignment, vertical: "middle" };
    });
  });
}

export function addTotalsRow(ws, values) {
  const r = ws.addRow(values);
  r.eachCell({ includeEmpty: true }, (cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
    cell.font = { bold: true, color: { argb: WHITE } };
    cell.alignment = { vertical: "middle" };
  });
  return r;
}

export function setColumnWidths(ws, widths) {
  widths.forEach((w, i) => {
    ws.getColumn(i + 1).width = w;
  });
}

export function setEurFormat(ws, colNum) {
  ws.getColumn(colNum).numFmt = '#,##0.00 "€"';
}

export function setAllFormat(ws, colNum) {
  ws.getColumn(colNum).numFmt = '#,##0 "L"';
}

export function setEurCell(ws, row, col) {
  ws.getCell(row, col).numFmt = '#,##0.00 "€"';
}

export function setAllCell(ws, row, col) {
  ws.getCell(row, col).numFmt = '#,##0 "L"';
}

export function addChartNote(ws) {
  ws.addRow([]);
  const r = ws.addRow(["Selekto të dhënat → Fut → Grafik (Insert → Chart) për të shtuar grafikun."]);
  r.getCell(1).font = { italic: true, color: { argb: GRAY }, size: 9 };
}

export async function saveWorkbook(wb, filename) {
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
