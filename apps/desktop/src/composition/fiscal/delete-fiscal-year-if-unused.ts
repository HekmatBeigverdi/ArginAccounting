import type { DatabaseExecutor, DatabaseSession } from "@argin/database";

export type DeleteFiscalYearResult = "deleted" | "not-found" | "has-invoices" | "has-documents";

interface ExistsRow {
  found: number;
}

async function hasRows(session: DatabaseSession, sql: string, parameters: readonly string[]): Promise<boolean> {
  const row = await session.queryOne<ExistsRow>(sql, parameters);
  return row?.found === 1;
}

export function deleteFiscalYearIfUnused(
  database: DatabaseExecutor,
  fiscalYearId: string,
): Promise<DeleteFiscalYearResult> {
  return database.transaction(async (session) => {
    const year = await session.queryOne<{ id: string }>(
      "SELECT id FROM fiscal_years WHERE id = ?",
      [fiscalYearId],
    );
    if (!year) return "not-found";

    const hasInvoices = await hasRows(session, `
      SELECT EXISTS (
        SELECT 1 FROM sales_documents
        WHERE fiscal_year_id = ? AND document_type = 'sales-invoice'
        UNION ALL
        SELECT 1 FROM purchase_documents
        WHERE fiscal_year_id = ? AND document_type = 'supplier-invoice'
      ) AS found
    `, [fiscalYearId, fiscalYearId]);
    if (hasInvoices) return "has-invoices";

    const documentQueries = [
      "SELECT EXISTS (SELECT 1 FROM sales_documents WHERE fiscal_year_id = ?) AS found",
      "SELECT EXISTS (SELECT 1 FROM purchase_documents WHERE fiscal_year_id = ?) AS found",
      "SELECT EXISTS (SELECT 1 FROM journal_vouchers WHERE fiscal_year_id = ?) AS found",
      "SELECT EXISTS (SELECT 1 FROM inventory_documents WHERE fiscal_year_id = ?) AS found",
      "SELECT EXISTS (SELECT 1 FROM number_series WHERE fiscal_year_id = ?) AS found",
      "SELECT EXISTS (SELECT 1 FROM audit_entries WHERE fiscal_year_id = ?) AS found",
      "SELECT EXISTS (SELECT 1 FROM approval_requests WHERE fiscal_year_id = ?) AS found",
    ];
    for (const sql of documentQueries) {
      if (await hasRows(session, sql, [fiscalYearId])) return "has-documents";
    }

    await session.execute("DELETE FROM fiscal_periods WHERE fiscal_year_id = ?", [fiscalYearId]);
    await session.execute("DELETE FROM fiscal_years WHERE id = ?", [fiscalYearId]);
    return "deleted";
  });
}
