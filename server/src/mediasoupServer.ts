import { createWorker, types as mTypes } from 'mediasoup';
import { WebSocketServer, WebSocket } from 'ws';
import { randomUUID } from 'node:crypto';
import type { WsEnvelope } from '../../shared/types.js';

const WS_OPEN = WebSocket.OPEN;

interface Client {
  id: string;
  ws: WebSocket;
  sendTransport?: mTypes.WebRtcTransport;
  recvTransport?: mTypes.WebRtcTransport;
  producers: mTypes.Producer[];
  consumers: mTypes.Consumer[];
}

export async function setupMediasoup(wss: WebSocketServer) {
  /* ---------- worker + router ---------- */
  const worker = await createWorker({
    rtcMinPort: Number(process.env.RTC_MIN_PORT || 40000),
    rtcMaxPort: Number(process.env.RTC_MAX_PORT || 40100)
  });
  const announcedIp = process.env.ANNOUNCED_IP || '127.0.0.1';
  const mediaCodecs: mTypes.RouterRtpCodecCapability[] = [
    { kind: 'audio', mimeType: 'audio/opus', clockRate: 48_000, channels: 2 },
    { kind: 'video', mimeType: 'video/VP8',  clockRate: 90_000 }
  ];
  const router = await worker.createRouter({ mediaCodecs });

  /* ---------- state ---------- */
  const clients = new Map<string, Client>();

  /* ---------- WS connection ---------- */
  wss.on('connection', (wsConn: WebSocket) => {
    const id = randomUUID();
    const client: Client = { id, ws: wsConn, producers: [], consumers: [] };
    clients.set(id, client);

    console.log(`[Server] client connected: ${id}`);

    wsConn.on('message', raw => {
      let env: WsEnvelope;
      try { env = JSON.parse(raw.toString()); }
      catch { return; }

      console.log(`[Server] ← ${client.id} / ${env.action}`);
      handleMessage(client, env).catch((e) =>
        console.error(`[Server] handleMessage error (${env.action})`, e)
      );
    });

    wsConn.on('close', () => {
      console.log(`[Server] client disconnected: ${id}`);
      cleanup(client);
    });
  });

  /* ---------- helpers ---------- */
  function send(wsConn: WebSocket, envelope: WsEnvelope) {
    if (wsConn.readyState === WS_OPEN)
      wsConn.send(JSON.stringify(envelope));
  }

  function broadcastExcept(exceptId: string, envelope: WsEnvelope) {
    for (const c of clients.values()) {
      if (c.id !== exceptId) send(c.ws, envelope);
    }
  }

  /* ---------- transport ---------- */
  async function createTransport(c: Client, dir: 'send' | 'recv') {
    const transport = await router.createWebRtcTransport({
      listenIps: [{ ip: '0.0.0.0', announcedIp }], // адрес, по которому клиенты достигают сервера
      enableUdp: true,
      enableTcp: true,
      preferUdp: true
    });

    dir === 'send' ? (c.sendTransport = transport) : (c.recvTransport = transport);

    send(c.ws, {
      action: 'createdTransport',
      data: {
        direction: dir,
        id: transport.id,
        iceParameters: transport.iceParameters,
        iceCandidates: transport.iceCandidates,
        dtlsParameters: transport.dtlsParameters
      }
    });
  }

  /* ---------- main handler ---------- */
  async function handleMessage(c: Client, { action, data }: WsEnvelope) {
    switch (action) {
      case 'getRouterRtpCapabilities':
        send(c.ws, { action: 'routerRtpCapabilities', data: router.rtpCapabilities });
        break;

      case 'createSendTransport':
        await createTransport(c, 'send');
        break;

      case 'createRecvTransport':
        await createTransport(c, 'recv');
        break;

      case 'connectTransport': {
        const t = data.direction === 'send' ? c.sendTransport : c.recvTransport;
        await t?.connect({ dtlsParameters: data.dtlsParameters });
        send(c.ws, { action: 'transportConnected', data: { direction: data.direction } });
        break;
      }

      case 'produce': {
        const producer = await c.sendTransport!.produce({
          kind: data.kind,
          rtpParameters: data.rtpParameters
        });
        c.producers.push(producer);

        broadcastExcept(c.id, { action: 'newProducer', data: { producerId: producer.id } });
        send(c.ws,           { action: 'produced',    data: { producerId: producer.id } });
        break;
      }

      case 'getProducers':
        // вновь подключившийся участник получает уже идущие потоки
        for (const other of clients.values()) {
          if (other === c) continue;
          for (const p of other.producers) {
            send(c.ws, { action: 'newProducer', data: { producerId: p.id } });
          }
        }
        break;

      case 'consume': {
        const producer = [...clients.values()]
          .flatMap(cl => cl.producers)
          .find(p => p.id === data.producerId);

        if (
          !producer ||
          !router.canConsume({ producerId: producer.id, rtpCapabilities: data.rtpCapabilities })
        ) break;

        const consumer = await c.recvTransport!.consume({
          producerId: producer.id,
          rtpCapabilities: data.rtpCapabilities,
          paused: false
        });

        c.consumers.push(consumer);
        send(c.ws, {
          action: 'consumed',
          data: {
            id: consumer.id,
            kind: consumer.kind,
            producerId: producer.id,
            rtpParameters: consumer.rtpParameters
          }
        });
        break;
      }

      case 'resume': {
        const con = c.consumers.find(x => x.id === data.consumerId);
        await con?.resume();
        break;
      }
    }
  }

  /* ---------- cleanup ---------- */
  function cleanup(c: Client) {
    clients.delete(c.id);
    c.producers.forEach(p => {
      broadcastExcept(c.id, { action: 'producerClosed', data: { producerId: p.id } });
      p.close();
    });
    c.consumers.forEach(co => co.close());
    c.sendTransport?.close();
    c.recvTransport?.close();
  }

  return worker;
}
