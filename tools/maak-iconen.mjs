// Makes the app icons (PNG) without extra software: a red diving flag with a white diagonal.
// Run: node tools/maak-iconen.mjs
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const CRC_TABEL = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABEL[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function blok(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function maakIcoon(grootte, { afgerond }) {
  const rood = [204, 32, 39, 255];
  const wit = [255, 255, 255, 255];
  const leeg = [0, 0, 0, 0];
  const straal = afgerond ? grootte * 0.18 : 0;
  const breedte = grootte * 0.2; // width of the white stripe
  const rijen = [];
  for (let y = 0; y < grootte; y++) {
    const rij = Buffer.alloc(1 + grootte * 4);
    for (let x = 0; x < grootte; x++) {
      let kleur = rood;
      // distance to the diagonal top-left -> bottom-right
      if (Math.abs(x - y) / Math.SQRT2 < breedte / 2) kleur = wit;
      if (straal) {
        const cx = Math.min(Math.max(x, straal), grootte - straal);
        const cy = Math.min(Math.max(y, straal), grootte - straal);
        if ((x - cx) ** 2 + (y - cy) ** 2 > straal ** 2) kleur = leeg;
      }
      rij.set(kleur, 1 + x * 4);
    }
    rijen.push(rij);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(grootte, 0); ihdr.writeUInt32BE(grootte, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8 bit RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    blok('IHDR', ihdr),
    blok('IDAT', deflateSync(Buffer.concat(rijen))),
    blok('IEND', Buffer.alloc(0)),
  ]);
}

const map = new URL('../iconen/', import.meta.url);
mkdirSync(map, { recursive: true });
writeFileSync(new URL('icoon-192.png', map), maakIcoon(192, { afgerond: true }));
writeFileSync(new URL('icoon-512.png', map), maakIcoon(512, { afgerond: true }));
writeFileSync(new URL('icoon-512-maskable.png', map), maakIcoon(512, { afgerond: false }));
console.log('Iconen gemaakt in iconen/');
