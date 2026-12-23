# Vídeo de lançamento do DeResenha (Remotion)

Projeto separado do app: tem o próprio `package.json` e `node_modules`. Nada aqui é usado pelo site.
Roteiro, storyboard e direção de arte: [ROTEIRO.md](ROTEIRO.md).

## Rodar

```powershell
cd video
npm install
npm run audio      # gera a trilha e os efeitos (public/audio/, rápido e offline)
npm run studio     # abre o Remotion Studio
npm run render     # gera out/deresenha-lancamento.mp4 (1920x1080, 60 fps, 94 s)
npm run site       # depois do render: versão leve 720p, capa e legendas em out/site/
```

No Studio, `Lancamento` é o vídeo inteiro (com propriedades editáveis: `url`, `chamada`,
volumes). A pasta `Cenas` tem cada cena separada para mexer sem rodar tudo.

## Onde mexer

- `src/tempo.json`: início e duração de cada cena (em quadros, 60 fps; 120 quadros = 1 compasso da trilha).
- `src/cenas/*.tsx`: uma cena por arquivo.
- `src/marca/`: peças, letreiro, cores e fontes, redesenhados a partir de `src/brand` e `globals.css` do app.
  Se a marca mudar no app, atualize aqui também (o vídeo não importa nada do app, de propósito).
- `src/ui/`: botão-peça, cartão, celular, balão, varrida e utilitários de animação (molas, pulo, tremor).
- `src/narracao.json`: falas e o quadro em que cada uma começa.
- `scripts/music.mjs`: trilha e efeitos sintetizados por código (sem áudio de terceiros).
- `scripts/voz.py`: narração com voz neural pt-BR (`pip install edge-tts`, precisa de internet).
  Para refazer só algumas falas: `python scripts/voz.py p1 e1`.
- `src/legendas-en.json`: a legenda em inglês de cada fala (a de português sai da própria narração).
- `scripts/stills.mjs`: renderiza quadros soltos para revisão (`node scripts/stills.mjs 100 900 2400`).
