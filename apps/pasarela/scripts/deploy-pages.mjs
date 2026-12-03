// Publica la pasarela en GitHub Pages: construye la app y sube el resultado a la rama gh-pages.
// Uso: npm run deploy:pages   (desde apps/pasarela, con permiso de escritura en el repositorio)
// No usa GitHub Actions: subir workflows exige un token con el permiso `workflow`.
import { execSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PUBLIC_URL = process.env.VITE_PUBLIC_URL ?? "https://carlosfigueroav.github.io/MxT/";
const run = (cmd, opts = {}) => execSync(cmd, { stdio: "inherit", ...opts });
const read = (cmd) => execSync(cmd, { encoding: "utf8" }).trim();

const remote = read("git remote get-url origin");
const name = read("git config user.name");
const email = read("git config user.email");
const source = read("git rev-parse --short HEAD");
const out = mkdtempSync(join(tmpdir(), "truway-pay-pages-"));

run(`npx tsc --noEmit`);
run(`npx vite build --outDir "${out}" --emptyOutDir`, { env: { ...process.env, VITE_PUBLIC_URL: PUBLIC_URL } });
writeFileSync(join(out, ".nojekyll"), "");

const git = (args) => run(`git ${args}`, { cwd: out });
git("init -q -b gh-pages");
git(`-c user.name="${name}" -c user.email="${email}" add -A`);
git(`-c user.name="${name}" -c user.email="${email}" commit -q -m "deploy: Truway Pay desde ${source}"`);
git(`push -q --force "${remote}" gh-pages`);
console.log(`\nPublicado: ${PUBLIC_URL} (puede tardar 1 o 2 minutos en actualizarse)`);
