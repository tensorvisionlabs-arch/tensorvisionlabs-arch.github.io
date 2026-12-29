"""Answer-format registry, shared by every subject.

An answer format is a way for a student to answer: multiple choice, number
entry, drag and drop, "set the gear ratio and run the simulation", and so on.
There is no fixed list. Each format is registered once, with the function that
checks an answer in that format, and any subject can add new formats without
changing the engine:

    from visuallearning.engine import formats

    def check_gear_setting(question, answer):
        ...
        return {"correct": ok, "feedback": "..."}

    formats.register_format(
        "gear_setting",
        check_gear_setting,
        description="Pick a gear ratio, then run the climb",
        widget="robotics.gear_picker",
    )

Question shapes. Subjects do not all describe a question the same way yet
(robotics uses plain dicts, MathQuest uses ProblemPayload records). A format can
therefore have more than one handler: each handler says which questions it
accepts, and the first one that accepts a question checks it. The engine's own
handlers accept dict questions; MathQuest adds handlers for its records. When
the subjects share one question record, the extra handlers can go.

A handler returns whatever result its subject uses (a dict for dict questions,
a GradeResult for MathQuest). Standard library only, so this runs in Pyodide.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Callable, Mapping, Optional

Checker = Callable[[Any, Any], Any]
Accepts = Callable[[Any], bool]


class UnknownFormatError(ValueError):
    """No handler is registered for this format name (and question)."""


def accepts_mapping(question: Any) -> bool:
    """The default: plain dict questions, such as robotics exercises."""
    return isinstance(question, Mapping)


@dataclass(frozen=True)
class Handler:
    check: Checker
    accepts: Accepts
    subject: str = ""


@dataclass
class AnswerFormat:
    name: str
    description: str = ""
    widget: Optional[str] = None          # front-end widget key, if the format has one
    aliases: tuple = ()
    handlers: list = field(default_factory=list)

    def handler_for(self, question: Any) -> Optional[Handler]:
        for h in self.handlers:
            if h.accepts(question):
                return h
        return None


_FORMATS: dict[str, AnswerFormat] = {}
_ALIASES: dict[str, str] = {}


def canonical_name(name: str) -> str:
    """'choice' -> 'multiple_choice' and so on; unknown names come back unchanged."""
    return _ALIASES.get(name, name)


def register_format(
    name: str,
    check: Checker,
    *,
    accepts: Accepts = accepts_mapping,
    description: str = "",
    widget: Optional[str] = None,
    aliases: tuple = (),
    subject: str = "",
) -> AnswerFormat:
    """Register a format, or add a handler for another question shape to an existing one.

    Raises ValueError if a name or alias is already used by a different format.
    Registering the same check function twice for a format does nothing.
    """
    if name in _ALIASES:
        raise ValueError(f"{name!r} is already an alias of format {_ALIASES[name]!r}.")
    for alias in aliases:
        if alias in _FORMATS or _ALIASES.get(alias, name) != name:
            raise ValueError(f"Alias {alias!r} is already used.")

    fmt = _FORMATS.get(name)
    if fmt is None:
        fmt = _FORMATS[name] = AnswerFormat(name, description, widget)
    else:
        fmt.description = fmt.description or description
        fmt.widget = fmt.widget or widget
    for alias in aliases:
        _ALIASES[alias] = name
    fmt.aliases = tuple(sorted(set(fmt.aliases) | set(aliases)))
    if not any(h.check is check and h.accepts is accepts for h in fmt.handlers):
        fmt.handlers.append(Handler(check, accepts, subject))
    return fmt


def get_format(name: str) -> AnswerFormat:
    try:
        return _FORMATS[canonical_name(name)]
    except KeyError:
        raise UnknownFormatError(f"Unknown answer format {name!r}. Registered: {sorted(_FORMATS)}.") from None


def is_registered(name: str, question: Any = None) -> bool:
    """True if the format exists (and, given a question, has a handler that accepts it)."""
    fmt = _FORMATS.get(canonical_name(name))
    if fmt is None:
        return False
    return question is None or fmt.handler_for(question) is not None


def list_formats() -> list[str]:
    return sorted(_FORMATS)


def check(name: str, question: Any, answer: Any) -> Any:
    """Check an answer with the handler of format `name` that accepts this question."""
    fmt = get_format(name)
    handler = fmt.handler_for(question)
    if handler is None:
        raise UnknownFormatError(f"Format {fmt.name!r} has no handler for {type(question).__name__} questions.")
    return handler.check(question, answer)
