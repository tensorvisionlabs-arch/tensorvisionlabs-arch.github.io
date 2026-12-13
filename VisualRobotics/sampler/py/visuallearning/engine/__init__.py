"""Shared engine for every subject.

Standard library only, so it runs unchanged in Colab, in the browser (Pyodide)
and in the server. Today it holds answer checking and scoring; the question
format, the answer-format registry, grading and mastery move here next.
"""

from . import scoring  # noqa: F401
