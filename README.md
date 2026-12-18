# Regalo de cumpleaños

Página estática con el contenido cifrado. Solo se descifra en el navegador con la respuesta correcta a la pregunta de acceso.

## Estructura

```
index.html                Pantalla de pregunta, caja de regalo y contenedor vacío
app.js                    Descifrado (WebCrypto), animaciones y montaje del contenido
assets/regalo.enc.json    Contenido cifrado (carta, certificado, detalle y botones)
assets/og-preview.jpg     Vista previa al compartir el link (no revela el regalo)
encrypt.py                Script de cifrado (no contiene la respuesta)
```

## Esquema

- KDF: PBKDF2-HMAC-SHA256, 600.000 iteraciones, sal aleatoria de 16 bytes.
- Cifrado: AES-256-GCM, IV aleatorio de 12 bytes.
- La respuesta se normaliza antes de derivar la clave: sin tildes, minúsculas, solo `[a-z0-9]`.

El nivel de protección depende de la respuesta. Evita la exposición casual, no un ataque dirigido.

## Regenerar

```bash
ANSWER="..." python3 encrypt.py src/ ./
```

`src/` (contenido en claro) no se versiona.

## Publicación

Settings > Pages > Deploy from a branch > `main` / `(root)`.
