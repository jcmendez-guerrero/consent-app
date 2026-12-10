import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getPool } from "./pool.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.join(__dirname, "migrations");

async function run() {
  const pool = await getPool();
  const client = await pool.connect();

  await client.query(`
    CREATE TABLE IF NOT EXISTS __migrations (
      filename varchar(255) PRIMARY KEY,
      applied_en timestamptz(3) NOT NULL DEFAULT now()
    )
  `);
  const result = await client.query("SELECT filename FROM __migrations");
  const applied = new Set(result.rows.map((r) => r.filename));

  const files = readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const file of files) {
    if (applied.has(file)) {
      console.log(`(ya aplicada) ${file}`);
      continue;
    }
    console.log(`aplicando ${file}...`);
    const contents = readFileSync(path.join(migrationsDir, file), "utf8");

    await client.query("BEGIN");
    try {
      await client.query(contents);
      await client.query("INSERT INTO __migrations (filename) VALUES ($1)", [
        file,
      ]);
      await client.query("COMMIT");
      console.log(`  ✓ ${file}`);
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    }
  }

  console.log("Migraciones al día.");
  client.release();
  await pool.end();
}

run().catch((err) => {
  console.error("Error ejecutando migraciones:", err);
  process.exit(1);
});
