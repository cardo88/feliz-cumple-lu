#!/usr/bin/env python3
"""Cifra el contenido del regalo con la respuesta a la pregunta.

Uso: python3 encrypt.py <src_dir> <out_dir>   (la respuesta se lee de la variable ANSWER)
Salida: <out_dir>/index.html, app.js, assets/regalo.enc.json
"""
import base64, json, os, re, shutil, sys, unicodedata
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives import hashes

ITER = 600_000


def normalize(s: str) -> str:
    # Debe coincidir con normalize() de app.js
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if not ("\u0300" <= c <= "\u036f"))
    return re.sub(r"[^a-z0-9]", "", s.lower())


def main(src: str, out: str) -> None:
    answer = normalize(os.environ["ANSWER"])
    if not answer:
        sys.exit("ANSWER vacío tras normalizar")

    html = open(os.path.join(src, "content.html"), encoding="utf-8").read()
    img = base64.b64encode(open(os.path.join(src, "gift-card.jpg"), "rb").read()).decode()
    plain = json.dumps({"html": html, "img": img}, ensure_ascii=False).encode()

    salt, iv = os.urandom(16), os.urandom(12)
    key = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=salt, iterations=ITER).derive(answer.encode())
    ct = AESGCM(key).encrypt(iv, plain, None)  # ct || tag, formato esperado por WebCrypto

    b = lambda x: base64.b64encode(x).decode()
    os.makedirs(os.path.join(out, "assets"), exist_ok=True)
    with open(os.path.join(out, "assets", "regalo.enc.json"), "w") as f:
        json.dump({"v": 1, "kdf": "PBKDF2-SHA256", "iter": ITER, "salt": b(salt), "iv": b(iv), "ct": b(ct)}, f)

    shutil.copy(os.path.join(src, "template.html"), os.path.join(out, "index.html"))
    shutil.copy(os.path.join(src, "app.js"), os.path.join(out, "app.js"))
    print(f"OK: {len(ct)} bytes cifrados, normalizada='{'*' * len(answer)}'")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
