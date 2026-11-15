# Propuesta de la nueva interfaz de SBRPGenetic

Estado: **versión 2, aprobada e implementada** (fases 1-7 del plan; Streamlit retirado). Las diferencias con lo
propuesto están al final, en «Estado de la implementación».

## 1. Objetivo y usos

Una aplicación con aspecto de producto en la que **cada página tiene un único objetivo**. El menú se organiza por
los tres usos:

| Uso | Páginas |
|---|---|
| **Evaluar** — ¿qué tan bueno es el algoritmo? | Panorama, Lanzamientos |
| **Ejecutar** — resolver y comparar | Resolver, Comparar, Trabajos |
| **Entender** — el problema y el algoritmo | Instancias, Configuraciones, Operadores, Metodología |

## 2. Modelo de objetos

```
Trabajo (efímero)  ──produce──▶  Lanzamiento (persistente, results/<fecha_hora>)  ──contiene──▶  Corridas
 en cola · en ejecución · cancelando · cancelado · fallido · terminado
```

- Un **trabajo** es una ejecución en curso o terminada (resolver, comparar o generar un informe). Su registro se guarda
  en disco (`results/.jobs/<id>.json`), así sobrevive a un reinicio de la API.
- Todo trabajo de ejecución **produce un lanzamiento** de un tipo: `solve` (una instancia, una semilla), `batch`
  (varias configuraciones × instancias × semillas) o `grid` (rejilla de operadores, lanzada por consola).
- **Comparar** y **Resolver** solo configuran y lanzan; los resultados persistentes se ven en **Lanzamientos**, con una
  vista según el tipo (comparación, rejilla o corrida única). Resolver, además, muestra la ejecución en vivo.

## 3. Arquitectura

```
SBRPGenetic/
├── src/   núcleo (algoritmo, operadores, análisis)          ← no cambia
├── app/   main.py, grid.py, report.py (consola)             ← no cambia
├── api/   FastAPI: expone el núcleo (REST + WebSocket)      ← nuevo
└── web/   React 19 + TypeScript + Vite + Tailwind 4         ← nuevo
```

- **api/** (FastAPI + Uvicorn), sin base de datos: usa las instancias, las configuraciones y `results/`. Los trabajos
  son procesos en segundo plano (en este equipo; más adelante, también en croft).
- **web/** con el stack de Open Helpdesk: React 19, TypeScript, Vite, Tailwind 4, React Router, Recharts (gráficas),
  `react-plotly.js` (mapas con zoom), tokens `--th-*` con modo claro y oscuro (pasados explícitamente a Recharts y
  Plotly), organización por módulos (`web/src/modules/<página>`).
- En producción la API sirve el frontend compilado: un solo proceso y un solo puerto.
- **Modo de solo lectura** (variable de entorno) para publicar la aplicación ante revisores: oculta Ejecutar.

## 4. Rutas (todo es enlazable y sobrevive a una recarga)

| Ruta | Página |
|---|---|
| `/` | Panorama |
| `/lanzamientos`, `/lanzamientos/:launch?vista=&config=&instancia=&tab=` | Lanzamientos y detalle de uno |
| `/lanzamientos/:launch/corridas/:config/:instance/:run` | Detalle de una corrida |
| `/resolver?instancia=inst54&config=config19&semilla=3` | Resolver con todo rellenado |
| `/trabajos`, `/trabajos/:jobId` | Trabajos y uno concreto (en curso o terminado) |
| `/comparar?configs=config18,config19&instancias=…` | Comparar con todo rellenado |
| `/instancias`, `/instancias/:name` | Instancias y ficha de una |
| `/configuraciones`, `/configuraciones/:name` | Configuraciones y ficha de una |
| `/operadores`, `/metodologia` | Laboratorio de operadores y metodología |

Pestañas, filtros y orden de tablas van en la URL (`?tab=`, `?orden=`).

**Enlaces mínimos entre objetos**
- Panorama: punto de la dispersión, fila de "Peores instancias" o de "Nuevos mejores" → ficha de la instancia.
- Ficha de instancia → "Resolver con config19" y "Ver sus corridas".
- Ficha de configuración → "Resolver con ella", "Comparar con…" (rellena Comparar) y "Ver lanzamientos".
- Trabajo terminado → su lanzamiento. Aviso con enlace cuando termina un trabajo lanzado desde otra página.
- Corrida → su instancia y su configuración; "Volver a ejecutar con la misma semilla" (abre Resolver relleno y avisa si
  el código cambió desde la corrida original).
- Migas de pan en las páginas de detalle (Lanzamientos › 13/11 20:26 › config19 › inst54 › corrida 3).

## 5. Diseño común

```
┌──────────────────────┬─────────────────────────────────────────────────────────────────────┐
│ [logo] SBRPGenetic   │  Migas › de › pan                                                    │
│                      │  Título de la página                                [acción principal]│
│ EVALUAR              │  Una frase con el objetivo de la página                               │
│  ◉ Panorama          ├─────────────────────────────────────────────────────────────────────┤
│  ○ Lanzamientos      │  entradas o filtros (una fila; en formularios, el botón al final)     │
│ EJECUTAR             │  cifra protagonista + hasta 3 cifras de apoyo                          │
│  ○ Resolver          │  gráfica principal (con su tabla de datos alternativa)                 │
│  ○ Comparar          │  [ Pestaña A | Pestaña B | Pestaña C ]                                 │
│  ○ Trabajos     ● 1  │                                                                        │
│ ENTENDER             │                                                                        │
│  ○ Instancias        │                                                                        │
│  ○ Configuraciones   │                                                                        │
│  ○ Operadores        │                                                                        │
│  ○ Metodología       │                                                                        │
│ ──────────────────── │                                                                        │
│  ⌘K buscar · ☾ tema  │                                                                        │
└──────────────────────┴─────────────────────────────────────────────────────────────────────┘
```

**Reglas**
1. Cabecera: título, una frase de objetivo y como mucho una acción principal. En páginas que son formularios
   (Resolver, Comparar) el botón va al final de la fila de entradas; mientras se ejecuta pasa a "Detener" y las
   entradas quedan en solo lectura.
2. Orden fijo: **cifra protagonista y hasta tres de apoyo → gráfica principal → detalles en pestañas**.
3. **Cifras sin ambigüedad**: cada tarjeta dice qué mide, sobre qué datos (`n = 120 instancias × 10 semillas`) y en
   qué dirección ("2.12 % peor que…", no "+2.12 %"); nada de ratios sueltos como "45 / 15".
4. Explicaciones largas en un ⓘ accesible (botón con popover: foco, Esc, `aria-describedby`, usable en táctil); la
   definición imprescindible va además como subtítulo de la tarjeta. Glosario único (reparto, corrida, lanzamiento,
   gap, mejor conocido, cota) compartido con el informe y Metodología.
5. Estados: **carga** con esqueletos de la forma del contenido; **vacío** que dice qué hacer; **error** en lenguaje
   claro con "Reintentar" y detalle técnico plegado. Si falla una tarjeta o gráfica, el resto de la página sigue.
6. Formularios avanzados plegados con un chip visible: "3 parámetros cambiados respecto de config19 · restablecer".
7. Números: punto decimal (como el artículo, la tesis, el informe y los CSV), gap con 2 decimales y signo explícito
   solo en tablas de diferencias, distancias con 2 decimales, números tabulares alineados a la derecha.
8. Color: `#2a78d6` (azul del logo) para marca y gráficas; **`#1f6bc4`** para texto, enlaces y botones (contraste
   5.3:1, WCAG AA); el azul del modo oscuro se valida aparte. Bien y mal siempre con icono o palabra, nunca solo color.
9. Gráficas con título descriptivo (`aria-label`) y tabla de datos alternativa; rutas del mapa numeradas, resaltadas
   al pasar por su fila.
10. Tipografía Plus Jakarta Sans; paleta categórica fija en las gráficas.

## 6. Páginas

### 6.1 Panorama — *¿qué tan bueno es el algoritmo hoy?*
Muestra siempre el lanzamiento canónico de la configuración recomendada (sin selectores).

```
Panorama                                                                  [Abrir informe ▸]
Calidad de la configuración recomendada en las 120 instancias de Schittekat et al. (2013)
config19 (recomendada) · lanzamiento 13/11/2026 20:26 · 120 instancias × 10 semillas · cambiar en Lanzamientos ▸

┌ Gap medio sobre el mejor conocido ─┐ ┌ Iguala o mejora el mejor conocido ┐ ┌ Óptimo alcanzado ──────────┐ ┌ Tiempo ──────┐
│  +1.82 %   (mediana +0.12 %)        │ │ 60 de 120 instancias (50 %)        │ │ en 39 de las 59 instancias │ │ 6.1 s por    │
│  mejor de 10 semillas por instancia │ │ de ellas, 15 son nuevos mejores    │ │ con óptimo probado (66 %)  │ │ corrida      │
└─────────────────────────────────────┘ └────────────────────────────────────┘ └────────────────────────────┘ └──────────────┘
┌ Frente a los trabajos anteriores ────────────────────────────────────────────────────────────────────────┐
│ Schittekat et al. 2013   ███ 12 mejor │██████████ 41 igual │█████████████ 59 peor   2.12 % peor   ⓘ       │
│ Pérez Pérez 2020 (tesis) ████████████████████ 90 mejor │██████ 28 igual │ 2 peor   5.57 % mejor ⓘ      │
└──────────────────────────────────────────────────────────────────────────────────────────────────────────┘
┌ Gap por instancia (clic → ficha) ──────────────────┐ ┌ Gap según la distancia a pie ─────────────────────┐
│ dispersión: x = estudiantes, y = gap, color = w     │ │ diagrama de caja con puntos por w (5, 10, 20, 40) │
└─────────────────────────────────────────────────────┘ └────────────────────────────────────────────────────┘
[ Nuevos mejores valores | Peores instancias | Por tipo de instancia ]
```
- Datos: `GET /api/overview` (usa la configuración recomendada y su lanzamiento canónico de `GET /api/meta`).

### 6.2 Lanzamientos — *revisar un lanzamiento guardado y sacar su informe*
Lista de lanzamientos (tipo, configuraciones, instancias × semillas, fecha, estado, trabajo de origen). Al abrir uno,
la vista depende del tipo:
- **batch** (comparación): ranking de configuraciones, gap por configuración, Wilcoxon por pares (p ajustado),
  convergencia.
- **grid** (rejilla de operadores): ranking de Friedman, efecto de cada factor, interacciones (lo que hoy es
  Calibración).
- **solve**: la corrida única con su mapa y su convergencia.

```
Lanzamiento 13/11/2026 20:26 · batch · config19 · 120 instancias × 10 semillas         [Generar informe]
[ Resumen | Corridas | Informe ]
```
- Detalle de corrida: mapa de la solución guardada, revalidación con el validador actual, enlaces a instancia y
  configuración, "Volver a ejecutar con la misma semilla".
- Datos: `GET /api/launches`, `GET /api/launches/{id}`, `GET /api/launches/{id}/comparison`,
  `GET /api/launches/{id}/grid`, `GET /api/launches/{id}/runs`, `GET /api/launches/{id}/runs/{config}/{instance}/{run}`.

### 6.3 Resolver — *resolver una instancia y ver cómo evoluciona*
```
Resolver
Ejecuta el algoritmo sobre una instancia y sigue su evolución en tiempo real
Instancia [inst54 ▾]  Configuración [config19 · recomendada ▾]  Semilla [1]  [⚙ Avanzado · sin cambios]  [▶ Resolver]

Reparto 2 de 5 · generación 12 de 25   ████████████░░░░░░░░  45 %  · 0:03 transcurrido · ~0:04 restante
┌ Mejor distancia ──────────┐ ┌ Gap ───────────────┐ ┌ Diversidad ⓘ ┐ ┌ Reparto en curso ─────────┐
│ 194.09                    │ │ 4.9 % sobre 185.06 │ │ 48 %         │ │ mínimas paradas (peso 3) │
└───────────────────────────┘ └────────────────────┘ └──────────────┘ └──────────────────────────┘
┌ Mapa de la mejor solución (en vivo) ──────┐ ┌ Convergencia: línea del mejor conocido, bandas por reparto ┐
└───────────────────────────────────────────┘ └────────────────────────────────────────────────────────────┘
[ Rutas | Asignación | Diversidad y mutaciones | Datos por generación ]
Al terminar: «Guardado como lanzamiento 14/11 10:02 · Ver en Lanzamientos ▸»
```
- Datos: `POST /api/jobs {type: "solve"}`, `GET /api/jobs/{id}` (instantánea completa), `WS /api/jobs/{id}/events`.

### 6.4 Comparar — *comparar configuraciones con rigor estadístico*
```
Comparar
Ejecuta varias configuraciones sobre las mismas instancias y semillas para compararlas
Configuraciones [config18, config19]  Instancias [las 120 ▾]  Semillas [10]  Presupuesto: 2 400 corridas ≈ 20 min  [▶ Lanzar]
```
Solo configura y lanza; el resultado (un lanzamiento `batch`) se ve en Lanzamientos. Durante la ejecución, el progreso
está en Trabajos.
- Datos: `POST /api/jobs {type: "batch"}`.

### 6.5 Trabajos — *seguir las ejecuciones en curso y terminadas*
Tabla: tipo, parámetros, estado, progreso, posición en la cola, inicio, tiempo restante, dónde se ejecuta, error
(últimas líneas del registro si falló), lanzamiento producido. Acciones: detener, abrir resultado.
- Datos: `GET /api/jobs`, `GET /api/jobs/{id}`, `POST /api/jobs/{id}/cancel`.

### 6.6 Instancias — *conocer las instancias y cómo nos va en cada una*
La tabla ocupa la página: nombre, paradas, estudiantes, capacidad, w, mejor conocido (fuente, óptimo probado), nuestro
mejor y gap en config19, estado (óptimo · nuevo mejor · por encima). Ordenable (por gap descendente → las peores).
- **Ficha** (`/instancias/:name`): mapa (escuela, paradas, estudiantes, alcance a pie), referencias y cotas, gap en
  cada lanzamiento (gráfica de franjas), acciones "Resolver" y "Ver corridas".
- Datos: `GET /api/instances?config=&launch=&orden=&filtros`, `GET /api/instances/{name}`.

### 6.7 Configuraciones — *qué es cada configuración y qué tal funciona*
Tabla comparativa ordenable de las configuraciones: descripción legible, gap medio, % en el mejor conocido, tiempo por
corrida. Las de serie son de solo lectura (config19 marcada como recomendada); las creadas por el usuario se pueden
editar y borrar.
- **Ficha**: el flujo en lenguaje claro (reparto → GA → mejora de la asignación), parámetros como diferencias respecto
  de config19, JSON, lanzamientos en que aparece; acciones "Resolver con ella", "Comparar con…", "Duplicar".
- Datos: `GET /api/configs`, `GET /api/configs/{name}`, `POST /api/configs`, `PUT/DELETE /api/configs/{name}`
  (solo las del usuario).

### 6.8 Operadores — *ver qué hace un operador sobre dos soluciones*
El laboratorio actual (dos padres, aplicar cruce o mutación, aristas heredadas y lo que corrige la reparación) con el
diseño común.
- Datos: `POST /api/lab/population`, `POST /api/lab/crossover`, `POST /api/lab/mutation`.

### 6.9 Metodología — *cómo funciona y de dónde vienen los datos*
Modelo y restricciones, flujo del algoritmo con un diagrama, instancias de Schittekat, referencias y glosario.
- Datos: `GET /api/references`, `GET /api/meta`.

## 7. Contrato de la API

| Método y ruta | Devuelve / hace |
|---|---|
| `GET /api/meta` | Configuración recomendada y su lanzamiento canónico, nombres legibles de operadores y configuraciones, modo de solo lectura, versión y commit |
| `GET /api/overview` | Cifras clave, gap por instancia y por w, antecedentes (ganamos/empatamos/perdemos, diferencia, Wilcoxon), nuevos mejores, peores |
| `GET /api/references` | Trabajos anteriores con su fuente |
| `GET /api/instances?config&launch&orden&filtros` | Instancias con características, mejor conocido, nuestro mejor y gap (orden y filtros en servidor) |
| `GET /api/instances/{name}` | Coordenadas (escuela, paradas, estudiantes), alcance a pie y gap en cada lanzamiento |
| `GET /api/configs`, `GET /api/configs/{name}` | Configuraciones con descripción legible y resultados |
| `POST /api/configs`, `PUT/DELETE /api/configs/{name}` | Crear, editar o borrar configuraciones del usuario |
| `GET /api/operators` | Familias de operadores con nombre legible y parámetros |
| `POST /api/jobs` | Lanza un trabajo `solve`, `batch` o `report`; devuelve su id |
| `GET /api/jobs` | Por trabajo: tipo, parámetros, estado, progreso, cola, inicio, tiempo restante, host, error, `launch_id` |
| `GET /api/jobs/{id}` | Instantánea completa: estado, progreso, última solución y serie de convergencia |
| `POST /api/jobs/{id}/cancel` | Detiene el trabajo |
| `WS /api/jobs/{id}/events?since=seq` | Mensajes con `seq` y `type` (`progress`, `best`, `phase`, `log`, `done`, `error`); con `since` reenvía lo perdido. El mapa recibe las coordenadas una vez (con la instancia) y luego solo rutas como índices, como mucho 4 veces por segundo |
| `GET /api/launches` | Lanzamientos: tipo, configuraciones, instancias, semillas, fecha, estado, trabajo de origen |
| `GET /api/launches/{id}` | Resumen de calidad |
| `GET /api/launches/{id}/comparison` | Ranking, gap por configuración, Wilcoxon por pares (p ajustado), convergencia |
| `GET /api/launches/{id}/grid` | Friedman, efecto de cada factor, interacciones |
| `GET /api/launches/{id}/runs` | Corridas (paginadas, filtrables) |
| `GET /api/launches/{id}/runs/{config}/{instance}/{run}` | Solución guardada reconstruida y revalidada |
| `GET /api/launches/{id}/report/{file}` | Descarga del informe (generado por un trabajo `report`) |
| `POST /api/lab/...` | Operaciones del laboratorio |

Errores en formato común (`application/problem+json`) con errores por campo, para mostrarlos junto al control que falla.
Los cálculos reutilizan `src/analysis` (report, grid_analysis, best_known, metrics) y `app/main.py`.

## 8. Plan

1. Aprobación de esta propuesta.
2. **Base**: esqueleto de `api/` y `web/`, diseño común (menú, cabecera, migas, tema claro/oscuro) y componentes:
   PageHeader, KpiCard (con unidad, dirección y `n`), DataTable (orden, filtros, URL), EmptyState, ErrorState, Skeleton,
   JobBadge, ChartFrame (con tabla alternativa).
3. **Panorama** con datos reales (primer vistazo al aspecto final).
4. **Resolver y Trabajos** (trabajos persistentes, WebSocket con reconexión).
5. **Lanzamientos** (comparación, rejilla, corrida, informe), **Instancias** y **Configuraciones**.
6. **Comparar**, **Operadores** y **Metodología**.
7. Tests (API con pytest, frontend con Vitest), documentación y retirada de Streamlit.

**Más adelante (deseable)**: paleta de comandos (Ctrl+K), lanzar rejillas y ejecutar trabajos en croft desde la
interfaz.

## 9. Estado de la implementación

Implementado (noviembre de 2026): las fases 1-7 y, de «más adelante», la paleta de comandos (Ctrl+K) y el lanzamiento
de rejillas desde Comparar. Diferencias con lo propuesto y decisiones tomadas por el camino:

- **Comparar usa semillas comunes** (`app/main.py --common-seeds`): la misma semilla para todas las configuraciones en
  cada instancia y corrida, para que la comparación sea pareada.
- **Rejillas desde la interfaz** con `app/grid.py --vary`: solo varían los factores elegidos; si varía el reparto, la
  base deja de usar su portafolio. Como mucho 50 000 corridas por rejilla.
- **Resolver permite cambiar cualquier operador** en «Avanzado» (sustituye a «Ejecutar en vivo» de Streamlit), además de
  la población y las generaciones; la población no puede ser menor que el tamaño del torneo.
- La convergencia de los lanzamientos guardados no se muestra: las corridas por lotes no guardan la evolución por
  generación (solo Resolver la registra).
- **Pendiente de decidir**: crear, editar y duplicar configuraciones desde la interfaz (los nombres `config<N>` ya
  usados en lanzamientos antiguos, como config20 y config21, chocarían con configuraciones nuevas) y ejecutar trabajos en
  croft (cómo sincronizar el código y traer los resultados).
- **Tests del frontend**: Vitest y Testing Library sobre jsdom, con la API simulada (`web/src/test/api.ts`).

