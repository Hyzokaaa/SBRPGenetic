/* Recorrido exacto escuela -> paradas -> escuela (Held-Karp). Hace las mismas operaciones y en el mismo orden que
 * RouteSequencer.exact, así que devuelve exactamente la misma longitud y el mismo orden. Se compila con
 * python -m src.native.build; sin compilar, se usa la versión en Python. */
#include <math.h>

#define MAX_SIZE 12

/* rows: distancias entre las size paradas; out: distancia de la escuela a cada una; back: de cada una a la escuela.
 * order recibe las posiciones en el orden de visita. Devuelve la longitud, o -1 si size no está en 1..MAX_SIZE. */
double held_karp(int size, const double *rows, const double *out, const double *back, int *order)
{
    static _Thread_local double cost[(1 << MAX_SIZE) * MAX_SIZE];
    static _Thread_local signed char previous[(1 << MAX_SIZE) * MAX_SIZE];
    if (size < 1 || size > MAX_SIZE)
        return -1.0;
    const int full = (1 << size) - 1;
    for (int k = 0; k < (1 << size) * size; k++) {
        cost[k] = INFINITY;
        previous[k] = -1;
    }
    for (int i = 0; i < size; i++)
        cost[(1 << i) * size + i] = out[i];
    for (int mask = 1; mask <= full; mask++)
        for (int last = 0; last < size; last++) {
            const double current = cost[mask * size + last];
            if (current == INFINITY)
                continue;
            for (int next = 0; next < size; next++) {
                if (mask & (1 << next))
                    continue;
                const int key = (mask | (1 << next)) * size + next;
                const double value = current + rows[last * size + next];
                if (value < cost[key]) {
                    cost[key] = value;
                    previous[key] = (signed char)last;
                }
            }
        }
    int end = 0;
    for (int i = 1; i < size; i++)
        if (cost[full * size + i] + back[i] < cost[full * size + end] + back[end])
            end = i;
    int mask = full, last = end;
    for (int k = size - 1; k >= 0; k--) {
        order[k] = last;
        const int before = previous[mask * size + last];
        mask ^= 1 << last;
        last = before;
    }
    return cost[full * size + end] + back[end];
}
