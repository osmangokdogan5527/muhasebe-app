const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs/promises');
const express = require('express');

const root = path.resolve(__dirname, '..');

async function start() {
  const app = express();
  app.disable('x-powered-by');
  app.use('/api', (_req, res) => res.sendStatus(404));

  const server = http.createServer(app);

  if (process.argv.includes('--dev')) {
    const {createServer} = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createServer({
      root,
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : {server},
      },
    });
    app.use(vite.middlewares);
  } else {
    const dist = path.join(root, 'dist');
    const html = await fs.readFile(path.join(dist, 'index.html'), 'utf8');
    app.get(['/', '/index.html'], (_req, res) => res.set('Cache-Control', 'no-cache').type('html').send(html));
    app.use(express.static(dist, {index: false}));
  }

  server.listen(Number(process.env.PORT || 3000), '0.0.0.0');
}

start().catch(error => {console.error('Uygulama sunucusu başlatılamadı.', error.message); process.exitCode = 1;});
