"""Shared engine for every subject.

Standard library only, so it runs unchanged in Colab, in the browser (Pyodide)
and in the server.

    formats   the answer-format registry: any subject can add formats
    scoring   answer checking and scores for dict questions, stars
    mastery   streaks, Mastery Checks, levels and points
"""

from . import formats, mastery, scoring  # noqa: F401
