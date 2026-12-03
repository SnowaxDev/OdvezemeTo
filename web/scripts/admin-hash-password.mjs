#!/usr/bin/env node
// Vytvoří hash záložního hesla administrace pro proměnnou ADMIN_PASSWORD_HASH.
// Použití:  npm run -s admin:hash-password   (napište heslo a Enter)
//      nebo: printf '%s' 'heslo' | npm run -s admin:hash-password
// Formát: scrypt$N$r$p$salt$hash (salt a hash v base64) – stejný jako src/lib/server/admin/password.ts.
import { randomBytes, scryptSync } from "node:crypto";

const chunks = [];
if (process.stdin.isTTY) process.stderr.write("Heslo (zobrazí se při psaní, pak Enter): ");
for await (const c of process.stdin) {
  chunks.push(c);
  if (process.stdin.isTTY && c.includes(10)) break;
}
const password = Buffer.concat(chunks).toString("utf8").replace(/\r?\n$/, "");
if (password.length < 12) {
  console.error("Heslo musí mít aspoň 12 znaků.");
  process.exit(1);
}
const N = 16384, r = 8, p = 1;
const salt = randomBytes(16);
const key = scryptSync(password.normalize("NFC"), salt, 64, { N, r, p, maxmem: 128 * N * r * 2 });
console.log(`scrypt$${N}$${r}$${p}$${salt.toString("base64")}$${key.toString("base64")}`);
