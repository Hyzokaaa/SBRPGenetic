/* Caminos de aumento de StudentFlow. Recorre rutas y grupos en el mismo orden que la versión en Python (los grupos de
 * una ruta están en orden de inserción, como en un dict), así que llega exactamente al mismo reparto. */
#include <stdlib.h>
#include <string.h>

typedef struct {
    int groups, routes, capacity;
    const int *reach_start, *reach, *route_of; /* paradas de cada grupo; ruta de cada parada (-1 si no se visita) */
    int *flow_group, *flow_amount, *count;     /* capacity casillas por ruta, count usadas */
    int *load;
    int *targets, *target_count;               /* rutas que alcanza cada grupo; target_count -1: sin calcular */
    int *parent_group, *parent_route, *queue, *starts;
    int *in_queue, *expanded, *seen;           /* marcas: valen si contienen la marca actual */
    int mark, seen_mark;
} State;

static int *targets_of(State *s, int group)
{
    int *list = s->targets + (size_t)group * s->routes;
    if (s->target_count[group] < 0) {
        int n = 0;
        s->seen_mark++;
        for (int k = s->reach_start[group]; k < s->reach_start[group + 1]; k++) {
            const int route = s->route_of[s->reach[k]];
            if (route >= 0 && s->seen[route] != s->seen_mark) {
                s->seen[route] = s->seen_mark;
                list[n++] = route;
            }
        }
        s->target_count[group] = n;
    }
    return list;
}

static int find(const State *s, int route, int group)
{
    const int *groups = s->flow_group + (size_t)route * s->capacity;
    for (int k = 0; k < s->count[route]; k++)
        if (groups[k] == group)
            return k;
    return -1;
}

static void add(State *s, int route, int group, int amount)
{
    const size_t base = (size_t)route * s->capacity;
    int k = find(s, route, group);
    if (k < 0) {
        k = s->count[route]++;
        s->flow_group[base + k] = group;
        s->flow_amount[base + k] = 0;
    }
    s->flow_amount[base + k] += amount;
}

static void take(State *s, int route, int group, int amount)
{
    const size_t base = (size_t)route * s->capacity;
    const int k = find(s, route, group);
    s->flow_amount[base + k] -= amount;
    if (!s->flow_amount[base + k]) {
        const size_t after = (size_t)(--s->count[route] - k) * sizeof(int);
        memmove(s->flow_group + base + k, s->flow_group + base + k + 1, after);
        memmove(s->flow_amount + base + k, s->flow_amount + base + k + 1, after);
    }
}

/* Ruta con sitio a la que llega un camino de aumento desde las rutas de starts, o -1. */
static int search(State *s, int start_count)
{
    int head = 0, tail = 0;
    s->mark++;
    for (int k = 0; k < start_count; k++) {
        const int route = s->starts[k];
        s->in_queue[route] = s->mark;
        s->parent_route[route] = -1;
        s->queue[tail++] = route;
    }
    for (int k = 0; k < start_count; k++)
        if (s->load[s->starts[k]] < s->capacity)
            return s->starts[k];
    while (head < tail && tail < s->routes) {
        const int route = s->queue[head++];
        const int *groups = s->flow_group + (size_t)route * s->capacity;
        for (int k = 0; k < s->count[route]; k++) {
            const int other = groups[k];
            if (s->expanded[other] == s->mark)
                continue;
            s->expanded[other] = s->mark;
            const int *reached = targets_of(s, other);
            for (int j = 0; j < s->target_count[other]; j++) {
                const int target = reached[j];
                if (s->in_queue[target] == s->mark)
                    continue;
                s->in_queue[target] = s->mark;
                s->parent_group[target] = other;
                s->parent_route[target] = route;
                if (s->load[target] < s->capacity)
                    return target;
                s->queue[tail++] = target;
            }
        }
    }
    return -1;
}

static int push(State *s, int group, int units)
{
    const int *reached = targets_of(s, group);
    const int n = s->target_count[group];
    for (int k = 0; k < n; k++) { /* ordenadas por inserción: son pocas */
        int j = k;
        for (; j > 0 && s->starts[j - 1] > reached[k]; j--)
            s->starts[j] = s->starts[j - 1];
        s->starts[j] = reached[k];
    }
    while (n && units) {
        const int found = search(s, n);
        if (found < 0)
            return units;
        int amount = s->capacity - s->load[found];
        if (units < amount)
            amount = units;
        for (int r = found; s->parent_route[r] >= 0; r = s->parent_route[r]) {
            const int from = s->parent_route[r];
            const int there = s->flow_amount[(size_t)from * s->capacity + find(s, from, s->parent_group[r])];
            if (there < amount)
                amount = there;
        }
        s->load[found] += amount;
        int route = found;
        for (; s->parent_route[route] >= 0; route = s->parent_route[route]) {
            add(s, route, s->parent_group[route], amount);
            take(s, s->parent_route[route], s->parent_group[route], amount);
        }
        add(s, route, group, amount);
        units -= amount;
    }
    return units;
}

/* Coloca las unidades pendientes de cada grupo. in_group e in_amount traen los grupos de todas las rutas seguidos (count
 * dice cuántos tiene cada una); flow_group y flow_amount, con capacity casillas por ruta, reciben el reparto, y count y
 * load se actualizan. left recibe las unidades de cada pendiente que no caben; con all_or_nothing se para en la primera
 * que no cabe. Devuelve 1 si caben todas, 0 si no y -1 si no hay memoria. */
int place_students(int groups, int routes, int capacity, const int *reach_start, const int *reach,
                   const int *route_of, const int *in_group, const int *in_amount, int *flow_group, int *flow_amount,
                   int *count, int *load, int pending, const int *pending_group, const int *pending_units, int *left,
                   int all_or_nothing)
{
    const size_t g = (size_t)groups, r = (size_t)routes;
    int *memory = calloc(g * r + 2 * g + 6 * r + 1, sizeof(int));
    if (!memory)
        return -1;
    State s = {.groups = groups, .routes = routes, .capacity = capacity, .reach_start = reach_start, .reach = reach,
               .route_of = route_of, .flow_group = flow_group, .flow_amount = flow_amount, .count = count,
               .load = load};
    int *next = memory;
    s.targets = next, next += g * r;
    s.target_count = next, next += g;
    s.expanded = next, next += g;
    s.parent_group = next, next += r;
    s.parent_route = next, next += r;
    s.queue = next, next += r;
    s.starts = next, next += r;
    s.in_queue = next, next += r;
    s.seen = next;
    for (int k = 0; k < groups; k++)
        s.target_count[k] = -1;
    for (size_t k = 0, from = 0; k < r; from += count[k++]) {
        memcpy(flow_group + k * capacity, in_group + from, count[k] * sizeof(int));
        memcpy(flow_amount + k * capacity, in_amount + from, count[k] * sizeof(int));
    }
    int complete = 1;
    for (int k = 0; k < pending; k++) {
        left[k] = push(&s, pending_group[k], pending_units[k]);
        if (left[k]) {
            complete = 0;
            if (all_or_nothing)
                break;
        }
    }
    free(memory);
    return complete;
}
