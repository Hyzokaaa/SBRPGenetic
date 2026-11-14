import ast
import json
import re
import subprocess
import sys
from pathlib import Path

import pandas as pd
import streamlit as st
import streamlit.components.v1 as components

import common
import widgets
from src.analysis import best_known
from src.problems.problem_sbrp.data_io.file_data_input_sbrp import FileDataInputSBRP
from src.problems.problem_sbrp.model.route import Route
from src.problems.problem_sbrp.problem_sbrp import ProblemSBRP
from src.problems.problem_sbrp.solution_route_sbrp import SolutionRouteSBRP

st.title("Resultados guardados")
st.caption("Explora los resultados que genera app/main.py: cada lanzamiento crea results/<fecha_hora>/ con "
           "config<N>/<instancia>/run_<k>.csv. Los resultados antiguos, sin columna de factibilidad, se pueden revalidar "
           "con el validador actual, y las corridas con semilla se pueden reproducir en vivo.")

ROOT_LAUNCH = "(carpeta raíz)"
# A partir de este número de configuraciones, el resumen no muestra la matriz instancia × configuración
MAX_MATRIX_CONFIGS = 30

ROUTE_PATTERN = re.compile(r"Ruta(\d+)\[(.*?)\]")


# ------------------------- Lectura -------------------------
def has_runs(folder: Path) -> bool:
    return any(child.is_dir() and child.name.startswith("config") and child.name[len("config"):].isdigit()
               for child in folder.iterdir())


def launch_dirs(base: Path, depth: int = 2) -> list:
    """
    Carpetas con resultados (config<N>/...): la propia carpeta (resultados antiguos) y los lanzamientos que contiene,
    hasta depth niveles. No entra en las carpetas de un lanzamiento, que pueden tener miles de corridas.
    """
    found, pending = [], [(base, 0)]
    while pending:
        folder, level = pending.pop()
        if has_runs(folder):
            found.append(folder)
            if folder != base:
                continue
        if level < depth:
            pending.extend((child, level + 1) for child in folder.iterdir() if child.is_dir())
    return sorted(found)


def read_launch(base: Path, launch_dir: Path) -> list:
    """
    Corridas de un lanzamiento. Si terminó, se leen de su summary.csv (rápido aunque tenga miles de corridas); si no,
    de cada run_<k>.csv. Las rutas y asignaciones de una corrida se leen al abrir su detalle (ver run_details).
    """
    launch = ROOT_LAUNCH if launch_dir == base else launch_dir.relative_to(base).as_posix()
    common_fields = {"lanzamiento": launch, "carpeta_lanzamiento": str(launch_dir)}
    summary = launch_dir / "summary.csv"
    if summary.exists():
        try:
            data = pd.read_csv(summary)
        except Exception as error:
            return [{**common_fields, "archivo": str(summary), "error": str(error)}]
        data = data.rename(columns={"instance": "instancia", "run": "corrida"})
        data["archivo"] = [str(launch_dir / c / i / f"run_{r}.csv")
                           for c, i, r in zip(data["config"], data["instancia"], data["corrida"])]
        return [{**row, **common_fields} for row in data.to_dict("records")]

    rows = []
    for csv_path in launch_dir.glob("config*/*/run_*.csv"):
        location = {"config": csv_path.parts[-3], "instancia": csv_path.parts[-2], **common_fields,
                    "archivo": str(csv_path)}
        try:
            data = pd.read_csv(csv_path)
        except Exception as error:
            rows.append({**location, "error": str(error)})
            continue
        for _, record in data.iterrows():
            run = record.to_dict()
            run.update({**location, "corrida": int(re.search(r"run_(\d+)", csv_path.name).group(1))})
            rows.append(run)
    return rows


@st.cache_data(show_spinner="Leyendo resultados…")
def load_runs(results_dir: str) -> pd.DataFrame:
    base = Path(results_dir)
    rows = []
    for launch_dir in launch_dirs(base):
        rows.extend(read_launch(base, launch_dir))
    if not rows:
        return pd.DataFrame()
    runs = pd.DataFrame(rows)
    if "feasible" not in runs:
        runs["feasible"] = None
    runs["factibilidad"] = runs["feasible"].map({True: "Factible", False: "Infactible", "True": "Factible",
                                                 "False": "Infactible"}).fillna("Sin dato")
    for column in ("value", "iteration", "execution_time"):
        runs[column] = pd.to_numeric(runs[column], errors="coerce") if column in runs else float("nan")
    # Mejor valor conocido de cada instancia y gap de la corrida respecto a él
    runs["mejor_conocido"] = runs["instancia"].map(lambda i: (best_known.reference(i) or {}).get("best_known"))
    runs["mejor_conocido"] = pd.to_numeric(runs["mejor_conocido"], errors="coerce")
    runs["gap"] = runs["value"] / runs["mejor_conocido"] - 1
    if "stop_reason" in runs:
        runs["stop_reason"] = runs["stop_reason"].map(lambda r: common.STOP_REASONS.get(r, r))
    return runs.sort_values(["lanzamiento", "config", "instancia", "corrida"],
                            key=lambda c: c.map(lambda v: tuple(common._natural_key(v))) if c.name != "corrida" else c)


def read_manifest(launch_dir: str):
    path = Path(launch_dir) / "manifest.json"
    if not path.exists():
        return None
    with open(path, encoding="utf-8") as file:
        return json.load(file)


def find_instance(run: dict):
    """Instancia de la corrida: la registrada en el manifiesto del lanzamiento o, si no hay, la de data/instances."""
    manifest = read_manifest(run["carpeta_lanzamiento"])
    if manifest and run["instancia"] in manifest.get("instances", {}):
        path = Path(manifest["instances"][run["instancia"]])
        path = path if path.is_absolute() else common.ROOT / path
        if path.exists():
            return path
    matches = [path for label, path in common.list_instances().items() if Path(label).stem == run["instancia"]]
    return matches[0] if matches else None


def replay_request(run: dict):
    """Datos para reproducir la corrida en vivo, o None si no registra semilla o configuración."""
    manifest = read_manifest(run["carpeta_lanzamiento"])
    seed = run.get("seed")
    if manifest is None or seed is None or pd.isna(seed) or run["config"] not in manifest.get("configs", {}):
        return None
    instance_path = find_instance(run)
    if instance_path is None:
        return None
    return {"config_path": str(Path(run["carpeta_lanzamiento"]) / manifest["configs"][run["config"]]),
            "instance_path": str(instance_path), "seed": int(seed), "original": None if pd.isna(run["value"]) else run["value"],
            "label": f"{run['config']} · {run['instancia']} · run {run['corrida']} ({run['lanzamiento']})"}


def run_details(run: dict) -> dict:
    """Completa una corrida leída de summary.csv con las rutas y asignaciones de su run_<k>.csv."""
    if isinstance(run.get("routes"), str) and isinstance(run.get("student_assignments"), str):
        return run
    try:
        details = pd.read_csv(run["archivo"]).iloc[0].to_dict()
    except Exception:
        return run
    return {**run, **{key: details[key] for key in ("student_assignments", "routes") if key in details}}


def rebuild_solution(run: dict):
    """
    Reconstruye el problema (con la asignación guardada) y la solución a partir de las columnas del CSV.
    """
    instance_path = find_instance(run)
    if instance_path is None:
        raise ValueError(f"No se encontró la instancia {run['instancia']}")
    problem = ProblemSBRP()
    problem.construct(FileDataInputSBRP(str(instance_path)).conform())
    stops = {stop.id: stop for stop in problem.stops}
    students = {student.id: student for student in problem.students}

    for stop_name, student_names in ast.literal_eval(run["student_assignments"]).items():
        stop = stops[int(stop_name.replace("Stop", ""))]
        for student_name in student_names:
            students[int(student_name.replace("student", ""))].assigned_stop = stop
            stop.num_assigned_students += 1

    routes = []
    for _, content in ROUTE_PATTERN.findall(run["routes"]):
        names = [name.strip() for name in content.split(",") if name.strip()]
        routes.append(Route(stops=[problem.school if name == "School" else stops[int(name.replace("Stop", ""))]
                                   for name in names]))
    return problem, SolutionRouteSBRP(routes=routes)


def fmt(value, pattern="{:.2f}", empty="—"):
    """Formatea un valor numérico del CSV, que puede faltar."""
    return empty if value is None or pd.isna(value) else pattern.format(value)


# ------------------------- Carga y filtros -------------------------
c1, c2 = st.columns([5, 1], vertical_alignment="bottom")
results_dir = c1.text_input("Carpeta de resultados", str(common.results_dir()),
                            help="Carpeta donde app/main.py crea un lanzamiento por ejecución (<fecha_hora>/config<N>/...). "
                                 "También se leen resultados antiguos con config<N>/ directamente en la carpeta.")
if c2.button("Recargar", width="stretch", help="Vuelve a leer los CSV (por ejemplo, tras una nueva ejecución)."):
    load_runs.clear()
    st.rerun()
if not Path(results_dir).is_dir():
    st.info(f"No existe la carpeta {results_dir}. Ejecuta app/main.py para generar resultados o indica otra carpeta.")
    st.stop()

runs = load_runs(results_dir)
if runs.empty:
    st.info("La carpeta no contiene resultados con la estructura [<lanzamiento>/]config<N>/<instancia>/run_<k>.csv.")
    st.stop()
if "error" in runs:
    for _, failed in runs[runs["error"].notna()].iterrows():
        st.warning(f"No se pudo leer {failed['archivo']}: {failed['error']}")
    runs = runs[runs["error"].isna()]
    if runs.empty:
        st.stop()

# Lanzamientos del más reciente al más antiguo (el nombre de la carpeta es su fecha y hora); la carpeta raíz al final
launches = sorted((l for l in runs["lanzamiento"].unique() if l != ROOT_LAUNCH), key=lambda l: Path(l).name, reverse=True)
launches += [ROOT_LAUNCH] if ROOT_LAUNCH in set(runs["lanzamiento"]) else []
c0, c1, c2 = st.columns([2, 2, 3])
launch = c0.selectbox("Lanzamiento", ["Todos"] + launches, index=1 if launches else 0,
                      help="Cada ejecución de app/main.py es un lanzamiento (carpeta <fecha_hora>). "
                           "Por defecto se muestra el más reciente.")
if launch != "Todos":
    runs = runs[runs["lanzamiento"] == launch]
configs = c1.multiselect("Configuraciones", sorted(runs["config"].unique(), key=common._natural_key),
                         placeholder="Todas")
instances = c2.multiselect("Instancias", sorted(runs["instancia"].unique(), key=common._natural_key),
                           placeholder="Todas")
mask = pd.Series(True, index=runs.index)
if configs:
    mask &= runs["config"].isin(configs)
if instances:
    mask &= runs["instancia"].isin(instances)
filtered = runs[mask]

st.caption(f"{len(filtered)} de {len(runs)} corridas · {filtered['config'].nunique()} configuraciones · "
           f"{filtered['instancia'].nunique()} instancias")
if filtered.empty:
    st.info("Ninguna corrida cumple los filtros: esas configuraciones no se ejecutaron sobre esas instancias.")
    st.stop()

tab_summary, tab_runs, tab_detail, tab_report = st.tabs(["Resumen", "Corridas", "Detalle de una corrida", "Informe"])

with tab_summary:
    if filtered["config"].nunique() > MAX_MATRIX_CONFIGS:
        # Con muchas configuraciones (p. ej. una rejilla) la matriz instancia × configuración no es legible
        by_config = filtered.groupby("config").agg(corridas=("value", "size"), distancia_media=("value", "mean"),
                                                   gap_medio=("gap", "mean"), mejor_gap=("gap", "min"))
        by_config = by_config.sort_values(["gap_medio", "distancia_media"]).reset_index()
        st.markdown(f"**{len(by_config)} configuraciones**, ordenadas por gap medio. Para analizar un experimento "
                    "de rejilla con su ranking estadístico y el efecto de cada operador, usa la página "
                    "**Calibración**.")
        st.dataframe(by_config, hide_index=True, width="stretch", column_config={
            "config": st.column_config.TextColumn("Configuración"),
            "corridas": st.column_config.NumberColumn("Corridas"),
            "distancia_media": st.column_config.NumberColumn("Distancia media", format="%.2f"),
            "gap_medio": st.column_config.NumberColumn("Gap medio", format="percent"),
            "mejor_gap": st.column_config.NumberColumn("Mejor gap", format="percent"),
        })
    else:
        pivot = filtered.pivot_table(index="instancia", columns="config", values="value", aggfunc="mean")
        pivot = pivot.reindex(sorted(pivot.index, key=common._natural_key))
        pivot = pivot[sorted(pivot.columns, key=common._natural_key)]
        st.markdown("**Distancia media por instancia y configuración** (la menor de cada fila, en negrita y resaltada)")
        # Texto oscuro explícito para que el resaltado se lea también con el tema oscuro
        st.dataframe(pivot.style.format("{:.2f}", na_rep="—").highlight_min(
            axis=1, props=f"background-color: {common.TABLE_HIGHLIGHT}; color: #0b0b0b; font-weight: bold"), width="stretch")
        if filtered["gap"].notna().any():
            gaps = filtered.pivot_table(index="instancia", columns="config", values="gap", aggfunc="mean")
            gaps = gaps.reindex(sorted(gaps.index, key=common._natural_key))
            gaps = gaps[sorted(gaps.columns, key=common._natural_key)]
            gaps.loc["Media"] = gaps.mean()
            st.markdown("**Gap medio sobre el mejor conocido** (0% = iguala el mejor valor conocido; negativo = lo mejora)")
            st.dataframe(gaps.style.format("{:+.1%}", na_rep="—").highlight_min(
                axis=1, props=f"background-color: {common.TABLE_HIGHLIGHT}; color: #0b0b0b; font-weight: bold"),
                width="stretch")
            st.caption("Mejores conocidos: óptimos y soluciones de Schittekat et al. (2013) y de la tesis de Pérez Pérez "
                       "(2020). Ver data/instances/best_known.csv.")
        feasibility = filtered.groupby(["config", "factibilidad"]).size().unstack(fill_value=0)
        feasibility = feasibility.reindex(columns=[c for c in ("Factible", "Infactible", "Sin dato") if c in feasibility])
        st.markdown("**Factibilidad registrada por configuración** (número de corridas)")
        st.dataframe(feasibility, width="stretch")
        if "Sin dato" in feasibility:
            st.caption("«Sin dato»: resultados antiguos sin columna de factibilidad. Revalídalos en «Detalle de una corrida».")

with tab_runs:
    shown = filtered.copy()
    if "assignment" in shown:
        shown["assignment"] = shown["assignment"].fillna("").map(lambda a: common.operator_label(a) if a else "")
    columns = [c for c in ["config", "instancia", "corrida", "value", "mejor_conocido", "gap", "assignment",
                           "assignment_changes", "iteration", "execution_time", "stop_reason", "stop_iteration",
                           "factibilidad", "violations"] if c in shown]
    st.dataframe(shown[columns], hide_index=True, width="stretch", column_config={
        "config": st.column_config.TextColumn("Configuración"),
        "instancia": st.column_config.TextColumn("Instancia"),
        "corrida": st.column_config.NumberColumn("Corrida"),
        "value": st.column_config.NumberColumn("Distancia", format="%.2f"),
        "mejor_conocido": st.column_config.NumberColumn("Mejor conocido", format="%.2f"),
        "gap": st.column_config.NumberColumn("Gap", format="percent",
                                             help="Cuánto peor que el mejor valor conocido (0% = lo iguala)."),
        "assignment": st.column_config.TextColumn("Reparto ganador",
                                                  help="Asignación que ganó en el portafolio (vacío si se usó una sola)."),
        "assignment_changes": st.column_config.NumberColumn(
            "Cambios en la asignación", help="Paradas cerradas o sustituidas tras el algoritmo."),
        "iteration": st.column_config.NumberColumn("Generación de la mejor"),
        "execution_time": st.column_config.NumberColumn("Tiempo (s)", format="%.1f"),
        "stop_reason": st.column_config.TextColumn("Parada"),
        "stop_iteration": st.column_config.NumberColumn("Generaciones"),
        "factibilidad": st.column_config.TextColumn("Factibilidad registrada"),
        "violations": st.column_config.TextColumn("Violaciones registradas"),
    })

with tab_detail:
    # Selección en cascada: un lanzamiento puede tener miles de corridas
    d1, d2, d3 = st.columns([2, 3, 2])
    detail_config = d1.selectbox("Configuración", sorted(filtered["config"].unique(), key=common._natural_key),
                                 key="detail-config")
    in_config = filtered[filtered["config"] == detail_config]
    detail_instance = d2.selectbox("Instancia", sorted(in_config["instancia"].unique(), key=common._natural_key),
                                   format_func=common.instance_name, key="detail-instance")
    candidates = in_config[in_config["instancia"] == detail_instance]
    choice = d3.selectbox("Corrida", candidates.index.tolist(), key="detail-run",
                          format_func=lambda i: f"run {candidates.loc[i, 'corrida']} · {fmt(candidates.loc[i, 'value'])}"
                                                + (f" · {candidates.loc[i, 'lanzamiento']}" if launch == "Todos" else ""))
    run = run_details(filtered.loc[choice].to_dict())
    request = replay_request(run)
    if request:
        if st.button("▶ Reproducir en vivo", type="primary",
                     help="Abre «Ejecutar en vivo» con la configuración guardada y la semilla de esta corrida, "
                          "para ver generación a generación cómo se llegó a este resultado."):
            st.session_state["replay_request"] = request
            st.switch_page("views/live_run.py")
    else:
        st.caption("Esta corrida no se puede reproducir: no registra semilla o su lanzamiento no tiene manifest.json "
                   "(resultados anteriores a la ejecución por lanzamientos).")
    c1, c2, c3, c4 = st.columns(4)
    c1.metric("Distancia", fmt(run["value"]),
              delta=f"{run['gap']:+.1%} sobre el mejor conocido" if pd.notna(run.get("gap")) else None,
              delta_color="inverse", help=f"Mejor conocido: {common.best_known_text(run['instancia']) or 'sin dato'}")
    c2.metric("Encontrada en la generación", fmt(run.get("iteration"), "{:.0f}"))
    c3.metric("Tiempo", fmt(run.get("execution_time"), "{:.1f} s"))
    c4.metric("Factibilidad registrada", run["factibilidad"],
              help="La que guardó app/main.py al ejecutar. Puede diferir de la revalidación si el validador cambió.")

    left, right = st.columns([3, 2])
    try:
        problem, solution = rebuild_solution(run)
        violations = problem.violations(solution)
        recomputed = problem.objective_function(solution)
        with right:
            st.markdown("**Revalidación con el validador actual**")
            if violations:
                st.error("Infactible: " + "; ".join(violations))
            else:
                st.success("Factible")
            if pd.notna(run["value"]) and abs(recomputed - run["value"]) > 1e-6:
                st.warning(f"La distancia recalculada ({recomputed:.2f}) no coincide con la guardada ({fmt(run['value'])}).")
            else:
                st.caption(f"Distancia recalculada: {recomputed:.2f} (coincide con la guardada).")
            routes = common.routes_table(problem, solution)
            st.dataframe(routes, hide_index=True, width="stretch",
                         column_config={"Ocupación": st.column_config.ProgressColumn(
                             "Ocupación", format="percent", min_value=0, max_value=1),
                             "Distancia": st.column_config.NumberColumn("Distancia", format="%.2f")})
        left.plotly_chart(common.solution_figure(problem, solution, height=480, dark=widgets.is_dark()),
                          width="stretch", alt=f"Mapa de las {len(routes)} rutas de la corrida.")
    except Exception as error:
        right.warning(f"No se pudo reconstruir la solución: {error}")
        image = Path(run["archivo"]).with_name(f"run_{run['corrida']}_result.png")
        if image.exists():
            left.image(str(image), caption="Imagen guardada por app/main.py")

    if isinstance(run.get("violations"), str) and run["violations"]:
        st.warning(f"Violaciones registradas en el CSV: {run['violations']}")

with tab_report:
    st.markdown("**Informe del lanzamiento**: calidad respecto al mejor valor conocido, comparación con Schittekat et al. "
                "(2013) y la tesis de Pérez Pérez (2020) con la prueba de Wilcoxon, resultados por tipo de instancia y "
                "nuevos mejores valores conocidos, en Markdown, HTML, PDF y CSV (lo mismo que `python app/report.py`).")
    if launch == "Todos":
        st.info("Elige un lanzamiento concreto en el selector de arriba para generar su informe.")
    else:
        launch_dir = Path(results_dir) / launch if launch != ROOT_LAUNCH else Path(results_dir)
        report_dir = launch_dir / "report"
        if not (launch_dir / "summary.csv").exists():
            st.warning("Este lanzamiento no tiene summary.csv (no terminó o es anterior a los lanzamientos), así que no "
                       "se puede generar su informe.")
        else:
            if st.button("Generar informe" if not (report_dir / "report.html").exists() else "Regenerar informe",
                         type="primary"):
                with st.spinner("Generando el informe (incluido el PDF)…"):
                    done = subprocess.run([sys.executable, str(common.ROOT / "app" / "report.py"), str(launch_dir)],
                                          cwd=common.ROOT, capture_output=True, text=True, encoding="utf-8")
                if done.returncode != 0:
                    st.error("No se pudo generar el informe:\n\n" + (done.stderr or done.stdout)[-1500:])
                elif "No se generó el PDF" in done.stdout:
                    st.warning("Informe generado sin PDF: no se encontró Edge, Chrome ni Chromium.")
            if (report_dir / "report.html").exists():
                st.caption(f"Archivos en {report_dir}")
                d1, d2, d3 = st.columns(3)
                for column, name, mime, label in ((d1, "report.pdf", "application/pdf", "Descargar PDF"),
                                                  (d2, "report.html", "text/html", "Descargar HTML"),
                                                  (d3, "report.md", "text/markdown", "Descargar Markdown")):
                    if (report_dir / name).exists():
                        column.download_button(label, (report_dir / name).read_bytes(), f"{launch}_{name}", mime,
                                               width="stretch")
                # El informe HTML es autocontenido (gráficas incluidas): se muestra tal cual
                components.html((report_dir / "report.html").read_text(encoding="utf-8"), height=900, scrolling=True)
