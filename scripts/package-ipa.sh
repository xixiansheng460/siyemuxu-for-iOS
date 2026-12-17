#!/bin/bash
# 将未签名的 .app 组装成 IPA（Payload/*.app 结构），供本地签名工具重签。
# 用法: bash scripts/package-ipa.sh <path/to/App.app> <输出IPA名(不含扩展名)>
set -euo pipefail

APP_PATH="$1"
OUT_NAME="${2:-siyemuxu-chapter2-1.0.2}"

if [[ ! -d "$APP_PATH" ]]; then
  echo "ERROR: .app 不存在: $APP_PATH"
  exit 1
fi

ROOT="$(pwd)"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

mkdir -p "$STAGE/Payload"
cp -R "$APP_PATH" "$STAGE/Payload/"

cd "$STAGE"
zip -r -q "$ROOT/$OUT_NAME.ipa" Payload
echo "==> 已生成: $ROOT/$OUT_NAME.ipa"
ls -lh "$ROOT/$OUT_NAME.ipa"
