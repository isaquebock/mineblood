#!/bin/sh
# Builds dist/: the server and the game. One build at a time: Blood locks the workspace while it compiles.
set -eu
cd "$(dirname "$0")"
export PATH="$HOME/.blood/bin:$PATH"
mkdir -p dist/web

blood build server.main -o dist/server

# Apple's clang cannot emit WebAssembly; on macOS we use Homebrew's LLVM.
if command -v brew >/dev/null 2>&1; then
  : "${BLOOD_CC:=$(brew --prefix llvm)/bin/clang}"
  : "${BLOOD_WASM_LD:=$(brew --prefix lld)/bin/wasm-ld}"
  export BLOOD_CC BLOOD_WASM_LD
fi
blood build game.raiz --emit cdylib --target wasm32-unknown-unknown -o dist/web/game.wasm
cp web/* dist/web/
