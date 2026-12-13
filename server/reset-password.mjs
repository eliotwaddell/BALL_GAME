#!/usr/bin/env node
// Reset a player's password. Stop the server first (it keeps accounts in memory), then:
//   node server/reset-password.mjs <username> <new-password>
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const [name, pw] = process.argv.slice(2);
if (!name || !pw || pw.length < 8) { console.error('Usage: node server/reset-password.mjs <username> <new-password (8+ chars)>'); process.exit(1); }
const file = path.resolve(process.env.DATA_DIR || 'server-data', 'db.json');
const db = JSON.parse(fs.readFileSync(file, 'utf8'));
const u = db.users[name.toLowerCase()];
if (!u) { console.error(`No account called ${name}`); process.exit(1); }
u.salt = crypto.randomBytes(16).toString('base64');
u.hash = crypto.scryptSync(pw, u.salt, 64, { N: 16384, r: 8, p: 1 }).toString('base64');
for (const [k, s] of Object.entries(db.sessions)) if (s.user === name.toLowerCase()) delete db.sessions[k]; // sign out everywhere
fs.writeFileSync(file + '.tmp', JSON.stringify(db));
fs.renameSync(file + '.tmp', file);
console.log(`Password for ${u.name} reset. Start the server again.`);
