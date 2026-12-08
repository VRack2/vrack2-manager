# Сборка релизов локально (macOS host)

Внутренний документ. Все команды — из корня репозия, хост — Apple Silicon macOS.
Артефакты складываются в `dist/` (gitignore): `dist/mac`, `dist/win/nsis`,
`dist/linux/deb`, `dist/linux/appimage`.

Renderer для всех платформ один: `npm run build` → `dist/renderer` (его вшивает
tauri-build в бинарь). Дальше — свои шаги под каждую ОС.

## macOS (arm64) — нативно

```bash
npm run app:build
```

Результат: `src-tauri/target/release/bundle/dmg/VRack2 Manager_<ver>_aarch64.dmg`
(+ `.app` рядом). Под подпись не кладём — сборка unsigned.

## Windows x64 — кросс-сборка zig + NSIS

Нужно: `zig`, `cargo-zigbuild`, NSIS (`brew install nsis`), LLVM (`llvm-windres`).

```bash
# windres-шим: tauri-winres ищет x86_64-w64-mingw32-windres в PATH
mkdir -p /tmp/v2-winres-shim
ln -sf /opt/homebrew/opt/llvm/bin/llvm-windres \
  /tmp/v2-winres-shim/x86_64-w64-mingw32-windres

cd src-tauri
PATH=/tmp/v2-winres-shim:$PATH cargo zigbuild --target x86_64-pc-windows-gnu --release
```

Упаковка (скрит `target/windows-x64/installer.nsi` лежит в дереве таргетов,
правится под текущую версию):

```bash
cd src-tauri/target/windows-x64
cp ../x86_64-pc-windows-gnu/release/vrack2-manager.exe "VRack2 Manager.exe"
cp ../x86_64-pc-windows-gnu/release/WebView2Loader.dll .
makensis -V2 installer.nsi
```

Результат: `src-tauri/target/windows-x64/VRack2 Manager_<ver>_x64-setup.exe`.

## Linux amd64 — docker (эмуляция amd64 на arm64)

Образ: `rust:1-bookworm` (есть в OrbStack). Скрипт `target/linux-build.sh`
(в gitignore, по сути одноразовый):

```bash
docker run --rm --platform linux/amd64 \
  -v "$PWD":/app -w /app \
  rust:1-bookworm bash /app/target/linux-build.sh
```

Содержимое скрипта:

```bash
#!/usr/bin/env bash
set -euo pipefail
apt-get update -qq
apt-get install -y -qq nodejs npm ca-certificates \
  libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev \
  libayatana-appindicator3-dev libdbus-1-dev patchelf file > /dev/null
cd /app/src-tauri
cargo build --release
# tauri CLI ставится ВНУТЬ контейнера: хостовый node_modules — под darwin
rm -rf /tmp/tcli && mkdir -p /tmp/tcli && cd /tmp/tcli
npm init -y > /dev/null
npm i --no-audit --no-fund @tauri-apps/cli@2 > /dev/null
cd /app/src-tauri
/tmp/tcli/node_modules/.bin/tauri bundle --bundles deb,appimage
```

Результат: `src-tauri/target/release/bundle/deb/*.deb` и
`.../bundle/appimage/*.AppImage`.

Замечания:
- `cargo build` вне workspace-корня: `vrack2-manager` исключена из ворспейса,
  собираться только из `src-tauri/` (без `-p`).
- `libayatana-appindicator3-dev` обязателен: tauri-CLI паникует
  «Can't detect any appindicator library» (tray-icon).
- Эмуляция amd64 медленная: apt ~10 минут, компиляция с тёплым кэшем ~1 мин.
- AppImage тащит GTK/webkit-зависимости внутрь (99 МБ) — это нормально.

## Раскладка dist/

```bash
mkdir -p dist/win/nsis dist/mac dist/linux/deb dist/linux/appimage
cp "src-tauri/target/windows-x64/VRack2 Manager_<ver>_x64-setup.exe" dist/win/nsis/
cp "src-tauri/target/release/bundle/dmg/VRack2 Manager_<ver>_aarch64.dmg" dist/mac/
cp "src-tauri/target/release/bundle/deb/"*.deb dist/linux/deb/
cp "src-tauri/target/release/bundle/appimage/"*.AppImage dist/linux/appimage/
```
