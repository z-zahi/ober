/// <reference types="node" />
/**
 * Jest stand-in for expo-sqlite. The native module only exists on a phone, so the tests run the
 * same SQL against Node's built-in SQLite instead. A database stays in memory under its name
 * until resetDatabases() runs, so a test can "close the app", open it again and find its data.
 */
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

// Jest can load this file more than once in a test file (as the mock and as a plain import),
// so the open databases live on globalThis where every copy sees the same ones.
const store = globalThis as { oberTestDatabases?: Map<string, DatabaseSync> };
const databases = (store.oberTestDatabases ??= new Map<string, DatabaseSync>());

/** expo-sqlite accepts `run(sql, a, b)` and `run(sql, [a, b])`; both become one list. */
function bindings(params: unknown[]): SQLInputValue[] {
  const list = params.length === 1 && Array.isArray(params[0]) ? params[0] : params;
  return list as SQLInputValue[];
}

export class SQLiteDatabase {
  constructor(private readonly native: DatabaseSync) {}

  async execAsync(source: string): Promise<void> {
    this.native.exec(source);
  }

  async runAsync(source: string, ...params: unknown[]) {
    const result = this.native.prepare(source).run(...bindings(params));
    return { changes: Number(result.changes), lastInsertRowId: Number(result.lastInsertRowid) };
  }

  async getFirstAsync<T>(source: string, ...params: unknown[]): Promise<T | null> {
    const row = this.native.prepare(source).get(...bindings(params));
    return row ? ({ ...row } as T) : null;
  }

  async getAllAsync<T>(source: string, ...params: unknown[]): Promise<T[]> {
    const rows = this.native.prepare(source).all(...bindings(params));
    return rows.map((row) => ({ ...row }) as T);
  }

  async withTransactionAsync(task: () => Promise<void>): Promise<void> {
    this.native.exec('BEGIN');
    try {
      await task();
      this.native.exec('COMMIT');
    } catch (error) {
      this.native.exec('ROLLBACK');
      throw error;
    }
  }

  async closeAsync(): Promise<void> {}
}

export async function openDatabaseAsync(name: string): Promise<SQLiteDatabase> {
  let native = databases.get(name);
  if (!native) {
    native = new DatabaseSync(':memory:');
    databases.set(name, native);
  }
  return new SQLiteDatabase(native);
}

/** Wipes every database, like reinstalling the app. jest.setup.ts runs it before each test. */
export function resetDatabases(): void {
  for (const native of databases.values()) native.close();
  databases.clear();
}
