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

## Como funciona

A Blood cuida de tudo que é jogo; o JavaScript só lê a entrada e desenha.

| Arquivo | O que faz |
|---|---|
| [`jogo/mundo.blood`](jogo/mundo.blood) | o mundo, 128 × 64 × 128 blocos, um byte cada |
| [`jogo/ruido.blood`](jogo/ruido.blood), [`geracao.blood`](jogo/geracao.blood) | a ilha, os cristais e as árvores, a partir de uma semente |
| [`jogo/fisica.blood`](jogo/fisica.blood) | andar, pular, cair e bater nos blocos |
| [`jogo/mira.blood`](jogo/mira.blood) | o bloco para onde o jogador olha |
| [`jogo/acoes.blood`](jogo/acoes.blood) | minerar, construir e fabricar |
| [`jogo/malha.blood`](jogo/malha.blood) | as faces visíveis, com sombra nos cantos e luz das lanternas |
| [`jogo/exports.blood`](jogo/exports.blood) | as funções que o JavaScript chama |
| [`web/`](web) | página, entrada e desenho em WebGL 2 |
| [`servidor/`](servidor/main.blood) | servidor de arquivos, também em Blood |

O mundo e o estado do jogador são vetores na memória do WebAssembly, que o JavaScript lê direto. O mundo salvo guarda só a semente e os blocos mudados.

## Testes

```sh
blood test jogo
```

## Limites

- Só para um jogador, sem inimigos nem água.
- A ilha tem tamanho fixo.
- Não há controles de toque nem som.
