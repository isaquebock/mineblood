# Voxel in Blood

Um jogo de blocos em primeira pessoa, escrito em [Blood](https://github.com/anomalyco/blood) e WebAssembly. Você explora serras, praias e cavernas, quebra blocos, constrói e fabrica.

> **Projeto de estudo.** Não tem nenhuma ligação com a Mojang nem com a Microsoft, e não é aprovado por elas. Minecraft é marca da Mojang. Este é um jogo original: nome, código, blocos, texturas e mundo são próprios, e nada foi copiado do Minecraft.

As texturas são pintadas por código, sem nenhum arquivo de imagem.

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
| Espaço / Shift | pular ou nadar / correr |
| Botão esquerdo ou F | minerar (segure) |
| Botão direito ou G | construir |
| 1 a 9, 0, - ou roda | escolher bloco |
| C | fabricar o bloco escolhido |
| Esc | pausar |

| Receita | Material | Rende |
|---|---|---|
| Tábua | 1 tronco | 4 |
| Tijolo | 1 argila + 1 basalto | 2 |
| Lanterna | 1 cristal + 1 tronco | 2 |

Um dia dura cinco minutos. Os cristais ficam nas partes fundas, muitas vezes à mostra nas cavernas. Um buraco aberto ao lado da água se enche. O mundo é salvo no navegador ao pausar e a cada cinco segundos.

## Como funciona

A Blood cuida de tudo que é jogo; o JavaScript só lê a entrada e desenha.

| Arquivo | O que faz |
|---|---|
| [`jogo/mundo.blood`](jogo/mundo.blood) | o mundo, 256 × 64 × 256 blocos, um byte cada |
| [`jogo/ruido.blood`](jogo/ruido.blood), [`geracao.blood`](jogo/geracao.blood) | relevo, mar, dunas, neve, cavernas, cristais e árvores, a partir de uma semente |
| [`jogo/textura.blood`](jogo/textura.blood) | as texturas dos blocos, pintadas com ruído |
| [`jogo/fisica.blood`](jogo/fisica.blood) | andar, pular, nadar e bater nos blocos |
| [`jogo/mira.blood`](jogo/mira.blood) | o bloco para onde o jogador olha |
| [`jogo/acoes.blood`](jogo/acoes.blood) | minerar, construir e fabricar |
| [`jogo/malha.blood`](jogo/malha.blood) | as faces visíveis, com sombra nos cantos e luz das lanternas |
| [`jogo/exports.blood`](jogo/exports.blood) | as funções que o JavaScript chama |
| [`web/`](web) | página, entrada, efeitos e desenho em WebGL 2 |
| [`servidor/`](servidor/main.blood) | servidor de arquivos, também em Blood |

O mundo e o estado do jogador são vetores na memória do WebAssembly, que o JavaScript lê direto. O mundo salvo guarda só a semente e os blocos mudados.

## Testes

```sh
blood test jogo
```

## Limites

- Só para um jogador, sem inimigos.
- O mundo tem tamanho fixo, cercado de mar, e a água não corre.
- Não há controles de toque nem som.
