import * as mediasoupClient from 'mediasoup-client';
import type { WsEnvelope } from '../../shared/types';

type RemoteCb = (
  producerId: string,
  stream: MediaStream,
  kind: mediasoupClient.types.MediaKind
) => void;

type ManagerCb = {
  onLocalStream:  (stream: MediaStream) => void;
  onRemoteStream: RemoteCb;
  onRemoveStream?: (producerId: string) => void;
};

type TransportOptions = mediasoupClient.types.TransportOptions;

/**
 * Управляет WebSocket-сигналингом и mediasoup-клиентом.
 */
export function mediasoupClientManager(url: string, cb: ManagerCb) {
  const ws = new WebSocket(url);
  // колбэки produce ждут id, который сервер присылает сообщением produced
  const pendingProduce: ((result: { id: string }) => void)[] = [];

  let device       : mediasoupClient.types.Device;
  let sendTransport: mediasoupClient.types.Transport;
  let recvTransport: mediasoupClient.types.Transport;
  let localStream  : MediaStream;

  /* ---- безопасная отправка ---- */
  const send = (action: string, data: unknown = {}) => {
    const env: WsEnvelope = { action, data };
    if (ws.readyState === WebSocket.OPEN)
      ws.send(JSON.stringify(env));
    else
      ws.addEventListener('open', () => ws.send(JSON.stringify(env)), { once: true });
  };

  /* ---- входящие сообщения ---- */
  ws.onmessage = async (ev) => {
    const { action, data } = JSON.parse(ev.data) as WsEnvelope & { data: any };

    switch (action) {
      case 'routerRtpCapabilities':
        device = new mediasoupClient.Device();
        await device.load({ routerRtpCapabilities: data });
        send('createSendTransport');
        send('createRecvTransport');
        break;

      case 'createdTransport':
        await handleCreatedTransport(data);
        break;

      case 'newProducer':
        // до создания приёмного транспорта поток придёт в ответ на getProducers
        if (!recvTransport) break;
        send('consume', {
          producerId: data.producerId,
          rtpCapabilities: device.rtpCapabilities
        });
        break;

      case 'consumed':
        await handleConsumed(data);
        break;

      case 'produced':
        pendingProduce.shift()?.({ id: data.producerId });
        break;

      case 'producerClosed':
        cb.onRemoveStream?.(data.producerId);
        break;
    }
  };

  /* ---- создание транспорта ---- */
  async function handleCreatedTransport(
    payload: TransportOptions & { direction: 'send' | 'recv' }
  ) {
    const { direction, ...opts } = payload;

    const transport =
      direction === 'send'
        ? device.createSendTransport(opts)
        : device.createRecvTransport(opts);

    transport.on('connect', ({ dtlsParameters }, ok) => {
      send('connectTransport', { direction, dtlsParameters });
      ok();
    });

    if (direction === 'send') {
      transport.on('produce', ({ kind, rtpParameters }, ok) => {
        pendingProduce.push(ok);
        send('produce', { kind, rtpParameters });
      });
      sendTransport = transport;
      produceLocal().catch(e => console.error('Не удалось отправить камеру/микрофон', e));
    } else {
      recvTransport = transport;
      send('getProducers');
    }
  }

  /* ---- локальное A/V ---- */
  async function produceLocal() {
    localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    cb.onLocalStream(localStream);

    for (const track of localStream.getTracks()) {
      await sendTransport.produce({ track });
    }
  }

  /* ---- приём удалённого ---- */
  async function handleConsumed({
    id, kind, producerId, rtpParameters
  }: {
    id: string;
    kind: mediasoupClient.types.MediaKind;
    producerId: string;
    rtpParameters: mediasoupClient.types.RtpParameters;
  }) {
    const consumer = await recvTransport.consume({ id, producerId, kind, rtpParameters });
    await consumer.resume();
    cb.onRemoteStream(producerId, new MediaStream([consumer.track]), kind);
  }

  /* ---- публичный API ---- */
  return {
    connect: () => {
      if (ws.readyState === WebSocket.OPEN)
        send('getRouterRtpCapabilities');
      else
        ws.addEventListener('open', () => send('getRouterRtpCapabilities'), { once: true });
    },
    close: () => {
      ws.close();
      localStream?.getTracks().forEach(t => t.stop());
    }
  };
}
