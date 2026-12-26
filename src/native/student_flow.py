"""Acceso a la versión compilada de los caminos de aumento de StudentFlow (ver build.py)."""
import ctypes
from array import array
from itertools import chain, repeat

from src.native.library import function

MIN_GROUPS = 100  # medido en 13 instancias: por debajo, la versión en Python es más rápida
INT, INTS = ctypes.c_int, ctypes.c_void_p
native = function("place_students", [INT, INT, INT, INTS, INTS, INTS, INTS, INTS, INTS, INTS, INTS, INTS, INT,
                                     INTS, INTS, INTS, INT], INT)


class Reach:
    """Paradas que alcanza cada grupo, en el orden en que las recorre la versión en Python."""

    def __init__(self, group_reach):
        self.stops = sorted(set().union(*group_reach))
        index = {stop: k for k, stop in enumerate(self.stops)}
        self.start, self.reach = array("i", [0]), array("i")
        for stops in group_reach:
            self.reach.extend(index[stop] for stop in stops)
            self.start.append(len(self.reach))


def address(values):
    return values.buffer_info()[0]


def place(reach, capacity, route_of, flow, load, pending, all_or_nothing):
    """
    Unidades de cada grupo pendiente que no caben, tras actualizar flow y load. Con all_or_nothing, None (y el estado
    sin tocar) si alguna no cabe.
    """
    routes = len(flow)
    in_groups = array("i", chain.from_iterable(flow))
    in_amounts = array("i", chain.from_iterable(map(dict.values, flow)))
    room = bytes(4 * capacity * routes)
    groups, amounts = array("i", room), array("i", room)
    count, new_load = array("i", map(len, flow)), array("i", load)
    where = array("i", map(route_of.get, reach.stops, repeat(-1)))
    names, units = array("i", pending), array("i", pending.values())
    left = array("i", bytes(4 * len(names)))
    result = native(len(reach.start) - 1, routes, capacity, address(reach.start), address(reach.reach),
                    address(where), address(in_groups), address(in_amounts), address(groups), address(amounts),
                    address(count), address(new_load), len(names), address(names), address(units),
                    address(left), all_or_nothing)
    if result < 0:
        raise MemoryError("Sin memoria para el flujo de estudiantes")
    if all_or_nothing and not result:
        return None
    for r, used in enumerate(count):
        start = r * capacity
        flow[r] = dict(zip(groups[start:start + used], amounts[start:start + used]))
    load[:] = new_load
    return left
