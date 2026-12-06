import fs from 'node:fs';
import path from 'node:path';

function loadJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return null; }
}

const root = path.resolve(import.meta.dirname, '..');
const contracts = [
  ['canvas/data', loadJson(path.join(root, 'test', 'snapshots', 'canvas-data.json'))],
  ['posts', loadJson(path.join(root, 'test', 'snapshots', 'posts.json'))],
  ['announcement', loadJson(path.join(root, 'test', 'snapshots', 'announcement.json'))],
  ['skills', loadJson(path.join(root, 'test', 'snapshots', 'skills.json'))],
];

function stableShape(value) {
  if (Array.isArray(value)) return value.length ? stableShape(value[0]) : [];
  if (value && typeof value === 'object') {
    return Object.keys(value).sort().reduce((result, key) => { result[key] = stableShape(value[key]); return result; }, {});
  }
  return typeof value;
}

let failed = false;
for (const [name, snapshot] of contracts) {
  if (!snapshot) { console.error(`[contract] missing snapshot: ${name}`); failed = true; continue; }
  if (typeof snapshot.code !== 'number' || typeof snapshot.message !== 'string' || !('data' in snapshot)) {
    console.error(`[contract] invalid envelope: ${name}`); failed = true; continue;
  }
  console.log(`[contract] ${name}: ${JSON.stringify(stableShape(snapshot))}`);
}
if (failed) process.exit(1);
console.log('API contract snapshots valid.');
