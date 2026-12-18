"""AI & Python Level 1 Unit 1, Chatbot Builder: print, variables and input().

print() and input() are swapped for versions that record a chat transcript,
so the page can draw the conversation as chat bubbles. Each stage runs the
student's code against a few different users (and, in stage 1, a few
different bots) so hard-coding one answer doesn't pass.
"""

from __future__ import annotations

import re

from lab import CodeError, execute, namespace

STAGES = ["intro", "variables", "input"]
BOTS = [("Robo", 3), ("Pixel", 7), ("Sparky", 12)]
USERS = [("Maya", "7"), ("Leo", "12"), ("Sam", "25")]


def norm(text: str) -> str:
    """Compare lines loosely: case, extra spaces and end punctuation don't matter."""
    return re.sub(r"\s+", " ", text).strip().rstrip(".!?").strip().lower()


class Chat:
    def __init__(self, replies=()):
        self.lines: list[list[str]] = []
        self.replies = list(replies)

    def print(self, *args, sep=" ", end="\n", **_):
        text = sep.join(str(a) for a in args)
        for part in text.split("\n"):
            self.lines.append(["bot", part])
        if len(self.lines) > 200:
            raise CodeError("Your bot printed over 200 lines. Is a loop running too long?")

    def input(self, prompt=""):
        if prompt:
            self.lines.append(["bot", str(prompt).rstrip()])
        if not self.replies:
            raise CodeError("Your bot asked more questions than this level needs. Ask only the questions in the mission.")
        answer = self.replies.pop(0)
        self.lines.append(["you", answer])
        return answer


def talk(code: str, replies=(), **extra) -> Chat:
    chat = Chat(replies)
    ns = namespace(print=chat.print, input=chat.input, **extra)
    execute(code, ns)
    return chat


def bot_lines(chat: Chat) -> list[str]:
    return [t for who, t in chat.lines if who == "bot" and t.strip()]


def run_stage(stage: int, code: str, seed: int) -> dict:
    if stage == 0:
        chat = talk(code)
        lines = bot_lines(chat)
        named = any("robo" in l.lower() for l in lines)
        asks = any(l.rstrip().endswith("?") for l in lines)
        ok = len(lines) >= 2 and named and asks
        if ok:
            msg = "Your bot said hello! print() shows text on the screen, one line each time you call it."
        elif not named:
            msg = "Your bot needs to say its name, Robo, in one of its lines."
        elif not asks:
            msg = "Almost! Add a line that asks a question. A question ends with a ?"
        else:
            msg = "Your bot needs at least 2 lines: call print() twice."
        checks = [["Says its name (Robo)", named], ["Asks a question", asks], ["At least 2 lines", len(lines) >= 2]]
        return result(ok, msg, chat, checks)

    if stage == 1:
        first = None
        checks = []
        ok = True
        for bot, age in BOTS:
            chat = talk(code, bot=bot, age=age)
            first = first or chat
            lines = [norm(l) for l in bot_lines(chat)]
            want1 = norm(f"My name is {bot} and I am {age} years old")
            want2 = norm(f"Next year I will be {age + 1}")
            good = want1 in lines and want2 in lines
            checks.append([f"bot = \"{bot}\", age = {age}", good])
            if not good:
                ok = False
                first = chat
                missing = want1 if want1 not in lines else want2
                msg = f"When bot is {bot} and age is {age}, your bot should say: “{missing.capitalize()}.” Use the variables, not the words."
                break
        if ok:
            msg = "Your bot works for every name and age! Variables let the same code say different things."
        return result(ok, msg, first, checks)

    ok = True
    checks = []
    first = None
    msg = ""
    for name, number in USERS:
        chat = talk(code, replies=[name, number])
        first = first or chat
        said = " ".join(norm(l) for l in bot_lines(chat))
        asked = len(chat.replies) == 0
        greets = norm(f"Nice to meet you, {name}") in said
        doubled = str(int(number) * 2) in re.findall(r"-?\d+", said)
        good = asked and greets and doubled
        checks.append([f"{name} with favorite number {number}", good])
        if not good:
            ok = False
            first = chat
            if not asked:
                msg = "Use input() twice: first ask for a name, then ask for a favorite number."
            elif not greets:
                msg = f"When the user types {name}, your bot should say “Nice to meet you, {name}!”"
            else:
                msg = f"{name}'s favorite number is {number}, so your bot should say {int(number) * 2}. input() gives text, so turn it into a number with int() first."
            break
    if ok:
        msg = "Your chatbot listens and answers! input() reads what the user types, and int() turns text into a number."
    return result(ok, msg, first, checks)


def result(ok: bool, msg: str, chat: Chat, checks) -> dict:
    lines = chat.lines[:40] if chat else []
    frames = [{"t": round(i * 0.45, 2), "n": i + 1} for i in range(len(lines))] or [{"t": 0, "n": 0}]
    metrics = [[label, "", good] for label, good in checks]
    return {"ok": ok, "msg": msg, "chat": lines, "frames": frames, "metrics": metrics}
