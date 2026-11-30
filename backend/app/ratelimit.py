from __future__ import annotations

import threading
import time


class SlidingWindowLimiter:
    """Límite de intentos en memoria para un único proceso.

    Es suficiente para un recetario pequeño y evita añadir dependencias o una
    tabla extra. Si algún día se ejecutan varios workers, cada uno tendrá su
    propia ventana; el proxy exterior también puede limitar peticiones.
    """

    def __init__(self) -> None:
        self._events: dict[str, list[float]] = {}
        self._lock = threading.Lock()

    def _prune(self, key: str, cutoff: float) -> list[float]:
        events = [moment for moment in self._events.get(key, []) if moment > cutoff]
        if events:
            self._events[key] = events
        else:
            self._events.pop(key, None)
        return events

    def retry_after(self, key: str, limit: int, window_seconds: int) -> int | None:
        """Devuelve los segundos de espera si la clave ya alcanzó el límite."""
        if limit <= 0:
            return None
        now = time.monotonic()
        with self._lock:
            events = self._prune(key, now - window_seconds)
            if len(events) < limit:
                return None
            remaining = window_seconds - (now - events[0])
            return max(1, int(remaining) + 1)

    def register_failure(self, key: str, window_seconds: int) -> None:
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            events = self._prune(key, cutoff)
            events.append(now)
            self._events[key] = events
            if len(self._events) > 5_000:
                for stale_key in list(self._events):
                    self._prune(stale_key, cutoff)

    def clear(self, key: str) -> None:
        with self._lock:
            self._events.pop(key, None)

    def reset(self) -> None:
        """Vacía el estado; pensado para pruebas."""
        with self._lock:
            self._events.clear()


login_limiter = SlidingWindowLimiter()
