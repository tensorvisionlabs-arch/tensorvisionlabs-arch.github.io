"""VisualRobotics: shared Python logic for iCode's visual robotics and physics labs.

Plain Python, standard library only, no Colab- or browser-specific code, so it
runs unchanged in Colab, in the browser (Pyodide) and in the FastAPI server.
"""

__version__ = "0.1.0"

from . import scoring, volcano  # noqa: F401
