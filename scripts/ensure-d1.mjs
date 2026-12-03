// Makes sure the D1 database from wrangler.jsonc exists in the Cloudflare account
// and writes its id into wrangler.jsonc. Used by the deploy workflow, so nobody
// has to create the database or copy ids by hand.
// Needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in the environment.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const NAME = 'drzewo-genealogiczne';
const wrangler = (...args) => execFileSync('npx', ['wrangler', ...args], { encoding: 'utf8' });

let db = JSON.parse(wrangler('d1', 'list', '--json')).find(d => d.name === NAME);
if (!db) {
  console.log(`Creating D1 database ${NAME}…`);
  wrangler('d1', 'create', NAME, '--location', 'weur');
  db = JSON.parse(wrangler('d1', 'list', '--json')).find(d => d.name === NAME);
}
if (!db?.uuid) throw new Error(`D1 database ${NAME} not found after create`);

const cfg = readFileSync('wrangler.jsonc', 'utf8').replace(/"database_id":\s*"[^"]*"/, `"database_id": "${db.uuid}"`);
writeFileSync('wrangler.jsonc', cfg);
console.log(`D1 ${NAME}: ${db.uuid}`);
