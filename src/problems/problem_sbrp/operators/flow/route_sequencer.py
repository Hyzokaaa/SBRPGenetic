from src.native import held_karp

EPSILON = 1e-7
# Recorridos exactos que se conservan por problema
EXACT_CACHE_SIZE = 100000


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
        self.exact_tours = self.shared_exact_tours(problem)

    @staticmethod
    def shared_exact_tours(problem):
        """
        Recorridos exactos ya calculados del problema. Solo dependen de las distancias, así que los comparten todas las
        búsquedas sobre él (el memético hace una por solución de la élite); tours sigue siendo propio de cada una.
        """
        shared = getattr(problem, "_exact_tours", None)
        if shared is None or shared[0] is not problem.distance_matrix:
            shared = problem._exact_tours = (problem.distance_matrix, {})
        return shared[1]

    def tour(self, stops: frozenset):
        """(longitud, orden) del recorrido más corto conocido escuela → paradas → escuela."""
        if stops not in self.tours:
            ordered = tuple(sorted(stops))
            self.tours[stops] = self.shared_exact(ordered) if len(ordered) <= self.exact_size \
                else self.heuristic(ordered)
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

    def shared_exact(self, subset):
        found = self.exact_tours.get(subset)
        if found is None:
            if len(self.exact_tours) >= EXACT_CACHE_SIZE:
                self.exact_tours.clear()
            found = self.exact_tours[subset] = self.exact(subset)
        return found

    def exact(self, subset):
        matrix, size = self.matrix, len(subset)
        if size == 0:
            return 0.0, ()
        if size == 1:
            return 2 * matrix[0][subset[0]], subset
        if held_karp.native is not None and size <= held_karp.MAX_SIZE:
            return held_karp.solve(matrix, subset)  # mismo resultado, compilado
        # cost[mask * size + last]: recorrido más corto que sale de la escuela, visita mask y acaba en last
        inf = float("inf")
        cost, previous = [inf] * ((1 << size) * size), [-1] * ((1 << size) * size)
        rows = [[matrix[a][b] for b in subset] for a in subset]
        for i in range(size):
            cost[(1 << i) * size + i] = matrix[0][subset[i]]
        for mask in range(1, 1 << size):
            base = mask * size
            for last in range(size):
                current = cost[base + last]
                if current == inf:
                    continue
                row = rows[last]
                for following in range(size):
                    bit = 1 << following
                    if mask & bit:
                        continue
                    key = (mask | bit) * size + following
                    value = current + row[following]
                    if value < cost[key]:
                        cost[key], previous[key] = value, last
        full = (1 << size) - 1
        end = min(range(size), key=lambda i: (cost[full * size + i] + matrix[subset[i]][0], i))
        order, mask, last = [], full, end
        while last != -1:
            order.append(subset[last])
            mask, last = mask ^ (1 << last), previous[mask * size + last]
        return cost[full * size + end] + matrix[subset[end]][0], tuple(reversed(order))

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
