"""A simulated VEX IQ (2nd gen) robot for the Level 4 Brain, gyro and PID labs.

Students write VEXcode IQ Python: brain.screen.print(), brain_inertial.rotation(),
left_motor.spin(FORWARD, 50, PERCENT), wait(20, MSEC) and so on. The robot only
moves while the student's code is inside wait(), just like a real program: a
loop that never waits locks up the Brain, and this simulator stops it with a
friendly message instead.

Model, kept simple on purpose:
- Two drive motors. Each side's speed follows its command with a short lag,
  and a command under DEADBAND % can't beat friction.
- 200 mm travel wheels (one wheel turn = 200 mm), 170 mm between the wheels.
- The Brain's built-in inertial sensor. Heading grows clockwise, like VEXcode.
  Until it's calibrated (and if the robot moves while calibrating) it drifts.
- The screen is 5 rows x 16 columns (the default MONO20 font). Printing
  overwrites characters but never erases, so old characters can be left over.

Standard library only, so the same file runs in the browser and in pytest.
"""

from __future__ import annotations

import math
import random

from lab import CodeError, Stop, FORWARD, REVERSE, LEFT, RIGHT, MM, TURNS, DEGREES, SECONDS, MSEC, rnd

PERCENT, RPM, INCHES = "percent", "rpm", "inches"
PITCH, ROLL, YAW = "pitch", "roll", "yaw"
XAXIS, YAXIS, ZAXIS = "xaxis", "yaxis", "zaxis"
BRAKE, COAST, HOLD = "brake", "coast", "hold"

ROWS, COLS = 5, 16
WHEEL_TRAVEL = 200.0   # mm per wheel turn
TRACK = 170.0          # mm between the left and right wheels
MAX_SPEED = 300.0      # mm/s at 100 %
PHYS_DT = 0.005
CALIBRATE_S = 2.0
MAX_SPINS = 20000      # sensor reads without a wait() before the Brain "locks up"


def _num(value, what):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or math.isnan(value) or math.isinf(value):
        shown = "nothing (None)" if value is None else repr(value)[:30]
        raise CodeError(f"{what} needs a number, not {shown}.")
    return float(value)


class Screen:
    def __init__(self, bot):
        self.bot = bot
        self.rows = [[" "] * COLS for _ in range(ROWS)]
        self.row, self.col = 1, 1
        self.updates = 0

    def text(self):
        return ["".join(r).rstrip() for r in self.rows]

    def print(self, *values, sep=" ", precision=2, opaque=False):
        self.bot.touch()
        parts = []
        for v in values:
            if isinstance(v, float):
                parts.append(f"{v:.{int(precision)}f}")
            else:
                parts.append(str(v))
        s = sep.join(parts)
        if 1 <= self.row <= ROWS:
            for ch in s:
                if 1 <= self.col <= COLS:
                    self.rows[self.row - 1][self.col - 1] = ch
                self.col += 1
        else:
            self.col += len(s)
        self.updates += 1
        self.bot.screen_changed()

    def next_row(self):
        self.bot.touch()
        self.row += 1
        self.col = 1

    def new_line(self):  # VEXcode VR spelling
        self.next_row()

    def set_cursor(self, row, column):
        self.bot.touch()
        row, column = _num(row, "set_cursor(row, column)"), _num(column, "set_cursor(row, column)")
        if row < 1 or column < 1 or int(row) != row or int(column) != column:
            raise CodeError("set_cursor(row, column) counts from 1: set_cursor(1, 1) is the top left.")
        self.row, self.col = int(row), int(column)

    def clear_screen(self, *a, **k):
        self.bot.touch()
        self.rows = [[" "] * COLS for _ in range(ROWS)]
        self.row, self.col = 1, 1
        self.bot.screen_changed()

    def clear_row(self, row=None, *a, **k):
        self.bot.touch()
        r = self.row if row is None else int(_num(row, "clear_row(row)"))
        if 1 <= r <= ROWS:
            self.rows[r - 1] = [" "] * COLS
        self.bot.screen_changed()

    def row_number(self):
        return self.row


class Motor:
    def __init__(self, bot, side):
        self.bot, self.side = bot, side
        self.cmd = 0.0       # commanded power, %
        self.v = 0.0         # mm/s at the wheel
        self.pos = 0.0       # mm travelled by this side

    def spin(self, direction=FORWARD, velocity=None, units=PERCENT, *a, **k):
        self.bot.touch()
        if direction not in (FORWARD, REVERSE):
            raise CodeError("spin() starts with FORWARD or REVERSE, like left_motor.spin(FORWARD, 50, PERCENT).")
        if velocity is None:
            velocity = 50
        p = _num(velocity, "spin(FORWARD, velocity, PERCENT)")
        if units not in (PERCENT,):
            raise CodeError("Use PERCENT for motor velocity in this lab.")
        p = max(-100.0, min(100.0, p))
        self.cmd = p if direction == FORWARD else -p

    def stop(self, *a, **k):
        self.bot.touch()
        self.cmd = 0.0

    def set_stopping(self, *a, **k):
        pass

    def set_velocity(self, velocity, units=PERCENT):
        self.bot.touch()
        self.cmd = max(-100.0, min(100.0, _num(velocity, "set_velocity()"))) if self.cmd else self.cmd

    def position(self, units=DEGREES):
        self.bot.touch()
        turns = self.pos / WHEEL_TRAVEL
        if units == TURNS:
            return round(turns, 3)
        if units == DEGREES:
            return round(turns * 360, 1)
        raise CodeError("position() takes DEGREES or TURNS.")

    def set_position(self, value=0, units=DEGREES):
        self.bot.touch()
        v = _num(value, "set_position()")
        self.pos = v / 360 * WHEEL_TRAVEL if units == DEGREES else v * WHEEL_TRAVEL

    def reset_position(self):
        self.set_position(0)

    def velocity(self, units=PERCENT):
        self.bot.touch()
        return round(self.v / MAX_SPEED * 100, 1)


class Inertial:
    def __init__(self, bot):
        self.bot = bot

    def calibrate(self):
        self.bot.touch()
        b = self.bot
        b.cal_start = b.t
        b.cal_moved = False

    def is_calibrating(self):
        self.bot.touch()
        b = self.bot
        return b.cal_start is not None and b.t - b.cal_start < CALIBRATE_S

    def _reading(self):
        b = self.bot
        if b.cal_start is not None and b.t - b.cal_start < CALIBRATE_S:
            return 0.0  # still calibrating: reads 0 and doesn't track turns
        return b.true_rot - b.rot_zero + b.drift

    def rotation(self, units=DEGREES):
        self.bot.touch()
        r = self._reading()
        return round(r / 360, 4) if units == TURNS else round(r, 2)

    def heading(self, units=DEGREES):
        self.bot.touch()
        h = self._reading() % 360.0
        return round(h / 360, 4) if units == TURNS else round(h, 2) % 360.0

    def set_heading(self, value=0, units=DEGREES):
        self.set_rotation(value, units)

    def set_rotation(self, value=0, units=DEGREES):
        self.bot.touch()
        b = self.bot
        v = _num(value, "set_rotation()")
        b.rot_zero = b.true_rot + b.drift - v
        if b.cal_start is not None and b.t - b.cal_start < CALIBRATE_S:
            b.rot_zero = b.true_rot - v

    def reset_heading(self):
        self.set_rotation(0)

    def reset_rotation(self):
        self.set_rotation(0)

    def orientation(self, axis=PITCH, units=DEGREES):
        self.bot.touch()
        b = self.bot
        if axis == PITCH:
            return round(b.pitch() + b.noise() * 2, 2)
        if axis == ROLL:
            return round(b.noise() * 2, 2)
        if axis == YAW:
            r = self._reading() % 360
            return round(r - 360 if r > 180 else r, 2)
        raise CodeError("orientation() takes PITCH, ROLL or YAW.")

    def acceleration(self, axis=XAXIS):
        self.bot.touch()
        b = self.bot
        if axis == XAXIS:
            return round(b.accel / 9810 + b.noise() * 0.01, 3)
        if axis == ZAXIS:
            return round(-math.cos(math.radians(b.pitch())), 3)
        if axis == YAXIS:
            return round(b.noise() * 0.01, 3)
        raise CodeError("acceleration() takes XAXIS, YAXIS or ZAXIS.")

    def gyro_rate(self, axis=ZAXIS, units="dps"):
        self.bot.touch()
        return round(self.bot.omega, 1) if axis == ZAXIS else 0.0


class Distance:
    def __init__(self, bot):
        self.bot = bot

    def object_distance(self, units=MM):
        self.bot.touch()
        b = self.bot
        if b.wall is None:
            return 9999.0
        d = max(20.0, b.wall - b.x) + b.rng.gauss(0, 0.8)
        return round(d / 25.4, 2) if units == INCHES else round(d, 1)

    def is_object_detected(self):
        return self.object_distance() < 1000


class Drivetrain:
    """A few drivetrain commands, made from the two motors."""

    def __init__(self, bot):
        self.bot = bot
        self.speed = 50.0

    def set_drive_velocity(self, velocity, units=PERCENT):
        self.speed = max(0.0, min(100.0, _num(velocity, "set_drive_velocity()")))

    def set_turn_velocity(self, velocity, units=PERCENT):
        self.bot.turn_speed = max(0.0, min(100.0, _num(velocity, "set_turn_velocity()")))

    def drive(self, direction=FORWARD, *a, **k):
        b = self.bot
        b.touch()
        if direction not in (FORWARD, REVERSE):
            raise CodeError("drive() takes FORWARD or REVERSE.")
        p = self.speed if direction == FORWARD else -self.speed
        b.left.cmd = b.right.cmd = p

    def turn(self, direction=RIGHT, *a, **k):
        b = self.bot
        b.touch()
        if direction not in (LEFT, RIGHT):
            raise CodeError("turn() takes LEFT or RIGHT.")
        p = b.turn_speed if direction == RIGHT else -b.turn_speed
        b.left.cmd, b.right.cmd = p, -p

    def stop(self, *a, **k):
        b = self.bot
        b.touch()
        b.left.cmd = b.right.cmd = 0.0

    def drive_for(self, direction, amount, units=MM, *a, **k):
        b = self.bot
        if direction not in (FORWARD, REVERSE):
            raise CodeError("drive_for() starts with FORWARD or REVERSE.")
        if units != MM:
            raise CodeError("drive_for() takes MM here, like drivetrain.drive_for(FORWARD, 200, MM).")
        d = _num(amount, "drive_for()")
        start = (b.left.pos + b.right.pos) / 2
        self.drive(direction)
        sign = 1 if direction == FORWARD else -1
        while sign * ((b.left.pos + b.right.pos) / 2 - start) < d - 2:
            b.step(0.01)
        self.stop()
        b.step(0.15)


class Part:
    def __init__(self, **kw):
        self.__dict__.update(kw)


class Bot:
    def __init__(self, seed, *, time_limit=10.0, wall=None, lag=0.12, deadband=4.0, strength=(1.0, 1.0),
                 ramp=None, slip=1.0, mass_lag=None, auto_calibrated=False, frame_every=0.04, extra_frame=None):
        self.rng = random.Random(seed)
        self.t = 0.0
        self.time_limit = time_limit
        self.wall = wall
        self.lag = lag
        self.deadband = deadband
        self.strength = strength
        self.ramp = ramp            # (start, up_end, top_end, down_end, angle) along x, mm
        self.slip = slip            # fraction of wheel travel that becomes motion on the ramp
        self.x = self.y = 0.0       # mm; the robot starts facing +x
        self.true_rot = 0.0         # degrees, clockwise
        self.omega = 0.0
        self.v = 0.0
        self.accel = 0.0
        self.cal_start = -CALIBRATE_S if auto_calibrated else None
        self.cal_moved = False
        self.drift = 0.0
        self.drift_rate = 0.0 if auto_calibrated else self.rng.uniform(2.6, 3.4)  # deg/s when not calibrated
        self.rot_zero = 0.0
        self.turn_speed = 50.0
        self.spins = 0
        self.left, self.right = Motor(self, "left"), Motor(self, "right")
        self.screen = Screen(self)
        self.inertial = Inertial(self)
        self.distance = Distance(self)
        self.drivetrain = Drivetrain(self)
        self.frames = []
        self.trace = []             # (t, x, y, rot, left_cmd, right_cmd) every 20 ms for charts
        self.frame_every = frame_every
        self.extra_frame = extra_frame
        self._last_frame = -1.0
        self._last_trace = -1.0
        self.waited = False
        self.snap()

    # ----- helpers -----
    def noise(self):
        return self.rng.gauss(0, 0.05)

    def touch(self):
        self.spins += 1
        if self.spins > MAX_SPINS:
            self.snap()
            raise Stop("The Brain locked up! Your loop runs over and over without a wait(), so the robot never gets a turn. "
                       "Put wait(20, MSEC) inside the loop.")

    def screen_changed(self):
        if self.screen.updates > 400000:
            raise Stop("That's a lot of printing. Slow the loop down with wait().")

    def pitch(self):
        if not self.ramp:
            return 0.0
        a, b, c, d, ang = self.ramp
        x = self.x
        if a <= x < b:
            return ang
        if c <= x < d:
            return -ang
        return 0.0

    def height(self):
        if not self.ramp:
            return 0.0
        a, b, c, d, ang = self.ramp
        top = (b - a) * math.tan(math.radians(ang))
        x = self.x
        if x < a or x >= d:
            return 0.0
        if x < b:
            return (x - a) * math.tan(math.radians(ang))
        if x < c:
            return top
        return top - (x - c) * math.tan(math.radians(ang))

    def snap(self):
        f = {"t": rnd(self.t, 3), "x": rnd(self.x), "y": rnd(self.y), "h": rnd(self.true_rot, 1),
             "pl": rnd(self.left.cmd), "pr": rnd(self.right.cmd), "z": rnd(self.height()), "p": rnd(self.pitch()),
             "cal": 1 if self.inertial.is_calibrating_quiet() else 0, "s": self.screen.text()}
        if self.extra_frame:
            f.update(self.extra_frame(self))
        self.frames.append(f)

    # ----- physics -----
    def step(self, seconds):
        n = max(1, int(round(seconds / PHYS_DT)))
        for _ in range(n):
            self._tick(seconds / n)

    def _tick(self, dt):
        for m, k in ((self.left, self.strength[0]), (self.right, self.strength[1])):
            target = 0.0 if abs(m.cmd) < self.deadband else (m.cmd - math.copysign(self.deadband, m.cmd)) / 100 * MAX_SPEED * k
            m.v += (target - m.v) * min(1.0, dt / self.lag)
        vl, vr = self.left.v, self.right.v
        on_ramp = self.ramp and self.pitch() != 0
        eff = self.slip if on_ramp and self.pitch() > 0 else 1.0
        v = (vl + vr) / 2 * eff
        self.accel = (v - self.v) / dt if dt else 0.0
        self.v = v
        self.omega = math.degrees((vl - vr) / TRACK)
        self.left.pos += vl * dt
        self.right.pos += vr * dt
        self.true_rot += self.omega * dt
        h = math.radians(self.true_rot)
        self.x += math.cos(h) * v * dt
        self.y += math.sin(h) * v * dt
        calibrating = self.cal_start is not None and self.t - self.cal_start < CALIBRATE_S
        if calibrating and (abs(self.omega) > 2 or abs(v) > 5):
            self.cal_moved = True
        elif not calibrating and (self.cal_start is None or self.cal_moved):
            self.drift += self.drift_rate * dt
        self.t += dt
        if calibrating and self.t - self.cal_start >= CALIBRATE_S:
            # calibration just finished: the sensor starts again from 0
            self.rot_zero, self.drift = self.true_rot, 0.0
        if self.t - self._last_trace >= 0.02 - 1e-9:
            self._last_trace = self.t
            self.trace.append((rnd(self.t, 3), self.x, self.y, self.true_rot, self.left.cmd, self.right.cmd))
        if self.t - self._last_frame >= self.frame_every - 1e-9:
            self._last_frame = self.t
            self.snap()
        if self.wall is not None and self.x > self.wall - 15:
            self.x = self.wall - 15
            self.snap()
            raise Stop("Bonk! The robot drove into the wall.")
        if self.t > self.time_limit:
            self.snap()
            raise Stop(f"Time's up! The run lasts {self.time_limit:g} seconds.")

    def wait(self, amount, units=SECONDS):
        if units not in (SECONDS, MSEC):
            raise CodeError("wait() takes SECONDS or MSEC, like wait(20, MSEC).")
        a = _num(amount, "wait()")
        if a < 0:
            raise CodeError("wait() needs a time of 0 or more.")
        self.spins = 0
        self.waited = True
        self.step(a / 1000 if units == MSEC else a)

    def namespace(self, **extra):
        brain = Part(screen=self.screen, timer=Part(time=self.timer, clear=self.clear_timer), print=self.screen.print,
                     new_line=self.screen.next_row, clear=self.screen.clear_screen)
        ns = dict(
            brain=brain, brain_inertial=self.inertial, left_motor=self.left, right_motor=self.right,
            distance=self.distance, drivetrain=self.drivetrain, wait=self.wait,
            FORWARD=FORWARD, REVERSE=REVERSE, LEFT=LEFT, RIGHT=RIGHT, MM=MM, INCHES=INCHES, TURNS=TURNS, DEGREES=DEGREES,
            SECONDS=SECONDS, MSEC=MSEC, PERCENT=PERCENT, RPM=RPM, PITCH=PITCH, ROLL=ROLL, YAW=YAW,
            XAXIS=XAXIS, YAXIS=YAXIS, ZAXIS=ZAXIS, BRAKE=BRAKE, COAST=COAST, HOLD=HOLD,
        )
        ns.update(extra)
        return ns

    def timer(self, units=SECONDS):
        self.touch()
        t = self.t - getattr(self, "_t0", 0.0)
        return round(t * 1000 if units == MSEC else t, 3)

    def clear_timer(self):
        self._t0 = self.t


def _quiet(self):
    b = self.bot
    return b.cal_start is not None and b.t - b.cal_start < CALIBRATE_S


Inertial.is_calibrating_quiet = _quiet
