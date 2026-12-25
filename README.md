# Voxel in Blood

Um jogo de blocos em primeira pessoa, escrito em [Blood](https://github.com/anomalyco/blood) e WebAssembly. Você explora uma ilha de argila vermelha que flutua no céu, minera, constrói e fabrica.

É um jogo original: nome, blocos, cores e mundo são próprios, sem texturas nem código de outro jogo.

> A Blood está em pré-alpha e muda sem compatibilidade. O projeto fixa a versão 0.0.21 em `workspace.blood`.

## Rodar

No macOS 15 ou mais novo, com Apple Silicon e as ferramentas de linha de comando do Xcode:

```sh
curl -fsSLO https://github.com/anomalyco/blood/raw/HEAD/tools/install/install.sh
sh install.sh --version 0.0.21
brew install llvm lld   # o clang da Apple não gera WebAssembly
```

Compile e abra <http://127.0.0.1:3000>:

```sh
./build.sh
dist/servidor
```

`PORTA=8080 dist/servidor` usa outra porta.

## Jogar

Precisa de teclado e de um navegador com WebGL 2.

| Controle | Ação |
|---|---|
| WASD | andar |
| Mouse ou setas | olhar |
| Espaço / Shift | pular / correr |
| Botão esquerdo ou F | minerar (segure) |
| Botão direito ou G | construir |
| 1 a 8 ou roda | escolher bloco |
| C | fabricar o bloco escolhido |
| Esc | pausar |

| Receita | Material | Rende |
|---|---|---|
| Tijolo | 1 argila + 1 basalto | 2 |
| Lanterna | 1 cristal + 1 tronco | 2 |

Um dia dura cinco minutos. Os cristais ficam no fundo da ilha, e quem cai dela volta ao centro. O mundo é salvo no navegador ao pausar e a cada cinco segundos.
