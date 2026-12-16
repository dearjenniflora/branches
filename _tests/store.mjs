import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
export function store(files, filename = ':memory:') {
  const db = new DatabaseSync(filename);
  for (const file of files) db.exec(readFileSync(file, "utf8"));
  return {
    prepare(sql) {
      const statement = db.prepare(sql);
      let args = [];
      return {
        bind(...values) { args = values; return this; },
        first() { return statement.get(...args) || null; },
        all() { return { results: statement.all(...args) }; },
        run() { return { meta: statement.run(...args) }; }
      };
    },
    batch(statements) {
      db.exec("BEGIN");
      try {
        const results = statements.map(s => s.run());
        db.exec("COMMIT");
        return results;
      } catch (error) { db.exec("ROLLBACK"); throw error; }
    }
  };
}
