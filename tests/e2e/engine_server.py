"""AI-DOS on this machine, for tests/e2e/engine.e2e.test.ts.

    python engine_server.py <ai-dos checkout> <port> <sqlite file> [--no-solver | --slow-solver]

The environment is rebuilt here: whatever AI-DOS, نسق or database variables the
caller's shell holds are dropped, so a run of the tests can never reach a real
database or a real PMO. SQLite only. The keys come from E2E_API_KEY and
E2E_WEBHOOK_SECRET, made up by the test for one run, and events go to
E2E_EVENTS_ORIGIN, which must be on this machine (or unset: no events).
With --no-solver the solver library cannot be found, as on a broken build.
With --slow-solver the real solver waits a few seconds before it starts, so a
test can act on a run while it is being solved.
"""
import os
import sys
from urllib.parse import urlsplit

checkout, port, database = sys.argv[1], int(sys.argv[2]), sys.argv[3]
no_solver = "--no-solver" in sys.argv[4:]

api_key = os.environ["E2E_API_KEY"]
webhook_secret = os.environ["E2E_WEBHOOK_SECRET"]
events_origin = os.environ.get("E2E_EVENTS_ORIGIN", "")
if events_origin and urlsplit(events_origin).hostname not in ("127.0.0.1", "localhost"):
    raise SystemExit("events may only go to this machine")

for name in list(os.environ):
    if name.startswith(("AIDOS_", "NASAQ_", "POSTGRES", "E2E_")) or name == "DATABASE_URL":
        del os.environ[name]
os.environ.update(
    AIDOS_FORCE_SQLITE="1",
    AIDOS_DB=database,
    AIDOS_OPTIMIZATION_ENABLED="1",
    NASAQ_PMO_SECRET=api_key,
    NASAQ_PMO_WEBHOOK_SECRET=webhook_secret,
    PYTHONDONTWRITEBYTECODE="1",
)
if events_origin:
    os.environ["NASAQ_PMO_EVENTS_ORIGIN"] = events_origin
sys.dont_write_bytecode = True

if no_solver:
    class _NoSolver:
        def find_spec(self, name, path=None, target=None):
            if name == "ortools" or name.startswith("ortools."):
                raise ImportError("ortools is hidden for this test")
            return None

    sys.meta_path.insert(0, _NoSolver())

os.chdir(checkout)
sys.path.insert(0, checkout)

import uvicorn  # noqa: E402

if "--slow-solver" in sys.argv[4:]:
    import time

    from backend.optimization.solvers.portfolio import PortfolioSolver

    _solve = PortfolioSolver.solve

    def _late(self, *args, **kwargs):
        time.sleep(6)
        return _solve(self, *args, **kwargs)

    PortfolioSolver.solve = _late

uvicorn.run("backend.app:app", host="127.0.0.1", port=port, log_level="warning")
