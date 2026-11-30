// Проверка сигналинга на настоящем mediasoup worker. Медиаданные не передаются:
// rtpParameters ниже синтетические.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { WebSocket, WebSocketServer } from 'ws';
import { setupMediasoup } from '../src/mediasoupServer.js';

function connect(url: string) {
  const ws = new WebSocket(url);
  const inbox: any[] = [];
  const waiting: (() => void)[] = [];
  ws.on('message', raw => {
    inbox.push(JSON.parse(raw.toString()));
    waiting.splice(0).forEach(f => f());
  });
  return {
    ws,
    opened: new Promise(resolve => ws.once('open', resolve)),
    send: (action: string, data: unknown = {}) => ws.send(JSON.stringify({ action, data })),
    async next(action: string): Promise<any> {
      for (;;) {
        const i = inbox.findIndex(m => m.action === action);
        if (i >= 0) return inbox.splice(i, 1)[0].data;
        await new Promise<void>(resolve => waiting.push(resolve));
      }
    }
  };
}

test('поздний участник видит существующий поток и узнаёт о его закрытии', { timeout: 20_000 }, async () => {
  const wss = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  const worker = await setupMediasoup(wss);
  const url = `ws://127.0.0.1:${(wss.address() as AddressInfo).port}`;
  try {
    const first = connect(url);
    await first.opened;
    first.send('createSendTransport');
    assert.equal((await first.next('createdTransport')).direction, 'send');
    first.send('produce', {
      kind: 'video',
      rtpParameters: {
        codecs: [{ mimeType: 'video/VP8', payloadType: 101, clockRate: 90000 }],
        encodings: [{ ssrc: 1111 }]
      }
    });
    const { producerId } = await first.next('produced');
    assert.ok(producerId);

    const late = connect(url);
    await late.opened;
    late.send('getProducers');
    assert.equal((await late.next('newProducer')).producerId, producerId);

    first.ws.close();
    assert.equal((await late.next('producerClosed')).producerId, producerId);
    late.ws.close();
  } finally {
    wss.close();
    worker.close();
  }
});
