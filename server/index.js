'use strict';

require('dotenv').config();

const http = require('node:http');
const path = require('node:path');
const express = require('express');
const { createApp } = require('./app');

const port = Number(process.env.PORT) || 3000;
const production = process.argv.includes('--production') || process.env.NODE_ENV === 'production';

const projectRoot = path.join(__dirname, '..');
const distDirectory = path.join(projectRoot, 'dist');

/** Production: serves the built React client and returns index.html for client-side routes. */
function mountBuiltClient(app) {
  app.use(express.static(distDirectory));

  app.get('*', (request, response, next) => {
    if (!request.accepts('html')) return next();

    response.sendFile(path.join(distDirectory, 'index.html'));
  });
}

async function start() {
  const server = http.createServer();
  let mountClient = mountBuiltClient;

  if (!production) {
    // Development: Vite compiles the React client on request and reloads it on change.
    const { createServer } = await import('vite');

    const vite = await createServer({
      configFile: path.join(projectRoot, 'vite.config.mjs'),
      server: { middlewareMode: true, hmr: { server } },
      appType: 'spa',
    });

    mountClient = (app) => app.use(vite.middlewares);
  }

  server.on('request', createApp({ mountClient }));

  server.listen(port, () => {
    const mode = production ? 'production' : 'development';
    console.log(`Click to Pay demo (${mode}): http://localhost:${port}`);
  });
}

start().catch((error) => {
  console.error(error);
  process.exit(1);
});
