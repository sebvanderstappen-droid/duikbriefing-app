// Small web server to test the app on this pc and on a phone on the same wifi.
// Run: node tools/server.mjs   (or double-click "start-app.cmd")
// The folders data/ and bronnen/ are NOT served, so member lists never leave the pc.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const POORT = Number(process.env.PORT) || 8080;
const MAP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VERBODEN = ['data', 'bronnen', 'tools', '.git'];
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.csv': 'text/csv; charset=utf-8',
};

createServer(async (req, res) => {
  try {
    let pad = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (pad.endsWith('/')) pad += 'index.html';
    const vol = path.resolve(MAP, '.' + pad);
    const eersteMap = path.relative(MAP, vol).split(path.sep)[0];
    if (!vol.startsWith(MAP) || VERBODEN.includes(eersteMap) || path.basename(vol).startsWith('.')) {
      res.writeHead(403).end('Niet toegelaten');
      return;
    }
    if (!(await stat(vol)).isFile()) throw new Error('geen bestand');
    const inhoud = await readFile(vol);
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(vol)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(inhoud);
  } catch {
    res.writeHead(404).end('Niet gevonden');
  }
}).on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.log(`\nPoort ${POORT} is al in gebruik: draait de app al in een ander venster?`);
    console.log(`Open dan gewoon http://localhost:${POORT}, of sluit het andere venster en probeer opnieuw.\n`);
  } else console.log('\nDe server kon niet starten: ' + e.message + '\n');
  process.exitCode = 1;
}).listen(POORT, '0.0.0.0', () => {
  console.log('\nDuikbriefing draait. Laat dit venster open; sluit het om te stoppen.\n');
  console.log(`  Op deze pc:      http://localhost:${POORT}`);
  for (const lijst of Object.values(networkInterfaces())) {
    for (const a of lijst || []) {
      if (a.family === 'IPv4' && !a.internal) console.log(`  Op je telefoon:  http://${a.address}:${POORT}   (zelfde wifi)`);
    }
  }
  console.log('');
});
