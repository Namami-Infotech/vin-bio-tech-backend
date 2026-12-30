const { DataTypes } = require('sequelize');
const env = require('./config/env');
const { sequelize } = require('./models');
const { runSeeders } = require('./seeders/run');
const app = require('./app');

async function ensureSchemaColumns() {
  const qi = sequelize.getQueryInterface();
  const additions = [
    ['users', 'user_code', { type: DataTypes.STRING(40), allowNull: true, unique: true }],
    ['vendors', 'vendor_code', { type: DataTypes.STRING(40), allowNull: true, unique: true }],
    ['clients', 'client_code', { type: DataTypes.STRING(40), allowNull: true, unique: true }],
    ['company_settings', 'client_prefix', { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'VW-CL-' }],
    ['company_settings', 'vendor_prefix', { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'VW-VN-' }],
    ['company_settings', 'user_prefix', { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'VW-USR-' }],
  ];

  const tableCache = {};
  for (const [table, column, spec] of additions) {
    if (!tableCache[table]) {
      tableCache[table] = await qi.describeTable(table);
    }
    if (!tableCache[table][column]) {
      await qi.addColumn(table, column, spec);
      tableCache[table][column] = spec;
    }
  }
}

async function startServer() {
  try {
    await sequelize.authenticate();
    console.log('MySQL connection established successfully.');

    await sequelize.sync();
    console.log('All database tables synced successfully.');

    await ensureSchemaColumns();
    await runSeeders({ skipSync: true });

    app.listen(env.port, () => {
      console.log(`Vin World ERP API running on http://localhost:${env.port}`);
    });
  } catch (err) {
    console.error('Unable to start server:', err);
    process.exit(1);
  }
}

startServer();
