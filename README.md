# BilboSimLife 3D

**BilboSimLife 3D** es un juego de navegador 3D realista que combina un simulador de vida al estilo **Los Sims** con la gestión estratégica de un **poblado europeo/norte (inspirado en Bilbao y su Ría)**, **comercios** y **cadenas industriales**, listo para desplegar en **GitHub** y **Render** como Static Site gratuito.

## Características principales

- **Modo Vida (Sims):**
  - Controla a múltiples Sims 3D articulados (Ane, Iker, Lucía, Mikel y nuevos vecinos que mudes) con 6 necesidades (*Energía, Hambre, Higiene, Diversión, Social y Confort*), habilidades, cartera personal (€), relaciones y libre albedrío activable.
  - Haz clic en el suelo para caminar, o en casas, tiendas, plazas y fábricas para descansar, comprar, trabajar o socializar.
- **Vista Interior 3D y Decoración de Casas:**
  - Selecciona cualquier vivienda y pulsa **Ver Interior y Muebles** para ocultar el tejado y ver las habitaciones en 3D con suelo de parqué, luz cálida y muebles interactivos (camas, sofás, cocinas, duchas, TV, librerías, plantas).
- **Modo Poblado, Tiendas e Industria:**
  - **Casco Urbano (Margen Norte):** viviendas vascas con balcones de forja, bloques con miradores, villas modernas, panadería-cafetería, supermercado, bar de pintxos, tienda de diseño/tech y plazas con fuente.
  - **Polígono Industrial (Margen Sur):** molino agroalimentario con silos, taller de muebles y textil con cubiertas en diente de sierra, acería/fábrica tecnológica con vapor animado, planta solar fotovoltaica y centro logístico.
  - **Cadena de suministro real:** las fábricas producen alimentos, bienes de hogar y electrónica; camiones 3D cruzan los puentes sobre La Ría para abastecer las tiendas donde compran los Sims y vecinos.
  - Control de precios por tienda, plantilla de empleados, niveles de edificio (1 a 3), impuestos municipales y balance eléctrico (kW).
- **Gráficos 3D realistas en navegador (Three.js PBR):**
  - Texturas PBR procedimentales con mapas de normales (piedra caliza, ladrillo, teja, pizarra, asfalto, adoquín, madera, acero corrugado y paneles solares).
  - Ciclo día/noche dinámico con cielo físico (`Sky`), sombras suaves, iluminación IBL (`PMREM`), agua reflectante animada en La Ría (`Water`), ventanas y farolas que se encienden al anochecer, y clima cambiante (Sol, Nublado y Lluvia con asfalto húmedo reflectante).
- **Guardado sin backend:** autoguardado en `localStorage`, ranuras personalizadas y **exportación/importación de partidas en JSON**.

## Controles

| Acción | Control |
| --- | --- |
| Mover cámara | Arrastrar clic izquierdo o `WASD` / Flechas |
| Rotar / inclinar 3D | Arrastrar clic derecho (`Shift` + izq.) o `Q` / `E` |
| Zoom | Rueda del ratón |
| Caminar (Modo Vida) | Clic izquierdo sobre el terreno |
| Rotar edificio (Modo Construir) | Tecla `R` o clic derecho |
| Pausar / Reanudar tiempo | Barra espaciadora |
| Salir de modo / deseleccionar | `Esc` |

## Desarrollo local

```bash
npm install
npm run dev
```

Para compilar la versión de producción:

```bash
npm run build
npm run preview
```

## Despliegue en GitHub y Render

### 1. Subir el proyecto a GitHub

1. Crea un repositorio nuevo en GitHub (por ejemplo `BilboSimLife`).
2. Conecta tu repositorio local y sube la rama principal:

```bash
git remote add origin https://github.com/TU_USUARIO/BilboSimLife.git
git branch -M main
git push -u origin main
```

### 2. Desplegar gratis en Render (Static Site)

El proyecto ya incluye el archivo [`render.yaml`](./render.yaml) configurado con build automático y reglas SPA:

1. Inicia sesión en [render.com](https://render.com) y elige **New + → Blueprint** (o **New + → Static Site**).
2. Conecta tu repositorio de GitHub `BilboSimLife`.
3. Si usas **Blueprint**, Render leerá `render.yaml` automáticamente. Si eliges **Static Site** manualmente, usa:
   - **Build Command:** `npm install && npm run build`
   - **Publish Directory:** `dist`
4. Pulsa **Deploy** y en unos segundos tendrás tu juego 3D online con HTTPS gratuito y sin arranques en frío.
