#!/usr/bin/env bash
# Installs what the site tests need on macOS (and Linux). You can run it again at any time.
set -euo pipefail
cd "$(dirname "$0")"

NODE_MIN=20
node_major() { node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0; }

if ! command -v node >/dev/null || [ "$(node_major)" -lt "$NODE_MIN" ]; then
  if command -v brew >/dev/null; then
    echo "» Installing Node.js with Homebrew"
    brew install node
  else
    echo "Node.js $NODE_MIN or newer is missing. Install it from https://nodejs.org, then run this script again."
    exit 1
  fi
fi
echo "» Node.js $(node --version)"

command -v git >/dev/null || { echo "git is missing. Install the Xcode command line tools: xcode-select --install"; exit 1; }
if ! git lfs version >/dev/null 2>&1; then
  echo "WARNING: git-lfs is missing. Images in the \"before\" checkout will be broken."
  echo "         Install it: brew install git-lfs && git lfs install"
fi

echo "» Installing test packages (npm ci)"
npm ci --no-audit --no-fund

echo "» Installing browsers (Chromium, Firefox, WebKit)"
npx playwright install chromium firefox webkit

echo
echo "Ready. Run:  $(pwd)/run.sh compare"
