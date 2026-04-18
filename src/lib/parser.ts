import * as XLSX from "xlsx";

// ─── Output types ─────────────────────────────────────────────────────────────

export type SalesRow = {
  fecha: string;
  producto: string;
  cantidad: number;
  precio_unitario: number;
  cliente: string;
  canal: string;
  medio_de_pago: string;
};

export type CostRow = {
  fecha: string;
  categoria: string;
  descripcion: string;
  monto: number;
};

type ParseResult<T> =
  | { success: true; data: T[] }
  | { success: false; errors: string[] };

// ─── Hakora file detection ─────────────────────────────────────────────────────
// Gastos file: has individual monthly sheets named "Enero", "Febrero", etc.
// Ventas file: has sheets named "Ventas" and "BD Negocio"

const MONTH_SHEETS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
] as const;

const MONTH_ISO: Record<string, string> = {
  Enero: "01", Febrero: "02", Marzo: "03",    Abril: "04",
  Mayo: "05",  Junio: "06",   Julio: "07",    Agosto: "08",
  Septiembre: "09", Octubre: "10", Noviembre: "11", Diciembre: "12",
};

// ─── Category mapping for Hakora Gastos ───────────────────────────────────────
// Maps the CATEGORÍA column value → canonical category name used by the app.

const CATEGORIA_MAP: Record<string, string> = {
  alimentos:      "Materia Prima",
  transporte:     "Transporte",
  mkt:            "Marketing",
  packaging:      "Packaging",
  cocina:         "CAPEX",
  limpieza:       "Limpieza",
  gastos_fijos:   "Gastos Fijos",
  "gastos fijos": "Gastos Fijos",
};

function mapCategoria(raw: string): string {
  return CATEGORIA_MAP[raw.trim().toLowerCase()] ?? raw.trim();
}

// ─── Excel serial → ISO date ───────────────────────────────────────────────────
// Excel stores dates as days since Dec 30 1899 (with the famous 1900-leap-year bug).
// Unix epoch = Excel serial 25569.  Works for dates after 1970.

function serialToISO(value: unknown, fallback: string): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const n = Number(value);
  if (!isNaN(n) && n > 40_000) {          // sanity-check: must be post ~2009
    const ms = (n - 25569) * 86_400 * 1_000;
    return new Date(ms).toISOString().slice(0, 10);
  }
  return fallback;
}

// ─── Shared utilities ─────────────────────────────────────────────────────────

export async function readFileAsArrayBuffer(file: File): Promise<Uint8Array> {
  const ab = await file.arrayBuffer();
  return new Uint8Array(ab);
}

function normaliseHeader(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, "_");
}

// Read all rows from a sheet as string[][] (empty cells → "")
function sheetToRows(sheet: XLSX.WorkSheet): unknown[][] {
  return XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: "",
  }) as unknown[][];
}

// ─── Hakora Gastos parser ──────────────────────────────────────────────────────
// Reads every monthly sheet (Enero–Diciembre).
// Each sheet layout (0-indexed rows):
//   Rows 0–4:  empty / title banner
//   Row  5:    "Detalle de Gastos" + month name
//   Rows 6–10: summary (Total, Máximo, Mínimo) — skipped
//   Row  11:   header → ["CATEGORÍA", "SUBCATEGORÍA", "FECHA", "DETALLE", "IMPORTE"]
//   Row  12+:  transaction data

function parseHakoraGastos(workbook: XLSX.WorkBook): ParseResult<CostRow> {
  const trimmedNames = workbook.SheetNames.map(s => s.trim());
  const allRows: CostRow[] = [];

  for (const monthName of MONTH_SHEETS) {
    // Find the sheet (trim whitespace from real sheet names like "Reporte ")
    const idx = trimmedNames.indexOf(monthName);
    if (idx === -1) continue;

    const sheet = workbook.Sheets[workbook.SheetNames[idx]];
    const rows = sheetToRows(sheet);
    const mm = MONTH_ISO[monthName];

    // Find header row by scanning for a cell that contains "CATEGOR"
    let headerIdx = -1;
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0] ?? "").trim().toUpperCase().startsWith("CATEG")) {
        headerIdx = i;
        break;
      }
    }
    if (headerIdx === -1) continue;

    // Try to detect year from the banner area above the header
    let year = "2024";
    for (let i = 0; i < headerIdx; i++) {
      for (const cell of rows[i]) {
        const n = Number(cell);
        if (n >= 2020 && n <= 2035) { year = String(n); break; }
      }
    }
    const fallback = `${year}-${mm}-15`;

    // Parse data rows
    for (let i = headerIdx + 1; i < rows.length; i++) {
      const row = rows[i];
      const categoriaRaw = String(row[0] ?? "").trim();
      const subcategoria  = String(row[1] ?? "").trim();
      const detalle       = String(row[3] ?? "").trim();
      const monto         = Number(row[4] ?? 0);

      if (!categoriaRaw || monto === 0) continue;

      const categoria   = mapCategoria(categoriaRaw);
      const descripcion = subcategoria
        ? `${subcategoria}${detalle ? " — " + detalle : ""}`
        : detalle;
      const fecha = serialToISO(row[2], fallback);

      allRows.push({ fecha, categoria, descripcion, monto });
    }
  }

  if (allRows.length === 0) {
    return {
      success: false,
      errors: ["No se encontraron filas de gastos en las hojas mensuales."],
    };
  }
  return { success: true, data: allRows };
}

// ─── Hakora Ventas parser ──────────────────────────────────────────────────────
// Reads the "Ventas" sheet.
// Layout (0-indexed):
//   Row 0:  "Ventas" title
//   Rows 1–3: metadata / instructions
//   Row 4:  header → ["", "FECHA", "PRODUCTO", "PRECIO", "CANTIDAD", "TOTAL",
//                      "COSTO", "UTILIDAD", "CANAL DE VENTA", "MEDIO DE PAGO",
//                      "DÍA", "MES", "Año", "CLIENTE", ...]
//   Row 5+: data (col 0 is always blank)

function parseHakoraVentas(workbook: XLSX.WorkBook): ParseResult<SalesRow> {
  const trimmedNames = workbook.SheetNames.map(s => s.trim());
  const ventasIdx = trimmedNames.indexOf("Ventas");
  if (ventasIdx === -1) {
    return { success: false, errors: ["No se encontró la hoja 'Ventas' en el archivo."] };
  }

  const sheet = workbook.Sheets[workbook.SheetNames[ventasIdx]];
  const rows  = sheetToRows(sheet);

  // Find header row: must contain both FECHA and PRODUCTO
  let headerIdx = -1;
  let cFecha = -1, cProducto = -1, cPrecio = -1, cCantidad = -1;
  let cCanal = -1, cMedio = -1, cCliente = -1;

  for (let i = 0; i < rows.length; i++) {
    const upper = rows[i].map(c => String(c ?? "").trim().toUpperCase());
    const fi = upper.indexOf("FECHA");
    const pi = upper.indexOf("PRODUCTO");
    if (fi !== -1 && pi !== -1) {
      headerIdx = i;
      cFecha    = fi;
      cProducto = pi;
      cPrecio   = upper.indexOf("PRECIO");
      cCantidad = upper.indexOf("CANTIDAD");
      cCanal    = upper.findIndex(h => h.startsWith("CANAL"));
      cMedio    = upper.findIndex(h => h.startsWith("MEDIO"));
      cCliente  = upper.indexOf("CLIENTE");
      break;
    }
  }

  if (headerIdx === -1) {
    return {
      success: false,
      errors: ["No se encontró la fila de encabezados en la hoja 'Ventas'."],
    };
  }

  const data: SalesRow[] = [];

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const row      = rows[i];
    const producto = String(row[cProducto] ?? "").trim();
    const cantidad = Number(row[cCantidad] ?? 0);
    const precio   = Number(row[cPrecio]   ?? 0);

    if (!producto || cantidad <= 0 || precio <= 0) continue;

    const fecha       = serialToISO(row[cFecha], "2025-01-15");
    const cliente     = cCliente  >= 0 ? String(row[cCliente]  ?? "").trim() : "";
    const canal       = cCanal    >= 0 ? String(row[cCanal]    ?? "").trim() : "";
    const medio_pago  = cMedio    >= 0 ? String(row[cMedio]    ?? "").trim() : "";

    data.push({
      fecha,
      producto,
      cantidad,
      precio_unitario: precio,
      cliente,
      canal,
      medio_de_pago: medio_pago,
    });
  }

  if (data.length === 0) {
    return { success: false, errors: ["No se encontraron filas de ventas en la hoja 'Ventas'."] };
  }
  return { success: true, data };
}

// ─── Legacy parsers (old CSV / flat-table format) ─────────────────────────────
// Kept for backward compatibility.  Expects a first-row header with known
// column names (normalised: lowercase, spaces → underscores).

const LEGACY_SALES_COLS = [
  "fecha", "producto", "cantidad", "precio_unitario",
  "cliente", "canal", "medio_de_pago",
] as const;

const LEGACY_COSTS_COLS = [
  "fecha", "categoria", "descripcion", "monto",
] as const;

function parseLegacySales(workbook: XLSX.WorkBook): ParseResult<SalesRow> {
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows  = sheetToRows(sheet);
  if (rows.length < 2) {
    return { success: false, errors: ["El archivo está vacío o sólo tiene encabezados."] };
  }

  const headers = rows[0].map(c => normaliseHeader(String(c ?? "")));
  const missing = LEGACY_SALES_COLS.filter(col => !headers.includes(col));
  if (missing.length > 0) {
    return {
      success: false,
      errors: missing.map(col => `Columna requerida ausente: "${col}"`),
    };
  }

  const ci = Object.fromEntries(headers.map((h, i) => [h, i]));
  const data: SalesRow[] = rows.slice(1)
    .filter(row => row.some(c => c !== "" && c != null))
    .map(row => ({
      fecha:           String(row[ci.fecha]           ?? ""),
      producto:        String(row[ci.producto]        ?? ""),
      cantidad:        Number(row[ci.cantidad]        ?? 0),
      precio_unitario: Number(row[ci.precio_unitario] ?? 0),
      cliente:         String(row[ci.cliente]         ?? ""),
      canal:           String(row[ci.canal]           ?? ""),
      medio_de_pago:   String(row[ci.medio_de_pago]  ?? ""),
    }));

  return { success: true, data };
}

function parseLegacyCosts(workbook: XLSX.WorkBook): ParseResult<CostRow> {
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows  = sheetToRows(sheet);
  if (rows.length < 2) {
    return { success: false, errors: ["El archivo está vacío o sólo tiene encabezados."] };
  }

  const headers = rows[0].map(c => normaliseHeader(String(c ?? "")));
  const missing = LEGACY_COSTS_COLS.filter(col => !headers.includes(col));
  if (missing.length > 0) {
    return {
      success: false,
      errors: missing.map(col => `Columna requerida ausente: "${col}"`),
    };
  }

  const ci = Object.fromEntries(headers.map((h, i) => [h, i]));
  const data: CostRow[] = rows.slice(1)
    .filter(row => row.some(c => c !== "" && c != null))
    .map(row => ({
      fecha:       String(row[ci.fecha]       ?? ""),
      categoria:   String(row[ci.categoria]   ?? ""),
      descripcion: String(row[ci.descripcion] ?? ""),
      monto:       Number(row[ci.monto]       ?? 0),
    }));

  return { success: true, data };
}

// ─── Main entry point ──────────────────────────────────────────────────────────

export function parseExcelFile(
  buffer: Uint8Array | Buffer,
  type: "sales" | "costs"
): ParseResult<SalesRow | CostRow> {
  let workbook: XLSX.WorkBook;
  try {
    // type:"array" works for both Uint8Array and Buffer in browser + Node
    workbook = XLSX.read(buffer, { type: "array", cellDates: true });
  } catch {
    return {
      success: false,
      errors: ["No se pudo leer el archivo. Verificá que sea un .xlsx o .csv válido."],
    };
  }

  if (!workbook.SheetNames.length) {
    return { success: false, errors: ["El archivo no contiene hojas de cálculo."] };
  }

  const trimmedNames = workbook.SheetNames.map(s => s.trim());

  if (type === "costs") {
    // Hakora format: workbook contains month-named sheets
    const isHakora = MONTH_SHEETS.some(m => trimmedNames.includes(m));
    if (isHakora) {
      return parseHakoraGastos(workbook) as ParseResult<SalesRow | CostRow>;
    }
    return parseLegacyCosts(workbook) as ParseResult<SalesRow | CostRow>;
  }

  // Sales file
  // Hakora format: workbook contains a "Ventas" sheet
  if (trimmedNames.includes("Ventas")) {
    return parseHakoraVentas(workbook) as ParseResult<SalesRow | CostRow>;
  }
  return parseLegacySales(workbook) as ParseResult<SalesRow | CostRow>;
}
