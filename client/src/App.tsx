import { useRef, useState } from 'react';
import { mediasoupClientManager } from './mediasoupClient';

type Remote = { id: string; stream: MediaStream };

export default function App() {
  const localRef  = useRef<HTMLVideoElement>(null);
  const audioRef  = useRef<HTMLAudioElement>(null);

  const [remotes, setRemotes] = useState<Remote[]>([]);
  const [running, setRunning] = useState(false);

  const mgrRef = useRef<ReturnType<typeof mediasoupClientManager>>();

  /* ---------- start / stop ---------- */
  const start = () => {
    if (running) return;

    mgrRef.current = mediasoupClientManager('localhost', {
      onLocalStream : s => { if (localRef.current)  localRef.current.srcObject  = s; },
      onRemoteStream: (id, s, kind) => {
        if (kind === 'video') {
          setRemotes(r => (r.find(x => x.id === id) ? r : [...r, { id, stream: s }]));
        } else if (kind === 'audio') {
          if (audioRef.current) audioRef.current.srcObject = s;
        }
      },
      onRemoveStream: id => setRemotes(r => r.filter(x => x.id !== id))
    });

    mgrRef.current.connect();
    setRunning(true);
  };

  const stop = () => {
    mgrRef.current?.close();
    if (localRef.current) localRef.current.srcObject = null;
    if (audioRef.current) audioRef.current.srcObject = null;
    setRemotes([]);
    setRunning(false);
  };

  window.addEventListener('beforeunload', () => mgrRef.current?.close());

  /* ---------- UI ---------- */
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 24,
        textAlign: 'center'
      }}
    >
      <h2 style={{ margin: 0 }}>QuickVCS Mediasoup Demo</h2>

      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={start} disabled={running}>Start</button>
        <button onClick={stop}  disabled={!running}>Stop</button>
      </div>

      {/* локальный кадр */}
      <video
        ref={localRef}
        autoPlay
        muted
        playsInline
        width={320}
        height={240}
        style={{ background: '#000' }}
      />

      {/* скрытый <audio> для всех remote-audio-tracks */}
      <audio ref={audioRef} autoPlay />

      {/* сетка remote-видео */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 16,
          justifyContent: 'center',
          marginTop: 16
        }}
      >
        {remotes.map(({ id, stream }) => (
          <video
            key={id}
            autoPlay
            playsInline
            width={320}
            height={240}
            style={{ background: '#000' }}
            ref={el => { if (el && el.srcObject !== stream) el.srcObject = stream; }}
          />
        ))}
      </div>
    </div>
  );
}
