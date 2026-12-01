import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Endpoints de leitura de notas fiscais por IA desativados nesta versão focada em vitrine
  app.all('/api/notas', (_req, res) => {
    res.status(403).json({
      error: 'Funcionalidade desativada nesta versão.',
    });
  });

  app.all('/api/notas/*', (_req, res) => {
    res.status(403).json({
      error: 'Funcionalidade desativada nesta versão.',
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Vitra | Skina do Pão rodando em http://localhost:${PORT}`);
  });
}

startServer();
