const path = require('path');
const express = require('express');
const helmet = require('helmet');
const config = require('./config');
const routes = require('./routes');
const { naoEncontrada, errorHandler } = require('./middleware/errorHandler');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', config.trustProxy); // atrás do Render/Cloud Run: IP real do visitante

  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        'font-src': ["'self'", 'https://fonts.gstatic.com'],
        'upgrade-insecure-requests': null, // senão o http://localhost quebra
      },
    },
  }));
  app.put('/api/livros/:id/capa', express.json({ limit: '600kb' })); // a imagem vem em base64
  app.use(express.json({ limit: '100kb' }));

  app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  app.use('/api', routes);
  app.use('/api', naoEncontrada);

  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.use(errorHandler);
  return app;
}

module.exports = createApp;
