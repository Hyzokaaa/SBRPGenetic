EPSILON = 1e-7


class RouteSequencer:
    """
    Orden más corto conocido para recorrer un conjunto de paradas desde la escuela (escuela → paradas → escuela):
    exacto (Held-Karp) hasta exact_size paradas y, por encima, inserción más barata con 2-opt y or-opt. Guarda cada
    recorrido calculado, así que cada conjunto de paradas se ordena una sola vez. Las paradas se indican por su
    identificador; la escuela es el 0.
    """

    def __init__(self, problem, exact_size: int = 9):
        if exact_size < 1:
            raise ValueError("exact_size debe ser >= 1")
        self.exact_size = exact_size
        matrix = problem.distance_matrix
        size = len(problem.stops) + 1
        self.matrix = [[float(matrix[a][b]) for b in range(size)] for a in range(size)]
        self.tours = {}

    def tour(self, stops: frozenset):
        """(longitud, orden) del recorrido más corto conocido escuela → paradas → escuela."""
        if stops not in self.tours:
            ordered = tuple(sorted(stops))
            self.tours[stops] = self.exact(ordered) if len(ordered) <= self.exact_size else self.heuristic(ordered)
        return self.tours[stops]

    def remember(self, order):
        """Guarda el orden dado para sus paradas si es más corto que el conocido (por ejemplo, el de una solución)."""
        stops = frozenset(order)
        known = self.tour(stops)
        if len(stops) > self.exact_size:
            known = min(known, self.local_search(order))
        given = self.length(order)
        self.tours[stops] = known if known[0] <= given else (given, tuple(order))

    def length(self, order) -> float:
        matrix = self.matrix
        path = [0] + list(order) + [0]
        return sum(matrix[a][b] for a, b in zip(path, path[1:]))

    def exact(self, subset):
        matrix, size = self.matrix, len(subset)
        if size == 0:
            return 0.0, ()
        if size == 1:
            return 2 * matrix[0][subset[0]], subset
        best = {(1 << i, i): (matrix[0][subset[i]], -1) for i in range(size)}
        for mask in range(1, 1 << size):
            for last in range(size):
                current = best.get((mask, last))
                if current is None:
                    continue
                for following in range(size):
                    if mask & (1 << following):
                        continue
                    key = (mask | (1 << following), following)
                    value = current[0] + matrix[subset[last]][subset[following]]
                    if value < best.get(key, (float("inf"),))[0]:
                        best[key] = (value, last)
        full = (1 << size) - 1
        end = min(range(size), key=lambda i: (best[(full, i)][0] + matrix[subset[i]][0], i))
        order, mask, last = [], full, end
        while last != -1:
            order.append(subset[last])
            mask, last = mask ^ (1 << last), best[(mask, last)][1]
        return best[(full, end)][0] + matrix[subset[end]][0], tuple(reversed(order))

    def heuristic(self, subset):
        matrix = self.matrix
        order = []
        for stop in sorted(subset, key=lambda s: (-matrix[0][s], s)):  # inserción más barata, de lejos a cerca
            path = [0] + order + [0]
            position = min(range(len(path) - 1), key=lambda i: (
                matrix[path[i]][stop] + matrix[stop][path[i + 1]] - matrix[path[i]][path[i + 1]], i))
            order.insert(position, stop)
        return self.local_search(order)

    def local_search(self, order):
        """2-opt y or-opt hasta que ninguno acorta el recorrido."""
        matrix = self.matrix
        order = list(order)
        improved = True
        while improved:
            improved = False
            path = [0] + order + [0]
            for i in range(1, len(path) - 2):
                for j in range(i + 1, len(path) - 1):
                    if matrix[path[i - 1]][path[j]] + matrix[path[i]][path[j + 1]] < \
                            matrix[path[i - 1]][path[i]] + matrix[path[j]][path[j + 1]] - EPSILON:
                        path[i:j + 1] = reversed(path[i:j + 1])
                        improved = True
            order = path[1:-1]
            for k in range(len(order)):
                stop, rest = order[k], order[:k] + order[k + 1:]
                base = self.length(order)
                position = min(range(len(rest) + 1), key=lambda i: (self.length(rest[:i] + [stop] + rest[i:]), i))
                candidate = rest[:position] + [stop] + rest[position:]
                if self.length(candidate) < base - EPSILON:
                    order = candidate
                    improved = True
        return self.length(order), tuple(order)
