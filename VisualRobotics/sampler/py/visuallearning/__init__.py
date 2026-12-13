"""VisualLearning: one learning platform with a shared engine and a module per subject.

    visuallearning.engine     shared logic for every subject (answer checking, scoring)
    visuallearning.robotics   VisualRobotics labs (volcano climber, physics, simulator)
    visuallearning.math       MathQuest STAAR math tutor (TEKS topics, item banks, tutor)

Importing this package loads nothing else, so the browser sampler can load
just the engine and robotics files without the math module's extras.
"""

__version__ = "0.2.0"
