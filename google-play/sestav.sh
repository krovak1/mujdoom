#!/usr/bin/env bash
set -euo pipefail
npm ci; npx cap sync android
cd android
chmod +x gradlew; ./gradlew --no-daemon bundleRelease
cp app/build/outputs/bundle/release/app-release.aab "$GITHUB_WORKSPACE/vystup-play/app.aab"
