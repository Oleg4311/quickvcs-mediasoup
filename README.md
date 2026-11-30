# QuickVCS Mediasoup

Минимальная видеосвязь на WebRTC: SFU-сервер на mediasoup пересылает камеру и микрофон участников, клиент на React показывает всех в одной общей комнате.

Демонстрационный проект, написан в июле 2025 года (по датам коммитов). Автор — Олег ([Oleg4311](https://github.com/Oleg4311)), full-stack разработчик. Доработки декабря 2026 года (исправление сигналинга, настройки, тест, CI) сделаны с помощью Claude Code; состояние до них отмечено тегом `original`.

![Вкладка второго участника](docs/screenshot.png)

*Снимок запущенного приложения с тестовой камерой Chromium вместо настоящей: сверху своё видео, снизу полученное от другой вкладки.*

## Стек

- Сервер: Node.js, TypeScript, mediasoup 3.16, WebSocket (`ws`).
- Клиент: React 18, TypeScript, Vite, mediasoup-client 3.12.
- Кодеки: Opus, VP8.

## Запуск

Нужны Node.js 22 и pnpm 10. При установке mediasoup скачивает готовый worker; если для вашей системы его нет, собирает из исходников (нужны Python 3 с pip, компилятор C++ и make; сборка занимает несколько минут).

```bash
corepack enable
pnpm install
pnpm dev:server   # сигналинг на порту 3001
pnpm dev:client   # http://localhost:5173
```

Откройте <http://localhost:5173> в двух вкладках, нажмите **Start** и разрешите доступ к камере и микрофону.

### Настройки

| Переменная | Где | По умолчанию | Назначение |
|------------|-----|--------------|------------|
| `LISTEN_PORT` | `server/.env` | `3001` | порт WebSocket |
| `ANNOUNCED_IP` | `server/.env` | `127.0.0.1` | адрес сервера, который получают клиенты |
| `RTC_MIN_PORT`, `RTC_MAX_PORT` | `server/.env` | `40000`, `40100` | порты медиатрафика |
| `VITE_SIGNALLING_URL` | `client/.env` | `ws://<хост страницы>:3001` | адрес сигналинга |

Примеры лежат в `server/.env.example` и `client/.env.example`.

## Тесты

`pnpm test` запускает настоящий mediasoup worker и проверяет сигналинг: поздно подключившийся участник получает уже идущий поток и узнаёт о его закрытии. Параметры потока в тесте синтетические, медиаданные не передаются. CI выполняет проверку типов, сборку и этот тест.

## Ограничения

- Проверено только локально: две вкладки Chromium с тестовой камерой и микрофоном, сервер в Docker; видео приходило в обе стороны, звуковой поток подключался (на слух не проверялся). В сети между разными машинами не проверялось.
- В версии июля 2025 года медиа между участниками не передавалось: сервер неверно передавал DTLS-параметры в `transport.connect`. Исправлено.
- Одна общая комната, нет авторизации: любой, кто достаёт до порта, видит всех.
- Нет TURN/STUN, HTTPS/WSS. Камера в браузере доступна только на `localhost` или по HTTPS.
- Нет переподключения, списка участников, записи и обработки ошибок в интерфейсе.

## English

A minimal WebRTC video room: a mediasoup SFU with WebSocket signalling and a React client (July 2025 demo). `pnpm install`, then `pnpm dev:server` and `pnpm dev:client`, and open two tabs. The signalling test uses a real mediasoup worker with synthetic RTP parameters; media was verified only locally between two Chromium tabs with a fake camera (a DTLS bug that prevented media flow in the original code was fixed). Single room, no auth, no TURN, no HTTPS.
