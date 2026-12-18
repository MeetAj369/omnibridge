import 'dotenv/config';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import { WebSocketServer } from 'ws';
import { connectDatabase } from './config/db.js';
import { createApiRouter } from './routes/api.js';
import { attachOmniHub } from './sockets/hub.js';
import { getLanAddresses } from './utils/network.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 5000);
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || '*';

const app = express();
app.set('trust proxy', 1);
app.use(cors({ origin: CLIENT_ORIGIN === '*' ? true : CLIENT_ORIGIN }));
app.use(express.json({ limit: '5mb' }));

const server = http.createServer(app);
const io = new Server(server, {
  pingInterval: 15000,
  pingTimeout: 25000,
  destroyUpgrade: false,
  cors: {
    origin: CLIENT_ORIGIN === '*' ? true : CLIENT_ORIGIN,
    methods: ['GET', 'POST']
  }
});

const hubRuntime = attachOmniHub(io);
const agentWss = new WebSocketServer({ noServer: true });

server.on('upgrade', (req, socket, head) => {
  if (req.url && req.url.startsWith('/agent-ws')) {
    try {
      agentWss.handleUpgrade(req, socket, head, (ws) => {
        hubRuntime.handleRawAgentConnection(ws, req);
      });
    } catch {
      socket.destroy();
    }
    return;
  }
  if (!req.url || !req.url.startsWith('/socket.io')) {
    socket.destroy();
  }
});

app.use('/api', createApiRouter(hubRuntime));

const clientDistPath = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDistPath)) {
  app.use(
    express.static(clientDistPath, {
      maxAge: '7d',
      setHeaders: (res, filePath) => {
        if (!filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      }
    })
  );
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
    res.setHeader('Cache-Control', 'no-cache');
    return res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

async function bootstrap() {
  const db = await connectDatabase();
  const lan = getLanAddresses();

  server.listen(PORT, '0.0.0.0', () => {
    console.log('\n==================================================');
    console.log('  OmniBridge Core Server Online');
    console.log(`  Local API     : http://localhost:${PORT}`);
    console.log(`  LAN IP        : ${lan.primary}`);
    console.log(`  Database Mode : ${db.mode.toUpperCase()}${db.connected ? ' (Connected)' : ''}`);
    if (db.error) console.log(`  DB Note       : ${db.error}`);
    console.log('==================================================\n');
  });
}

bootstrap();
