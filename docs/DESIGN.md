# Desk — diseño (black / white / signal orange)

## Registro

- **Brand**: `/`, `/pricing`, `/legal`, `/register` — hero oscuro, escena 3D CSS, naranja como acento dominante.
- **Product**: `/dashboard`, `/login`, `/chat` — mismos tokens; densidad y acciones claras.
- **Ops**: `ops-*` — herramienta interna.

## Tokens

- `--desk-black` `#090A0C`, `--desk-ink`, `--desk-white` `#FAFAF8`
- `--signal` / `--primary` `#FF5A1F`, `--signal-2` `#FF8A45`
- Tipografía: **Space Grotesk** (display) + **DM Sans** (UI)
- Botones pill naranja; ghost con borde blanco en hero

## Marketing

- Hero `variant="scene"`: grilla, pill con LED, columna `MarketingHeroScene` (anillos, cubos, tarjeta métricas).
- Cards con `marketing-card-shape` decorativo.
- CTA band `marketing-cta-band` sobre fondo ink.
- Widget **MarketingGuideChat** → `POST /v1/public/marketing-guide` (`@cf/zai-org/glm-4.7-flash`; instrucciones + base de conocimiento en dominio; sin RAG).

## Evitar

- Azul SaaS genérico, morado índigo, hero centrado sin producto visual.

## Referencia visual

- Mock `desk_black_white_orange_3d.html` y assets 3D concept (render o CSS equivalente).