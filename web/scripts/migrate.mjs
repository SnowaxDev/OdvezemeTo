#!/usr/bin/env node
// Migrace databáze při buildu na Vercelu (skript "vercel-build"). Bez DATABASE_URL se přeskočí.
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { migrate } from "drizzle-orm/neon-http/migrator";

const url = process.env.DATABASE_URL;
if (!url) {
  console.log("[migrace] DATABASE_URL není nastavená – přeskočeno.");
} else {
  await migrate(drizzle(neon(url)), { migrationsFolder: "db/migrations" });
  console.log("[migrace] databáze je aktuální.");
}
