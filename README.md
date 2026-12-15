# ONA NE ANNA

Версия: 0.5.0

Портфолио фотографа Анны Михайловой на HTML, Tailwind CSS и JavaScript. Сборка через Vite.

Перед установкой задайте `NODE_AUTH_TOKEN` с правом GitHub `read:packages`. Установите зависимости командой `npm ci` и запустите `npm run dev`. Для просмотра с телефона откройте адрес из строки `Mobile:` в той же сети Wi-Fi.

Команда `npm run build` собирает сайт в `dist/`, а `npm run preview` запускает локальный просмотр сборки.

Шрифт ONA Gothic устанавливается вместе с зависимостями. Для обновления выполните `npm install -D github:d1eruki/ONAGothic#v0.1.1`, заменив тег на нужную версию, и сохраните изменения в `package.json` и `package-lock.json`.

Команда `npm run content` обновляет `content-manifest.json` по атрибутам `data-content` и фотографиям из `src/main.js`. Сборка делает это автоматически. Сохраняйте манифест в Git вместе с исходниками.
