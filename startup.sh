#!/bin/sh
set -eu
cd /workspace
node scripts/preview.mjs stop || true
if [ ! -d /workspace/.cache/muhanai/.git ]; then
  mkdir -p /workspace/.cache
  if [ -d /tmp/muhanai2/.git ]; then
    git clone --depth 1 /tmp/muhanai2 /workspace/.cache/muhanai >/tmp/muhanai-clone.log 2>&1 || true
  fi
  if [ ! -d /workspace/.cache/muhanai/.git ]; then
    git clone --depth 1 https://github.com/koraussie7/MuhanAI.git /workspace/.cache/muhanai >/tmp/muhanai-clone.log 2>&1 || true
  fi
fi
export MUHANAI_REPO=/workspace/.cache/muhanai
if curl -sf -o /dev/null --max-time 2 http://127.0.0.1:8080/; then
  exit 0
fi
npm run dev >>/tmp/app-startup.log 2>&1 &
