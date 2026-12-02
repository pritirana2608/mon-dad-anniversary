'use strict';

const readline = require('node:readline/promises');
const { stdin: input, stdout: output } = require('node:process');
const { hashPassword } = require('../lib/auth');
const { ADMIN_CONFIG_PATH, writeJson } = require('../lib/data-store');

async function main() {
  const cliArg = process.argv[2];
  let newPassword = cliArg;

  if (!newPassword) {
    const rl = readline.createInterface({ input, output });
    try {
      newPassword = await rl.question('Enter new Admin Password (minimum 4 characters): ');
    } finally {
      rl.close();
    }
  }

  if (!newPassword || newPassword.trim().length < 4) {
    console.error('Error: Password must be at least 4 characters long.');
    process.exit(1);
  }

  const clean = newPassword.trim();
  const { salt, hash } = hashPassword(clean);
  await writeJson(ADMIN_CONFIG_PATH, {
    salt,
    passwordHash: hash,
    updatedAt: new Date().toISOString()
  });

  console.log('Admin password updated successfully in data/admin-config.json.');
  console.log('Remember to commit & push data/admin-config.json if hosting on GitHub Pages.');
}

main().catch((err) => {
  console.error('Failed to update password:', err.message);
  process.exit(1);
});
