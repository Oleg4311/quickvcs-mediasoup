# QuickVCS-Mediasoup

Минимальная многопользовательская ВКС-система на WebRTC + SFU.

## Стек
- **Server**: Node.js, TypeScript, mediasoup, WebSocket
- **Client**: React, TypeScript, mediasoup-client
- **Signal**: WebSocket
- **Codecs**: Opus (audio), VP8 (video)

## Запуск

### 1. Установить Node.js >= 18 и pnpm
```bash
corepack enable
corepack prepare pnpm@latest --activate
```

### 2. Клонировать / скачать архив
```bash
cd quickvcs-mediasoup
pnpm install -r
```

### 3. Запустить сервер
```bash
pnpm --filter quickvcs-server dev
```

### 4. Запустить клиент
```bash
pnpm --filter quickvcs-client dev
```

### 5. Проверка
- Открыть http://localhost:5173 в двух вкладках браузера.
- Камера/микро доступ — разрешить.
- В каждой вкладке нажать **Join** — увидите своё видео и поток из другой вкладки.

## Что реализовано
- SFU (mediasoup) пересылает треки между участниками.
- Сигналинг через WebSocket.
- Отправка одного локального и получение одного удалённого потока.

## Что не реализовано
TURN/STUN, авторизация, запись, >1 удалённого потока. Добавляется при необходимости.
