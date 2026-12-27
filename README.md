# ![SBRPGenetic](docs/logoWatercolor.svg)

## Descripción del Proyecto
SBRPGenetic es una solución al problema de rutas de autobuses escolares (SBRP) utilizando algoritmos genéticos. Este proyecto es parte de una tesis para la Universidad Tecnológica de La Habana CUJAE.

> [ADVERTENCIA]
> Este proyecto está actualmente en desarrollo.

> [NOTA]
> Se aceptan contribuciones al proyecto, especialmente de caracter visual
## Índice
1. Funcionalidades
2. Instalación
3. Uso
4. Contribución
## Funcionalidades
(TODO)

## Instalación
### *Ejecución utilizando `Pycharm`*
1. *Clonar el proyecto*
   1. Ve a `VCS` > `Get from Version Control`.
   2. En el cuadro de diálogo `Get from Version Control`, selecciona `GitHub` en la izquierda.
   3. Pega el enlace `https://github.com/Hyzokaaa/SBRPGenetic.git` en el campo `URL` y elige tu directorio.
   4. Haz clic en el botón `Clone`.

2. *Crear entorno virtual*
   1. Ve a `File` > `Settings` > `Project` > `Python Interpreter`.
   2. Haz clic en el selector del intérprete de Python y elige `Add New Interpreter`.
   3. En el cuadro de diálogo `Add Python Interpreter`, selecciona `Virtualenv Environment`.
   4. Especifica la ubicación del nuevo entorno virtual en el campo `Location`.
   5. Elige el intérprete base de la lista. (`python-3.11`)
   6. Haz clic en `OK` para completar la tarea.

3. *Actualizar las dependencias*
   1. Abre la terminal en PyCharm (`View` > `Tool Windows` > `Terminal`).
   2. Navega al directorio donde se encuentra el archivo `requirements.txt`.
   3. Ejecuta el comando:
   ```bash
    pip install -r requirements.txt
    ```

4. *Ejecutar el archivo principal del proyecto*
   1. Haz clic con el botón derecho en el editor y selecciona `Run 'main'` del menú contextual.
   2. Otra opción es presionar `Control+Shift+F10`.

### *Ejecución utilizando una Terminal*
1. *Clonar el proyecto*
   1. Abre la terminal.
   2. Navega al directorio donde deseas clonar el proyecto.
   3. Ejecuta el comando:
   ```bash
    git clone https://github.com/Hyzokaaa/SBRPGenetic.git
    ```

2. *Crear entorno virtual*
   1. Navega al directorio del proyecto clonado.
   2. Ejecuta el comando:
   ```bash
    python3 -m venv env
    ```
   3. Activa el entorno virtual con:
   ```bash
    source env/bin/activate
    ```

3. *Actualizar las dependencias*
   1. Asegúrate de que el entorno virtual esté activado.
   2. Ejecuta el comando:
   ```bash
    pip install -r requirements.txt
    ```

4. *Ejecutar el archivo principal del proyecto*
   1. Asegúrate de que el entorno virtual esté activado.
   2. Desde la raíz del proyecto, ejecuta el comando (ver «Ejecución por lotes» más abajo):
   ```bash
    python app/main.py --dry-run
    ```


## Uso
### Ejecución por lotes
`app/main.py` ejecuta las configuraciones indicadas sobre un conjunto de instancias, en paralelo:
```bash
python app/main.py --configs 7 8 9 --pattern "inst5*" --runs 3 --workers 4
```
Opciones principales: `--configs` (números de `config<N>.json`), `--instances` (carpeta, por defecto `data/instances/real`),
`--pattern` (uno o varios filtros de nombres, p. ej. `--pattern "inst54-*" "inst102-*"`), `--runs` (corridas por instancia), `--seed` (semilla base), `--common-seeds` (misma semilla para todas las
configuraciones en cada instancia y corrida, para compararlas por pares), `--population` y `--max-iter`
(sustituyen los valores de las configuraciones), `--dry-run` (muestra el plan sin ejecutar). `python app/main.py --help` las lista todas.

Cada lanzamiento crea `results/<fecha_hora>/` con los resultados (`config<N>/<instancia>/run_<k>.csv` y su imagen),
una copia de las configuraciones usadas, `manifest.json` (argumentos, semillas y versión del código), `run.log`,
`summary.csv` y, si alguna corrida falla, `errors.csv`. Una corrida que falla no detiene el lote.

`summary.csv` incluye el mejor valor conocido de cada instancia (`best_known`) y el `gap` de la corrida respecto a él, y
al terminar se muestra el gap medio de cada configuración. Los mejores conocidos están en
`data/instances/best_known.csv`: óptimos del MIP, cotas inferiores y soluciones GRASP+VND de Schittekat et al. (2013, *A
metaheuristic for the school bus routing problem with bus stop selection*, EJOR 229(2)); el método exacto de Kinable et
al. (2014, *School bus routing—a column generation approach*, ITOR 21(3)) y sus cotas inferiores; la matheurística PALS
de Calvete et al. (2020, *A Partial Allocation Local Search Matheuristic for Solving the School Bus Routing Problem with
Bus Stop Selection*, Mathematics 8(8), 1214); la escalada de la tesis de Pérez Pérez (2020); la matheurística HILS de da
Costa e Silva et al. (2025, *A matheuristic algorithm for the school bus routing problem*, JORS 76(10)), tanto la mejor de
10 corridas como la mejor de todos sus experimentos, y el GRASP-ILS de Nascimento Neto y Prata (2026, *A hybrid
neighborhood search meta-heuristic for the School Bus Routing Problem with homogeneous fleet*, Transportation Letters
18(7)), en 51 instancias. La columna `optimal` indica los 68 valores probados óptimos.

Cada corrida usa una semilla registrada, por lo que puede reproducirse exactamente:
```bash
python app/main.py --replay results/<fecha_hora>/config7/<instancia>/run_2.csv
```

Un lanzamiento interrumpido (corte de luz, reinicio) se continúa sin repetir las corridas ya terminadas:
```bash
python app/main.py --resume results/<fecha_hora>
```

### Rejilla de operadores
`app/grid.py` ejecuta todas las combinaciones de asignación, generación de rutas, selección, cruce, mutación,
reemplazo y diversidad partiendo de una configuración base (con `--only` se limitan los factores que no interesan), con el mismo presupuesto para todas (población
y generaciones fijas, sin parada por estancamiento) y la misma semilla para cada instancia y corrida en todas las
combinaciones. Guarda `grid.csv` con los operadores de cada configuración y se reanuda con `--resume`:
```bash
python app/grid.py --pattern "inst27-*" "inst54-*" --runs 2 --workers 14
```
`--only FACTOR=NIVEL[,NIVEL]` limita los niveles de un factor (p. ej. `crossover_operator=BCRC_CROSSOVER_OPERATOR_SBRP`).
`--vary FACTOR [FACTOR...]` hace variar solo esos factores y deja los demás como en la configuración base (si varía el
reparto, la base deja de usar su portafolio); es lo que usa la interfaz al lanzar una rejilla.

### Asignación de estudiantes a paradas
La asignación se decide antes de construir las rutas (`stop_assign_strategy`) y es la decisión que más pesa en la
calidad de las soluciones, sobre todo cuando los estudiantes pueden caminar mucho (`w` grande):
- `H_STUDENT_TO_CLOSEST_STOP_STRATEGY`, `H_STUDENT_TO_STOP_CLOSEST_TO_SCHOOL_STRATEGY`,
  `H_STUDENT_TO_STOP_CLOSEST_TO_CENTROID_STRATEGY` y `STUDENT_TO_RANDOM_STOP_STRATEGY`: cada estudiante va a la parada
  alcanzable más cercana a su casa, a la escuela, al centroide de las paradas o a una al azar.
- `H_STUDENT_TO_FEWEST_STOPS_STRATEGY`: usa el menor número de paradas posible (en cada paso abre la parada que recibe a
  más estudiantes). Su parámetro `school_weight` da preferencia a las paradas cercanas a la escuela.

`stop_assign_portfolio` sustituye a `stop_assign_strategy` por una lista de asignaciones: el algoritmo se ejecuta con
cada una y devuelve la mejor solución, y la columna `assignment` de los resultados indica cuál ganó. Para no gastar más
tiempo, el presupuesto (`max_iter`) se reparte entre ellas, como en `config17`:
```json
"stop_assign_portfolio": [
    "H_STUDENT_TO_STOP_CLOSEST_TO_SCHOOL_STRATEGY",
    {"name": "H_STUDENT_TO_FEWEST_STOPS_STRATEGY", "params": {"school_weight": 3.0}}
]
```

Tras ejecutar el algoritmo, `assignment_improvement_operator` puede mejorar la asignación a partir de las rutas
encontradas: `STOP_REMOVAL_ASSIGNMENT_IMPROVEMENT_OPERATOR_SBRP` cierra cada parada visitada cuyos estudiantes pueden
caminar a otras paradas visitadas (con reasignaciones en cadena, respetando la distancia a pie y la capacidad), lo que
acorta las rutas sin empeorar nunca la solución. `STOP_REPLACEMENT_ASSIGNMENT_IMPROVEMENT_OPERATOR_SBRP` cambia una
parada visitada por una no visitada cercana cuando la ruta se acorta y sus estudiantes pueden caminar a las paradas
visitadas. `FLOW_LOCAL_SEARCH_ASSIGNMENT_IMPROVEMENT_OPERATOR_SBRP` (reajuste por flujo) busca a la vez qué paradas
visitar y cómo repartirlas entre los autobuses (cerrar, abrir, sustituir, mover, intercambiar o fusionar paradas y
rutas) y decide el reparto de estudiantes con un flujo máximo, de modo que las cargas se ajustan a las rutas en lugar de
quedar fijas; tampoco empeora nunca la solución. `COMPOSITE_ASSIGNMENT_IMPROVEMENT_OPERATOR_SBRP` alterna las mejoras
que se le indiquen en `operators` (por defecto, cierre y sustitución) mientras alguna cambie algo. Con
`assignment_rounds` mayor que 1, el algoritmo se vuelve a ejecutar con la nueva asignación mientras la mejora siga
cambiando algo. Dentro de cada ejecución la asignación es fija.

Todas las configuraciones salvo `config23` (ver «Algoritmo genético híbrido») tienen el mismo presupuesto: población
inicial de 200 y 100 generaciones (en las de portafolio, 25 por cada una de sus 4 asignaciones). En el lanzamiento común de las 20 configuraciones (120 instancias,
10 semillas comunes, `--common-seeds`) la prueba de Friedman encuentra diferencias significativas (p < 1e-200) y
`config22` tiene el mejor rango medio; los post-hoc de Holm, Finner y Li la separan de todas salvo de `config19`, a la
que la prueba de Wilcoxon pareada sí la separa (mejora 69 instancias, iguala 51 y no empeora ninguna, p < 1e-12).

| Configuración | Gap medio sobre el mejor conocido (mejor de 10 semillas) | Media de las semillas | Rango de Friedman |
|---|---|---|---|
| `config1`–`config11`: variantes de operadores, cada estudiante a su parada más cercana | +44 % a +92 % | +44 % a +98 % | 11.9–17.3 |
| `config12`: cruce BCRC, asignación por cercanía a la escuela | +8.3 % | +8.8 % | 8.2 |
| `config14`: mejores operadores de la rejilla, asignación por cercanía a la escuela | +8.2 % | +8.4 % | 7.9 |
| `config15`: `config14` con la asignación de mínimas paradas | +5.2 % | +5.3 % | 7.0 |
| `config17`: `config14` con un portafolio de 4 asignaciones y el mismo presupuesto | +4.1 % | +4.2 % | 5.7 |
| `config18`: `config17` cerrando paradas tras el algoritmo | +2.6 % | +2.9 % | 4.2 |
| `config19`: `config18` cerrando y sustituyendo paradas tras el algoritmo | +2.4 % | +2.6 % | 3.8 |
| `config22`: `config19` con el reajuste por flujo | −0.1 % | 0.0 % | 2.4 |

`config22` iguala o mejora el mejor conocido en 82 de las 120 instancias (8 nuevos mejores valores, los de las
instancias 113-120) y alcanza 60 de los 68 óptimos probados. Supera al GRASP+VND de Schittekat et al. (2013) (−0.3 % de
media, Wilcoxon p = 0.009), no se diferencia significativamente del método exacto de Kinable et al. (2014) (p = 0.93) ni
de PALS de Calvete et al. (2020) (p = 0.47), queda por detrás de HILS de da Costa e Silva et al. (2025) (+0.3 %, p <
0.0001) y mejora a la tesis predecesora en 98 instancias sin empeorar ninguna, con 8.7 s de media por corrida. La
configuración recomendada es `config23`, evaluada aparte (ver «Algoritmo genético híbrido»). Para reproducir la tabla:

```commandline
python app/main.py --configs 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 22 --runs 10 --common-seeds --no-images
```

### Selección, reemplazo y diversidad
Además del torneo y la ruleta, la selección puede ser aleatoria (`RANDOM_SELECTION_OPERATOR`), un torneo que a veces
elige al azar (`PROBABILISTIC_TOURNAMENT_SELECTION_OPERATOR`, parámetro `random_probability`) o por ranking lineal
(`LINEAR_RANKING_SELECTION_OPERATOR`, parámetro `pressure` entre 1 y 2). Dos familias más controlan la diversidad de la
población; sin indicarlas, el algoritmo se comporta como siempre:
- `replacement_operator`: `GENERATIONAL_REPLACEMENT_OPERATOR` (por defecto: élite + hijos) o
  `DETERMINISTIC_CROWDING_REPLACEMENT_OPERATOR_SBRP` (cada hijo compite con su padre más parecido; se suele combinar con
  la selección aleatoria).
- `diversity_operator`: `NO_DIVERSITY_OPERATOR` (por defecto), `RANDOM_IMMIGRANTS_DIVERSITY_OPERATOR`,
  `TRIGGERED_HYPERMUTATION_DIVERSITY_OPERATOR`, `CATACLYSMIC_RESTART_DIVERSITY_OPERATOR` (actúan tras varias
  generaciones sin mejora) o `CLEARING_DIVERSITY_OPERATOR_SBRP` (sustituye en cada generación las soluciones casi
  idénticas a otra mejor).

Los parámetros se indican como en el resto de operadores:
```json
"diversity_operator": {"name": "RANDOM_IMMIGRANTS_DIVERSITY_OPERATOR", "params": {"stagnation": 5, "fraction": 0.3}}
```

### Algoritmos de referencia
La clave opcional `"algorithm"` de una configuración elige el algoritmo: `GA` (por defecto), `RANDOM_SEARCH`
(búsqueda aleatoria) o `HILL_CLIMBING` (escalada). Las referencias sirven para medir cuánto aporta el algoritmo
genético: usan su mismo presupuesto (población × generaciones evaluaciones) y criterio de estancamiento, y solo
aceptan soluciones factibles. `config10` (búsqueda aleatoria) y `config11` (escalada) parten de `config8`:
```bash
python app/main.py --configs 8 10 11 --runs 5
```

### Algoritmo memético
Con `"algorithm": "MEMETIC"` se ejecuta el algoritmo genético (mismos operadores y presupuesto) con una búsqueda local
por épocas: cada `local_search_interval` generaciones (5 por defecto), desde la población inicial y salvo en la última,
aplica el `assignment_improvement_operator` a las `local_search_elite` mejores soluciones distintas (1 por defecto). Si
alguna mejora a la mejor solución, la población adopta su asignación: la solución mejorada sustituye a la peor y las
demás se reparan con la nueva asignación. Dentro de cada época la asignación sigue fija para todos los individuos.
```json
"algorithm": "MEMETIC", "local_search_interval": 5, "local_search_elite": 5
```

### Algoritmo genético híbrido
Con `"algorithm": "HYBRID_GA"` se evoluciona una población pequeña de óptimos locales: el `route_improvement_operator` se
aplica a cada solución inicial y a cada hijo antes de que entre en la población, así que el cruce combina siempre
soluciones ya mejoradas. Cada hijo que no repite a otro entra enseguida y sale la peor solución; una generación son tantos
hijos como individuos. Con `"feasibility": "flow"` las paradas, las rutas y la asignación se deciden a la vez, y las
asignaciones de `stop_assign_portfolio` se reparten entre las soluciones iniciales de una sola ejecución. No usa
`replacement_operator` ni `elitism_size`.
```json
"algorithm": "HYBRID_GA", "feasibility": "flow", "initial_population_size": 12,
"route_improvement_operator": {"name": "FLOW_EDUCATION_OPERATOR_SBRP", "params": {"max_moves": null, "time_limit": 600}}
```
`max_moves: null` lleva cada búsqueda hasta su óptimo local. `time_limit` (en segundos, por búsqueda) es solo una
protección: si se alcanzara, el resultado dejaría de depender solo de la semilla. `config23`, la configuración
recomendada, usa este algoritmo con los operadores del espacio de paradas y para tras 10 generaciones sin mejorar.

En las 120 instancias con 20 semillas, `config23` iguala o mejora el mejor valor conocido en todas (cuentan como iguales
las diferencias menores que un 0.05 %; solo queda por encima en la 107, un 0.02 %, y en la 108, un 0.01 %) y alcanza los
68 óptimos probados. Obtiene 14 nuevos mejores valores: 6 en las instancias 1-112 (77, 97, 99, 100, 102 y 110, entre un
0.1 % y un 0.4 % más cortas) y los 8 de las instancias 113-120 (entre un 3.6 % y un 11.5 %), que solo tienen como
referencia la tesis de Pérez Pérez y el GRASP-ILS de Nascimento Neto y Prata. Su gap medio es −0.01 % en las 1-112
(+0.08 % la media de las semillas) y −7.5 % en las 113-120 (−7.4 %).

Frente a HILS, de da Costa e Silva et al. (2025), mejora 14 de las 112 instancias e iguala las otras 98 (−0.08 % de
media, Wilcoxon p < 0.001); con el valor esperado de la mejor de 10 corridas, las que hicieron sus autores, mejora 14,
iguala 96 y empeora 2. Frente a PALS mejora 28 e iguala 84; con el de la mejor de 5, mejora 28, iguala 81 y empeora 3.

En las 48 instancias de 40 y 80 paradas supera, con el mismo tiempo de cómputo, a los mismos operadores sin cruce, sin
población (búsqueda local iterada) y sin evolución (multiarranque): Wilcoxon con la corrección de Holm, p < 0.0001 en los
tres casos. Frente a `config22`, con el mismo tiempo de cómputo, mejora 47 de las 120 instancias, iguala 69 y empeora 4
(−0.38 % de media, p < 0.0001); en la misma máquina tarda 24.1 s de media por corrida y `config22`, 12.7 s. Para
reproducirlo:
```bash
python app/main.py --configs 23 --runs 20 --seed 20001 --common-seeds --no-images
```

### Informe de resultados
`app/report.py` genera el informe de uno o varios lanzamientos: calidad respecto al mejor valor conocido, comparación
con los trabajos anteriores que hay en `data/instances/best_known.csv` (con la prueba de Wilcoxon), resultados por tipo
de instancia, nuevos mejores valores conocidos, peores instancias y, si se pasan varios lanzamientos, la comparación
entre configuraciones. Escribe `report.md`, `report.html`, `report.pdf` (con Edge, Chrome o Chromium; su ruta se puede
indicar en `SBRP_BROWSER`), las tablas en CSV y las gráficas en PNG:
```bash
python app/report.py results/<fecha_hora>                         # informe en results/<fecha_hora>/report
python app/report.py results/<lanzamiento_A> results/<lanzamiento_B>   # compara configuraciones
```

### Interfaz web
La interfaz tiene dos partes: `api/` (FastAPI, expone el núcleo) y `web/` (React 19, TypeScript, Vite y Tailwind); el
diseño está en `docs/ui/propuesta-ui.md`. Sus páginas:
- **Panorama**: calidad de la configuración recomendada frente al mejor conocido y a los trabajos anteriores.
- **Lanzamientos**: cada carpeta de `results/`. Las evaluaciones y comparaciones muestran el ranking, el gap por
  configuración y Wilcoxon por pares (ajuste de Holm); las rejillas, el ranking de Friedman, el efecto de cada factor y
  sus interacciones. Cada corrida guardada se revalida con el validador actual, y el informe (`app/report.py`) se genera
  desde la interfaz.
- **Resolver**: el algoritmo evoluciona en vivo (convergencia, diversidad y mapa de la mejor solución) y cada ejecución
  se guarda como un lanzamiento; en «Avanzado» se pueden cambiar la población, las generaciones y cualquier operador.
- **Trabajos**: las ejecuciones e informes en curso y terminados.
- **Comparar**: lanza varias configuraciones sobre las mismas instancias y semillas (semillas comunes, comparación
  pareada) con una estimación del tiempo, o una **rejilla de operadores** (eliges la configuración base, el
  presupuesto y los niveles de cada factor que varía; los demás quedan como en la base). El resultado es un lanzamiento.
- **Instancias** y **Configuraciones**: tablas ordenables con nuestros resultados y una ficha de cada una (mapa con el
  alcance a pie y referencias publicadas; flujo en lenguaje claro y diferencias con la recomendada).
- **Operadores**: laboratorio para cruzar o mutar dos soluciones y ver qué hereda el hijo y qué corrige la reparación.
- **Metodología**: el problema, el algoritmo, las instancias, las referencias y cómo se mide la calidad.

Con **Ctrl+K** (⌘K en Mac) se busca cualquier página, instancia, configuración o lanzamiento. En pantallas estrechas el
menú pasa a la barra superior.

Para usarla, compila la interfaz una vez y arranca la API, que la sirve en `http://localhost:8000`:
```bash
cd web && npm install && npm run build && cd ..
python -m uvicorn api.main:app --port 8000
```
Para desarrollar la interfaz con recarga automática, deja la API corriendo y ejecuta `npm run dev` en `web/`
(abre `http://localhost:5173`; las llamadas a `/api` se redirigen a la API).

### Pruebas
Con las dependencias de desarrollo instaladas (`pip install -r requirements-dev.txt`), desde la raíz del proyecto:
```bash
python -m pytest                 # todas las pruebas del núcleo y de la API (unos dos minutos)
python -m pytest -m "not slow"   # sin las lentas (ejecuciones reales por lotes y trabajos de la API)
```
Las de la interfaz (componentes y páginas con la API simulada, con Vitest y Testing Library) se ejecutan en `web/`:
```bash
cd web && npm test
```

## Contribución
(TODO)
