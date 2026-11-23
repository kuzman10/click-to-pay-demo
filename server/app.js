'use strict';

const express = require('express');
const { ApiError } = require('./errors');
const { createRepository } = require('./repository');
const sdk = require('./sdk');

/**
 * Creates the Express application with the REST API.
 * `mountClient` adds the React client (Vite in development, the built files in production);
 * the API tests leave it out.
 */
function createApp({ repository = createRepository(), env = process.env, mountClient } = {}) {
  const app = express();
  app.disable('x-powered-by');

  app.use(express.json({ limit: '50kb' }));

  // Netcetera Click to Pay SDK from the npm package (UMD build, not *.es.js).
  app.get('/vendor/click-to-pay-sdk.js', (request, response) => response.sendFile(sdk.scriptPath));

  app.use(require('./routes/products')(repository));
  app.use(require('./routes/cart')(repository));
  app.use(require('./routes/payment')(repository));
  app.use(require('./routes/views')(repository));
  app.use(require('./routes/config')(env));

  if (mountClient) mountClient(app);

  app.use((request, response) => {
    response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Resource not found.' } });
  });

  // Express recognizes an error handler only by its four parameters, so `next` must stay.
  app.use((error, request, response, next) => {
    if (error instanceof ApiError) {
      return response.status(error.status).json({ error: { code: error.code, message: error.message } });
    }
    if (error.type === 'entity.parse.failed') {
      return response.status(400).json({ error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON.' } });
    }
    console.error(error);
    return response.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Unexpected server error.' } });
  });

  return app;
}

module.exports = { createApp };
