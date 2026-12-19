"""Level 4 Gyro Turns: P turns, driving straight, and a full PID turn_to().

Students write the control loop themselves, VEXcode IQ style:
read brain_inertial.rotation(), work out the error, spin the motors, wait.

Stage 1: a proportional turn to 90 degrees. Too small a kP stalls short of the
target (motors under DEADBAND % can't move the robot).
Stage 2: drive 800 mm straight on a robot whose right side is weaker. P on the
distance stops it on the line, P on the heading keeps it straight.
Stage 3: a heavy robot. Write turn_to(target) with P, I (capped so it can't wind
up), D, a tolerance and a settle time. It is tested on three turns in a row.
"""

from __future__ import annotations

from iqbot import Bot, WHEEL_TRAVEL
from lab import CodeError, Stop, execute, namespace, rnd, user_function

STAGES = [
    {"seconds": 5, "target": 90, "tol": 3, "overshoot": 8, "deadband": 3, "lag": 0.12},
    {"seconds": 8, "target": 800, "tol": 10, "head": 2, "side": 20, "deadband": 4, "lag": 0.12, "strength": (1.0, 0.9)},
    {"seconds": 12, "turns": [90, -45, 180], "tol": 1, "overshoot": 8, "deadband": 8, "lag": 0.14},
]


def chart_for(stage, bot, marks):
    L = STAGES[stage]
    tr = bot.trace[::2]
    end = max(1.0, round(bot.t + 0.5))
    if stage == 1:
        data = [[0, 0]] + [[t, rnd((x), 1)] for t, x, y, r, pl, pr in tr]
        side = [[0, 0]] + [[t, rnd(r * 20, 1)] for t, x, y, r, pl, pr in tr]
        return {"x": [0, end], "y": [-100, 900], "xlabel": "time (s)", "ylabel": "distance (mm)", "xstep": 1 if end <= 8 else 2,
                "hlines": [{"y": L["target"], "label": "target 800 mm", "color": "#319B51"}, {"y": 0, "label": "", "color": "#9aa7b8"}],
                "series": [{"name": "distance driven", "color": "#196bd0", "width": 3, "data": data},
                           {"name": "heading × 20 (0 = straight)", "color": "#9b51e0", "width": 2, "data": side}],
                "power": {"name": "left power %", "color": "#e39b14", "data": [[t, rnd(pl)] for t, x, y, r, pl, pr in tr]}}
    targets = [L["target"]] if stage == 0 else L["turns"]
    return {"x": [0, end], "y": [0, 120] if stage == 0 else [-90, 270], "xlabel": "time (s)", "ylabel": "rotation (°)", "xstep": 1 if end <= 8 else 2,
            "hlines": [{"y": tg, "label": f"{tg}°", "color": "#319B51"} for tg in targets],
            "vlines": [{"x": rnd(t, 2), "label": lab, "color": "#9b51e0"} for t, lab in marks],
            "series": [{"name": "rotation", "color": "#196bd0", "width": 3, "data": [[0, 0]] + [[t, rnd(r, 1)] for t, x, y, r, pl, pr in tr]}],
            "power": {"name": "left motor power %", "color": "#e39b14", "data": [[t, rnd(pl)] for t, x, y, r, pl, pr in tr]}}


def run_stage(stage: int, code: str, seed: int) -> dict:
    L = STAGES[stage]
    bot = Bot(seed, time_limit=L["seconds"], auto_calibrated=True, deadband=L["deadband"], lag=L["lag"],
              strength=L.get("strength", (1.0, 1.0)))
    ns = namespace(**bot.namespace())
    marks = []
    results = []
    stopped = None
    try:
        execute(code, ns)
        if stage == 2:
            turn_to = user_function(ns, "turn_to", "target")
            for tg in L["turns"]:
                start, peak_t = bot.t, bot.true_rot
                before = bot.true_rot
                ret = turn_to(tg)
                at_return = bot.true_rot
                # how far past the target did it swing during this turn?
                seg = [r for t, x, y, r, pl, pr in bot.trace if t >= start]
                past = max(0.0, max(((r - tg) if tg > before else (tg - r)) for r in seg)) if seg else 0.0
                bot.step(0.3)
                results.append({"target": tg, "return": at_return, "after": bot.true_rot, "past": past, "time": bot.t - 0.3 - start})
                marks.append((bot.t - 0.3, f"returned ({tg}°)"))
        bot.step(0.5)
    except Stop as s:
        stopped = str(s)
    bot.snap()
    res = {"frames": bot.frames, "chart": chart_for(stage, bot, marks),
           "info": {"rotation": rnd(bot.true_rot, 2), "x": rnd(bot.x, 1), "y": rnd(bot.y, 1), "t": rnd(bot.t, 2)}}
    moving = abs(bot.left.v) > 3 or abs(bot.right.v) > 3

    if stage == 0:
        tg = L["target"]
        past = max(0.0, max((r - tg for t, x, y, r, pl, pr in bot.trace), default=0.0))
        res["metrics"] = [["Final rotation", f"{rnd(bot.true_rot)}° (need {tg - L['tol']} to {tg + L['tol']})", abs(bot.true_rot - tg) <= L["tol"]],
                          ["Swung past 90°", f"{rnd(past)}° (need {L['overshoot']} or less)", past <= L["overshoot"]]]
        if stopped:
            if "Time" in stopped and not moving and bot.true_rot < tg - L["tol"]:
                err = tg - bot.true_rot
                stopped = (f"Stuck at {rnd(bot.true_rot)}°! Near the target, kP × error is only about {rnd(err * _kp_guess(ns), 1)}% power, and this robot "
                           f"needs {L['deadband']}% just to move. Make kP bigger.")
            elif "Time" in stopped and bot.true_rot < tg - L["tol"]:
                stopped = f"Still creeping toward 90° when time ran out (only {rnd(bot.true_rot)}°). With a tiny kP the power is tiny. Make kP bigger."
            return {**res, "ok": False, "msg": stopped}
        if moving or bot.left.cmd or bot.right.cmd:
            return {**res, "ok": False, "msg": "The robot is still turning at the end. Stop both motors after the loop."}
        ok = all(m[2] for m in res["metrics"])
        if ok:
            return {**res, "ok": True, "msg": f"Smooth P turn! Fast at first, slowing into {rnd(bot.true_rot)}°."}
        if past > L["overshoot"]:
            return {**res, "ok": False, "msg": f"The robot swung {rnd(past)}° past 90° before coming back. kP is too big: it's still going fast near the target."}
        return {**res, "ok": False, "msg": f"The robot ended at {rnd(bot.true_rot)}°. Tune kP so it ends within 3° of 90°."}

    if stage == 1:
        dist = bot.x
        res["metrics"] = [["Stopped at", f"{rnd(dist)} mm (need {L['target'] - L['tol']} to {L['target'] + L['tol']})", abs(dist - L["target"]) <= L["tol"]],
                          ["Drifted sideways", f"{rnd(abs(bot.y))} mm (need {L['side']} or less)", abs(bot.y) <= L["side"]],
                          ["Final heading", f"{rnd(bot.true_rot)}° (need within {L['head']}° of 0)", abs(bot.true_rot) <= L["head"]]]
        if stopped:
            if "Time" in stopped and not moving:
                stopped = (f"Stuck {rnd(L['target'] - dist)} mm short! Near the target kP × error drops under the {L['deadband']}% the motors need to move. "
                           "Make kP bigger.")
            elif "Time" in stopped and dist < L["target"]:
                stopped = f"Still creeping along at {rnd(dist)} mm when time ran out. With a tiny kP the power is tiny. Make kP bigger."
            return {**res, "ok": False, "msg": stopped}
        if moving or bot.left.cmd or bot.right.cmd:
            return {**res, "ok": False, "msg": "The robot is still moving at the end. Stop both motors after the loop."}
        if all(m[2] for m in res["metrics"]):
            return {**res, "ok": True, "msg": f"Straight and on target: {rnd(dist)} mm, only {rnd(abs(bot.y))} mm off the line."}
        if abs(bot.y) > L["side"] or abs(bot.true_rot) > L["head"]:
            return {**res, "ok": False, "msg": f"The robot curved {rnd(abs(bot.y))} mm to the side. The right motor is weaker, so the robot turns right and "
                    "the rotation grows. Use kH to slow the left side and speed up the right side when rotation is above 0."}
        if dist > L["target"]:
            return {**res, "ok": False, "msg": f"It overshot to {rnd(dist)} mm. Lower kP, or cap the power lower, so it slows down sooner."}
        return {**res, "ok": False, "msg": f"It stopped at {rnd(dist)} mm. Tune kP so it ends within 10 mm of 800."}

    rows = []
    for r in results:
        good = abs(r["after"] - r["target"]) <= L["tol"] and abs(r["return"] - r["target"]) <= L["tol"] and r["past"] <= L["overshoot"]
        rows.append([f"turn_to({r['target']})", f"ended {rnd(r['after'])}°, swung {rnd(r['past'])}° past, took {rnd(r['time'], 2)} s", good])
    res["metrics"] = rows or [["turn_to()", "didn't finish", False]]
    if stopped:
        if "Time" in stopped and not moving:
            stopped = (f"Stuck at {rnd(bot.true_rot)}°, still waiting to reach the target. This heavy robot needs {L['deadband']}% power just to move, "
                       "so P alone stalls. An I term adds up the leftover error until the robot moves again.")
        elif "Time" in stopped:
            stopped += " The robot keeps swinging back and forth. Add a D term, and cap total so the I term can't wind up."
        n = len(results)
        if n:
            stopped = f"{n} of 3 turns done. " + stopped
        return {**res, "ok": False, "msg": stopped}
    for r in results:
        if abs(r["return"] - r["target"]) <= 5 and abs(r["after"] - r["target"]) > L["tol"]:
            return {**res, "ok": False, "msg": f"turn_to({r['target']}) returned the moment the error dipped under 1°, but the robot was still moving and "
                    f"coasted to {rnd(r['after'])}°. Only stop once the error has stayed small for a while (a settle time), then stop the motors."}
        if r["past"] > L["overshoot"]:
            return {**res, "ok": False, "msg": f"turn_to({r['target']}) swung {rnd(r['past'])}° past the target. On a big turn the error adds up to a huge total "
                    "(integral windup). Cap total, or only add to it when the error is small, and use D to brake."}
        if abs(r["after"] - r["target"]) > L["tol"]:
            return {**res, "ok": False, "msg": f"turn_to({r['target']}) ended at {rnd(r['after'])}°. It needs to end within 1°."}
    return {**res, "ok": True, "msg": "Full PID! Three turns in a row, each within 1°, settled before moving on. That's a competition-ready turn_to()."}


def _kp_guess(ns):
    for name in ("kP", "KP", "kp"):
        v = ns.get(name)
        if isinstance(v, (int, float)) and not isinstance(v, bool):
            return float(v)
    return 0.0
