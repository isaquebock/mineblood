#!/bin/sh
# Gera dist/: o servidor e o jogo. Um build por vez: a Blood trava o workspace enquanto compila.
set -eu
cd "$(dirname "$0")"
export PATH="$HOME/.blood/bin:$PATH"
mkdir -p dist/web

blood build servidor.main -o dist/servidor

# O clang da Apple não gera WebAssembly; no macOS usamos o LLVM do Homebrew.
if command -v brew >/dev/null 2>&1; then
  : "${BLOOD_CC:=$(brew --prefix llvm)/bin/clang}"
  : "${BLOOD_WASM_LD:=$(brew --prefix lld)/bin/wasm-ld}"
  export BLOOD_CC BLOOD_WASM_LD
fi
blood build voxel.raiz --emit cdylib --target wasm32-unknown-unknown -o dist/web/jogo.wasm
cp web/* dist/web/
