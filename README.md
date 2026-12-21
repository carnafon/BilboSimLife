# BilboSimLife 3D — Multijugador y Servidores Persistentes

**BilboSimLife 3D** es un juego de navegador 3D realista que combina un simulador de vida al estilo **Los Sims** con la gestión de un **poblado europeo/norte (inspirado en Bilbao y su Ría)**, **comercios** y **cadenas industriales**, con **multijugador en tiempo real (Socket.IO)** y **servidores persistentes** respaldados por PostgreSQL o disco local, listo para desplegar en **GitHub** y **Render**.

## Características principales

- **Multijugador en tiempo real y Servidores Persistentes:**
  - Navegador de servidores integrados: únete a **BilboSim Central (24/7)**, **Ría Industrial Co-Op** o crea nuevos servidores persistentes públicos o privados con contraseña.
  - Simulación autoritativa en servidor (`Express` + `Socket.IO`) con sincronización fluida a 60 FPS en cliente, chat en vivo, lista de jugadores online, Sim propio con etiqueta flotante 3D para cada jugador y construcción/economía cooperativa en tiempo real.
  - Doble persistencia automática: usa **PostgreSQL** (`DATABASE_URL`, configurado en [`render.yaml`](./render.yaml) para sobrevivir reinicios y redespliegues en Render) y archivos JSON atómicos en `./data/servers` para desarrollo local.
  - Mantiene también el **Modo Solitario** offline con autoguardado local y exportar/importar JSON.
- **Modo Vida (Sims) + Vista Interior 3D Ampliable:**
  - Controla a múltiples Sims/Baskis 3D articulados con 6 necesidades (*Energía, Hambre, Higiene, Diversión, Social y Confort*), cartera personal (€), habilidades, empleo, libre albedrío y **navegación sólida con colisiones A*** (los Baskis rodean muebles y edificios sin atravesarlos).
  - Pulsa **Ver Interior y Muebles** en cualquier casa para abrir el tejado, colocar 16 objetos interactivos **sin solapamientos** (con vista previa verde/roja, rotación 90° y colocación automática inteligente) y **ampliar la casa** hasta 3 niveles (€950 / €1.850 / €3.100) ganando más metros cuadrados y capacidad de residentes.
- **Modo Poblado, Tiendas e Industria:**
  - **Casco Urbano (Margen Norte):** viviendas vascas, bloques con miradores, villas, panadería-cafetería, supermercado, bar de pintxos, tienda de diseño/tech y plazas con fuente.
  - **Polígono Industrial (Margen Sur):** molino agroalimentario, taller de muebles, acería/fábrica tecnológica, planta solar fotovoltaica y centro logístico con camiones 3D cruzando los puentes sobre La Ría.
- **Gráficos 3D PBR realistas (`Three.js`):**
  - Texturas PBR procedimentales con mapas de normales, cielo físico (`Sky`), sombras suaves, reflejos IBL (`PMREM`), agua reflectante animada en La Ría (`Water`), iluminación nocturna y clima cambiante (Sol, Nublado, Lluvia con asfalto húmedo).
- **Diseño 100% Responsive y Controles Táctiles (Móvil / Tablet):**
  - **Gestos multitáctiles nativos en el mundo 3D:** arrastrar con 1 dedo (modo Mover mapa o Rotar 3D intercambiable), pellizco con 2 dedos para zoom, giro con 2 dedos para rotar la cámara e inclinación vertical con 2 dedos.
  - **Controles táctiles en pantalla (`TouchControls`):** joystick analógico virtual (conmutable entre **Cámara** y caminar directamente con tu **Baski** tanto fuera como dentro de las casas), botones táctiles de zoom continuo (`+`/`-`), rotación 3D (`↺`/`↻`), ciclos de inclinación y alternador de modo 1-dedo.
  - **Construcción y amueblado táctil asistido:** toca una parcela o el suelo interior para previsualizar en 3D (verde/rojo) y confirma o gira 90° desde la barra flotante.
  - **HUD adaptable a cualquier pantalla:** barra superior con selector **Vida / Industria / Obra** siempre accesible incluso dentro de una casa, menú desplegable móvil, panel de Baski colapsable, inspector como hoja inferior, chat minimizable y soporte para áreas seguras (`safe-area-inset` y `100dvh`).

## Desarrollo local (Full-Stack Multijugador)

```bash
npm install
npm run dev
```

Esto levanta simultáneamente:
- **Servidor multijugador persistente:** `http://127.0.0.1:3001` (API REST `/api/servers`, `/api/health` + WebSockets Socket.IO + guardado automático en `data/servers/`).
- **Frontend 3D Vite:** `http://127.0.0.1:5173` (con proxy automático a `/api` y `/socket.io`).

Para probar el build completo de producción (como corre en Render):

```bash
npm run build
npm start
```

Y abre `http://127.0.0.1:3001`.

## Despliegue en GitHub y Render (Blueprint con PostgreSQL Persistente)

1. Crea un repositorio en GitHub (por ejemplo `BilboSimLife`) y sube la rama `main`:
   ```bash
   git remote add origin https://github.com/TU_USUARIO/BilboSimLife.git
   git push -u origin main
   ```
2. Entra en [render.com](https://render.com) → **New + → Blueprint** y conecta tu repositorio `BilboSimLife`.
3. Render leerá [`render.yaml`](./render.yaml) y aprovisionará automáticamente:
   - El servicio web Node.js (`bilbosimlife-3d-multiplayer`) con `npm install && npm run build` y `npm start`.
   - La base de datos PostgreSQL gratuita (`bilbosim-db`) conectada mediante `DATABASE_URL` para que todos los servidores persistentes del juego conserven su progreso permanentemente.
