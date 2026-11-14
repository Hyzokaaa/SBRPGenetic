from pathlib import Path

import streamlit as st

import common
import widgets


@st.cache_resource(show_spinner="Cargando instancia…")
def cached_problem(instance_label: str, assign_strategy: str):
    return common.load_problem(common.list_instances()[instance_label], assign_strategy)


st.title("SBRPGenetic")
st.caption("Laboratorio del algoritmo genético para el problema de ruteo de autobuses escolares (SBRP).")

# Configuración recomendada: la mejor validada en las 120 instancias (ver README)
RECOMMENDED = "config19"


@st.cache_data(show_spinner=False)
def recommended_status(summary_path: str, stamp: float):
    """Cifras clave de la configuración recomendada en un lanzamiento (stamp invalida la caché si cambia)."""
    from src.analysis import report
    runs = report.load_runs([Path(summary_path).parent])
    runs = runs[runs["config"] == RECOMMENDED]
    table = report.per_instance(runs)
    quality = report.quality(table).iloc[0]
    references = report.against_references(table)
    references = references[references["valor"] == "mejor de las semillas"].set_index("referencia")["diferencia_media"]
    return quality.to_dict(), references.to_dict()


def latest_launch_with(config: str):
    """summary.csv más reciente que incluye la configuración, o None."""
    for summary in sorted(common.RESULTS_DIR.glob("*/summary.csv"), key=lambda p: p.parent.name, reverse=True):
        with open(summary, encoding="utf-8") as file:
            if any(line.startswith(config + ",") for line in file):
                return summary
    return None


summary_file = latest_launch_with(RECOMMENDED) if common.RESULTS_DIR.exists() else None
with st.container(border=True):
    st.markdown(f"**Estado actual · {RECOMMENDED}** (configuración recomendada)")
    if summary_file is None:
        st.caption(f"Aún no hay resultados de {RECOMMENDED} en results/. Genéralos con "
                   f"`python app/main.py --configs {RECOMMENDED.removeprefix('config')} --runs 10` para ver aquí cómo "
                   "se compara con el mejor valor conocido y con los trabajos anteriores.")
    else:
        quality, versus = recommended_status(str(summary_file), summary_file.stat().st_mtime)
        from src.analysis.report import REFERENCES
        cards = [
            ("Gap medio", f"{quality['gap_medio_mejor']:+.2%}", "Diferencia media con el mejor valor conocido de cada "
                                                                 "instancia (mejor de las semillas)."),
            ("Gap mediano", f"{quality['gap_mediano_mejor']:+.2%}", "La mitad de las instancias está por debajo."),
            ("Igualan / mejoran", f"{quality['igualan_mejor_conocido']} / {quality['nuevos_mejores']}",
             f"Instancias que igualan o mejoran el mejor valor conocido, de {quality['instancias']}."),
            ("Óptimos alcanzados", f"{quality['óptimos_alcanzados']} / {quality['óptimos_probados']}",
             "Óptimos probados (MIP o cota inferior) que se alcanzan."),
            ("Frente a Schittekat", f"{versus.get(REFERENCES['grasp_vnd'], float('nan')):+.2%}",
             "Diferencia media con el GRASP+VND de Schittekat et al. (2013). Negativo = mejor."),
            ("Frente a la tesis", f"{versus.get(REFERENCES['hill_climbing_2020'], float('nan')):+.2%}",
             "Diferencia media con la tesis de Pérez Pérez (2020). Negativo = mejor."),
        ]
        for column, (label, value, help_text) in zip(st.columns(len(cards)), cards):
            column.metric(label, value, help=help_text)
        st.caption(f"Lanzamiento {summary_file.parent.name} · {int(quality['corridas'])} corridas. El informe completo "
                   "se genera en «Resultados guardados» → «Informe».")

PAGES = [
    ("views/live_run.py", "Ejecutar en vivo", "▶️",
     "Ejecuta el GA con cualquier configuración u operador y sigue la convergencia generación a generación."),
    ("views/operator_lab.py", "Laboratorio de operadores", "🧪",
     "Aplica un cruce o una mutación a dos padres y mira qué hereda el hijo y qué corrige la reparación."),
    ("views/compare.py", "Comparar configuraciones", "📊",
     "Ejecuta varias configuraciones con varias semillas en paralelo y compara sus distancias."),
    ("views/results.py", "Resultados guardados", "🗂️",
     "Explora los CSV que genera app/main.py y revalida corridas antiguas."),
]
for column, (page, title, icon, description) in zip(st.columns(len(PAGES)), PAGES):
    with column.container(border=True):
        st.page_link(page, label=title, icon=icon)
        st.caption(description)

st.subheader("Instancia")
col1, col2 = st.columns(2)
instance_label, _ = widgets.instance_select(col1)
assign_options = common.operator_names("stop_assign")
assign_strategy = col2.selectbox("Estrategia de asignación", assign_options,
                                 index=assign_options.index("H_STUDENT_TO_CLOSEST_STOP_STRATEGY"),
                                 format_func=common.operator_label,
                                 help="Cómo se asigna cada estudiante a una parada dentro de su distancia a pie.")

try:
    problem = cached_problem(instance_label, assign_strategy)
except Exception as error:
    st.error(f"No se pudo asignar a todos los estudiantes de {common.instance_name(instance_label)}: {error}. "
             "Algún estudiante no tiene ninguna parada dentro de su distancia a pie con esta estrategia: "
             "prueba otra estrategia de asignación u otra instancia.")
    st.stop()

summary = common.instance_summary(problem)
for column, (label, value) in zip(st.columns(len(summary)), summary.items()):
    column.metric(label, value, help=common.SUMMARY_HELP.get(label))

show_students = st.toggle("Mostrar estudiantes y su parada asignada", value=True)
st.plotly_chart(common.instance_figure(problem, show_students=show_students, show_assignment=show_students,
                                       dark=widgets.is_dark()),
                width="stretch",
                alt=f"Mapa de la instancia {common.instance_name(instance_label)}: escuela, paradas y estudiantes.")
st.caption("★ escuela · ● parada (tamaño según estudiantes asignados) · ○ parada sin estudiantes · "
           "punto pequeño gris: estudiante, unido a su parada. Pasa el ratón por encima para ver los identificadores.")
