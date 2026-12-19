"""Level 4 Brain Screen: print to the VEX IQ Brain and stream live sensor telemetry.

Stage 1 prints two lines with brain.screen.print() and next_row().
Stage 2 fixes a telemetry loop that locks up the Brain (no wait) and smears
numbers along the row (no clear or set_cursor).
Stage 3 builds a two-row dashboard with whole numbers and no leftover
characters, while the robot drives toward a wall.
"""

from __future__ import annotations

import re

from iqbot import Bot, COLS
from lab import CodeError, Stop, execute, namespace, rnd

STAGES = [
    {"lines": ["Hello, iCode!", "Ready to drive"]},
    {"wall": 600, "seconds": 12, "stop_at": 150},
    {"wall": 400, "seconds": 12, "stop_at": 60},
]


def run_stage(stage: int, code: str, seed: int) -> dict:
    L = STAGES[stage]
    bot = Bot(seed, time_limit=L.get("seconds", 5), wall=L.get("wall"), auto_calibrated=True,
              strength=(1.0, 0.97) if stage == 2 else (1.0, 1.0))
    ns = namespace(**bot.namespace())
    stopped = None
    try:
        execute(code, ns)
        bot.step(0.4)
    except Stop as s:
        stopped = str(s)
    bot.snap()
    rows = bot.screen.text()
    out = {"frames": bot.frames, "info": {"rows": rows, "updates": bot.screen.updates}}
    if L.get("wall"):
        out["scene"] = {"wall": L["wall"]}
    if stopped:
        return {**out, "ok": False, "msg": stopped}
    shown = "  /  ".join(f"row {i + 1}: “{r}”" for i, r in enumerate(rows) if r) or "nothing"
    out["metrics"] = [["Brain screen", shown, None]]

    if stage == 0:
        want = L["lines"]
        if rows[:2] == want and not any(rows[2:]):
            return {**out, "ok": True, "msg": "Hello, iCode! Both lines are on the Brain, one per row."}
        if not bot.screen.updates:
            return {**out, "ok": False, "msg": "The Brain screen is blank. Python's own print() goes to the console, like the Print Console in VEXcode. Use brain.screen.print()."}
        if want[0] in rows[0] and len(rows[0]) > len(want[0]):
            return {**out, "ok": False, "msg": "Both lines landed on row 1, and the end ran off the screen (it's only 16 letters wide). Call brain.screen.next_row() between them."}
        return {**out, "ok": False, "msg": f"Row 1 should say “{want[0]}” and row 2 “{want[1]}”. Check the spelling, capitals and commas."}

    gap = L["wall"] - bot.x
    moving = abs(bot.left.cmd) > 0 or abs(bot.right.cmd) > 0
    if moving:
        return {**out, "ok": False, "msg": "The robot is still driving at the end. Keep drivetrain.stop() after the loop."}
    if bot.screen.updates < 20:
        return {**out, "ok": False, "msg": f"The screen only changed {bot.screen.updates} times. Telemetry should update over and over inside the loop."}

    if stage == 1:
        nums = re.findall(r"-?\d+(?:\.\d+)?", rows[0])
        if len(nums) != 1 or any(rows[1:]):
            return {**out, "ok": False, "msg": "The readings run together along the row, because print() keeps going from where it stopped. "
                    "Start each loop with brain.screen.clear_screen() and brain.screen.set_cursor(1, 1)."}
        if abs(float(nums[0]) - gap) > 30:
            return {**out, "ok": False, "msg": f"The screen says {nums[0]} but the wall is {rnd(gap)} mm away. Print the newest reading each time round the loop."}
        return {**out, "ok": True, "msg": f"Live telemetry! The Brain showed {nums[0]} mm, updated {bot.screen.updates} times, and the robot stopped {rnd(gap)} mm from the wall."}

    m1 = re.fullmatch(r"Dist: (\d+) mm", rows[0])
    m2 = re.fullmatch(r"Head: (\d+)", rows[1])
    if rows[0].endswith("mmm") or rows[0].endswith("mm m"):
        return {**out, "ok": False, "msg": f"Row 1 says “{rows[0]}”. When the number got shorter, the old letters were left behind. "
                "Clear the screen (or the row) before you print."}
    if "." in rows[0] or "." in rows[1]:
        return {**out, "ok": False, "msg": "The dashboard shows decimals like 312.45. Wrap the readings in round() so they're whole numbers."}
    if not m1 or not m2 or any(rows[2:]):
        return {**out, "ok": False, "msg": f"Row 1 should look like “Dist: 87 mm” and row 2 like “Head: 4”, with nothing else on the screen."}
    true_head = bot.true_rot % 360
    if abs(int(m1.group(1)) - gap) > 30:
        return {**out, "ok": False, "msg": f"The dashboard says {m1.group(1)} mm but the wall is {rnd(gap)} mm away. Print the newest reading."}
    if min(abs(int(m2.group(1)) - true_head), 360 - abs(int(m2.group(1)) - true_head)) > 3:
        return {**out, "ok": False, "msg": f"The heading shows {m2.group(1)} but the robot points at {rnd(true_head)}°. Use brain_inertial.heading()."}
    return {**out, "ok": True, "msg": f"Dashboard done! It shows “{rows[0]}” and “{rows[1]}”, clean whole numbers with no leftovers. "
            f"See how the heading crept up? This robot pulls to the right."}
