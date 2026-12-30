const express = require('express');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const env = require('./config/env');
const { sequelize } = require('./models');
const routes = require('./routes');
const { errorHandler } = require('./middleware/errorHandler');

const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: env.corsOrigin, credentials: true }));
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));
if (env.nodeEnv !== 'test') {
  app.use(morgan('dev'));
}

app.get('/health', async (req, res) => {
  const health = {
    success: true,
    status: 'ok',
    service: 'Vin World ERP API',
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    database: 'connected',
  };

  try {
    await sequelize.authenticate();
    return res.status(200).json(health);
  } catch (err) {
    return res.status(503).json({
      ...health,
      success: false,
      status: 'error',
      database: 'disconnected',
    });
  }
});

app.use('/uploads', express.static(path.resolve(__dirname, '../', env.uploadDir)));
app.use('/api', routes);

app.use((req, res) => {
  res.status(404).json({ success: false, message: 'API route not found' });
});

app.use(errorHandler);

module.exports = app;
