/** Drizzle Kit: `npm run db:generate` (migrace z schématu, bez DB) a `npm run db:migrate` (potřebuje DATABASE_URL). */
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/lib/server/db/schema.ts",
  out: "./db/migrations",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
  strict: true,
  verbose: true,
});
