const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const env = require('../config/env');

async function runMigrations() {
  const sqlPath = path.resolve(__dirname, '../../../docs/DATABASE.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');

  const connection = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    multipleStatements: true,
  });

  try {
    console.log(`Running database migrations on ${env.db.host}:${env.db.port}/${env.db.name}...`);
    const normalizedSql = sql.replace(/`vin_world_erp`/g, `\`${env.db.name}\``);
    await connection.query(normalizedSql);
    console.log('Database migrations completed successfully.');
  } finally {
    await connection.end();
  }
}

if (require.main === module) {
  runMigrations()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}

module.exports = { runMigrations };
