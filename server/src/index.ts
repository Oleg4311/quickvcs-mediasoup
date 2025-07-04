import 'dotenv/config';
import express from 'express';
import { createServer } from 'http';
import { WebSocketServer } from 'ws';
import { setupMediasoup } from './mediasoupServer.js';

/* ловим все непойманные ошибки — сразу видно в консоли */
process.on('unhandledRejection', (err) => console.error('[UNHANDLED]', err));
process.on('uncaughtException',  (err) => console.error('[UNCAUGHT]',  err));

const app = express();
const httpServer = createServer(app);
const wss = new WebSocketServer({ server: httpServer });

setupMediasoup(wss)
  .then(() => console.log('Mediasoup SFU ready'))
  .catch((e) => console.error('Mediasoup init failed', e));

const PORT = process.env.LISTEN_PORT || 3001;
httpServer.listen(PORT, () => console.log(`Signalling server on :${PORT}`));
