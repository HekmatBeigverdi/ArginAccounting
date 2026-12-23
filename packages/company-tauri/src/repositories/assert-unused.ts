import type { DatabaseSession } from "@argin/database";

interface TableRow { name: string }
interface ForeignKeyRow { table: string; from: string; to: string | null }

function quoteIdentifier(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

export async function assertUnused(
  database: DatabaseSession,
  tableName: "companies" | "branches",
  id: string,
  ownerType: "company" | "branch"
): Promise<void> {
  const tables = await database.query<TableRow>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
  );
  for (const { name } of tables) {
    const foreignKeys = await database.query<ForeignKeyRow>(`PRAGMA foreign_key_list(${quoteIdentifier(name)})`);
    for (const key of foreignKeys) {
      if (key.table !== tableName) continue;
      const targetColumn = key.to ?? "id";
      const reference = await database.queryOne<{ used: number }>(
        `SELECT EXISTS(SELECT 1 FROM ${quoteIdentifier(name)} WHERE ${quoteIdentifier(key.from)} = (SELECT ${quoteIdentifier(targetColumn)} FROM ${quoteIdentifier(tableName)} WHERE id = ? LIMIT 1)) AS used`,
        [id]
      );
      if (reference?.used) throw new Error("این مورد به اطلاعات دیگری وابسته است و قابل حذف نیست.");
    }
  }

  const address = await database.queryOne<{ used: number }>(
    "SELECT EXISTS(SELECT 1 FROM addresses WHERE owner_type = ? AND owner_id = ?) AS used",
    [ownerType, id]
  );
  if (address?.used) throw new Error("برای این مورد نشانی ثبت شده است؛ ابتدا نشانی وابسته را حذف کنید.");
}
