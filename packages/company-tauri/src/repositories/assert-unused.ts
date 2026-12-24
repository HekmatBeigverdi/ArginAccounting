import type { DatabaseSession } from "@argin/database";

interface TableRow { name: string }
interface ForeignKeyRow { id: number; seq: number; table: string; from: string; to: string | null }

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
    const matchingKeys = foreignKeys.filter((key) => key.table === tableName);
    const foreignKeyGroups = new Map<number, ForeignKeyRow[]>();
    for (const key of matchingKeys) {
      const group = foreignKeyGroups.get(key.id) ?? [];
      group.push(key);
      foreignKeyGroups.set(key.id, group);
    }

    for (const group of foreignKeyGroups.values()) {
      const conditions: string[] = [];
      const parameters: string[] = [];
      for (const key of group.sort((left, right) => left.seq - right.seq)) {
        const targetColumn = key.to ?? "id";
        conditions.push(
          `${quoteIdentifier(key.from)} = (SELECT ${quoteIdentifier(targetColumn)} FROM ${quoteIdentifier(tableName)} WHERE id = ? LIMIT 1)`
        );
        parameters.push(id);
      }
      const reference = await database.queryOne<{ used: number }>(
        `SELECT EXISTS(SELECT 1 FROM ${quoteIdentifier(name)} WHERE ${conditions.join(" AND ")}) AS used`,
        parameters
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
