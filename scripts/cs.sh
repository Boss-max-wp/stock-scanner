#!/bin/bash
# Cloud Shell 用的部署步驟：bash scripts/cs.sh test | rules a@gmail.com b@gmail.com | preview | live
cd "$(dirname "$0")/.." || exit 1
FB="npx firebase --project project-09790f25-9460-48d8-8f7 --non-interactive"
clear; git log -1 --format='版本 %h'
[ -d node_modules ] || npm ci --silent --no-fund --no-audit
jdk() { # 官方模擬器需要 Java 25
  [ -x /tmp/jdk/bin/java ] || { mkdir -p /tmp/jdk; curl -fsSL "https://api.adoptium.net/v3/binary/latest/25/ga/linux/x64/jre/hotspot/normal/eclipse" | tar xz -C /tmp/jdk --strip-components=1; }
  export JAVA_HOME=/tmp/jdk PATH=/tmp/jdk/bin:$PATH
}
case "$1" in
  test) npm test 2>&1 | grep -E "(pass|fail) [0-9]"; jdk
    J=/tmp/fs-emu.jar; [ -s $J ] || curl -fsS -o $J https://storage.googleapis.com/firebase-preview-drop/emulator/cloud-firestore-emulator-v1.23.0.jar
    java -jar $J --host=127.0.0.1 --port=8085 > /tmp/emu.log 2>&1 & P=$!
    sleep 8; FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 timeout 200 node --test tests/rules.test.js > /tmp/rules.log 2>&1
    kill $P; grep -E "^(✔|✖|ℹ (pass|fail))|not ok" /tmp/rules.log | cut -c1-110 ;;
  rules) ALLOWED_EMAILS="$2,$3" node scripts/lock-rules.mjs && $FB deploy --only firestore:rules 2>&1 | tail -12 ;;
  preview) npm run build 2>&1 | tail -1; $FB hosting:channel:deploy preview --only jizhang-book --expires 7d 2>&1 | tail -12 ;;
  live) npm run build 2>&1 | tail -1; $FB deploy --only hosting:jizhang-book 2>&1 | tail -12 ;;
esac
echo "=== 完成 $1 ==="
