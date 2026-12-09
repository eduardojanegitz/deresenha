"""Gera a narração em pt-BR com voz neural (edge-tts) e grava as durações.

Uso (com edge-tts instalado: pip install edge-tts):
    python scripts/voz.py
Lê src/narracao.json, grava public/voz/<id>.mp3 e src/narracao-duracao.json (quadros a 60 fps).
"""
import asyncio, json, pathlib, sys

import edge_tts

RAIZ = pathlib.Path(__file__).resolve().parent.parent
VOZ = "pt-BR-AntonioNeural"
FPS = 60


async def gerar(item):
    com = edge_tts.Communicate(item["texto"], VOZ, rate=item.get("rate", "+6%"), pitch=item.get("pitch", "+0Hz"), boundary="WordBoundary")
    destino = RAIZ / "public" / "voz" / f"{item['id']}.mp3"
    fim = 0
    with open(destino, "wb") as f:
        async for parte in com.stream():
            if parte["type"] == "audio":
                f.write(parte["data"])
            elif parte["type"] in ("WordBoundary", "SentenceBoundary"):
                fim = max(fim, parte["offset"] + parte["duration"])
    # offset/duration vêm em unidades de 100 ns.
    return item["id"], round(fim / 1e7 * FPS) + 6


async def main():
    itens = json.loads((RAIZ / "src" / "narracao.json").read_text(encoding="utf-8"))
    so = set(sys.argv[1:])
    caminho = RAIZ / "src" / "narracao-duracao.json"
    dur = json.loads(caminho.read_text(encoding="utf-8")) if caminho.exists() else {}
    for item in itens:
        if so and item["id"] not in so:
            continue
        i, q = await gerar(item)
        dur[i] = q
        print(f"{i}: {q} quadros  {item['texto']}")
    caminho.write_text(json.dumps(dur, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


asyncio.run(main())
