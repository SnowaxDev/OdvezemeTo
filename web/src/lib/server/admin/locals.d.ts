/* Typ pro Astro.locals – přihlášený admin (nastavuje src/middleware.ts). */
declare namespace App {
  interface Locals {
    admin?: { email: string };
  }
}
