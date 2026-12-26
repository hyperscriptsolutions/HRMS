import ExcelJS from "exceljs";

export async function generateExcelReport(params: {
  sheetName: string;
  title: string;
  columns: Array<{ header: string; key: string; width?: number }>;
  rows: Array<Record<string, unknown>>;
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Hyperscript Solutions HRMS";
  wb.created = new Date();

  const ws = wb.addWorksheet(params.sheetName.slice(0, 31));

  // Title Row
  ws.mergeCells(1, 1, 1, Math.max(params.columns.length, 1));
  const titleCell = ws.getCell(1, 1);
  titleCell.value = params.title;
  titleCell.font = { bold: true, size: 14, color: { argb: "FFFFFFFF" } };
  titleCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0B1E3D" },
  };
  titleCell.alignment = { vertical: "middle", horizontal: "left" };
  ws.getRow(1).height = 28;

  // Subtitle row
  ws.mergeCells(2, 1, 2, Math.max(params.columns.length, 1));
  const subCell = ws.getCell(2, 1);
  subCell.value = `Hyperscript Solutions Pvt. Ltd. | Generated: ${new Date().toISOString().slice(0, 10)}`;
  subCell.font = { italic: true, size: 9, color: { argb: "FF475569" } };
  ws.getRow(2).height = 18;

  // Header Row
  const headerRow = ws.getRow(4);
  params.columns.forEach((col, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = col.header;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0284C7" },
    };
    cell.alignment = { vertical: "middle", horizontal: "left" };
    cell.border = {
      top: { style: "thin", color: { argb: "FFCBD5E1" } },
      bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
      left: { style: "thin", color: { argb: "FFCBD5E1" } },
      right: { style: "thin", color: { argb: "FFCBD5E1" } },
    };
    ws.getColumn(idx + 1).width = col.width || 18;
  });
  headerRow.height = 22;

  // Data Rows
  params.rows.forEach((rowData, rIdx) => {
    const row = ws.getRow(5 + rIdx);
    params.columns.forEach((col, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      const val = rowData[col.key];
      cell.value = (val ?? "") as ExcelJS.CellValue;
      cell.font = { size: 10, color: { argb: "FF1E293B" } };
      if (rIdx % 2 === 1) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF8FAFC" },
        };
      }
      cell.border = {
        bottom: { style: "hair", color: { argb: "FFE2E8F0" } },
      };
    });
  });

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
