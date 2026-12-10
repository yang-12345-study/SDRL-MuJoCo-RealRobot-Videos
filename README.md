# SDRL MuJoCo and Real-Robot Videos

**[Project website: videos, trajectories, model parameters and LLM rules](https://yang-12345-study.github.io/SDRL-MuJoCo-RealRobot-Videos/)**

**[Watch the videos on the project website](https://yang-12345-study.github.io/SDRL-MuJoCo-RealRobot-Videos/#videos)**

Eight supplementary videos of 1v2 reach-avoid encounters: four in a MuJoCo 2D car simulation and four selected physical-robot recordings. A green evader tries to reach the goal while avoiding two blue pursuers. The MuJoCo 2D setting shows four controllers: the two frozen experts (Pure RL, Residual RL) and the two SDRL selectors that switch between them (SDRL-NN, a neural selector; SDRL-Rule, a frozen extracted rule).

## What is in this repository

| Path | Content |
|---|---|
| `videos/mujoco_2d/` | Four MuJoCo 2D simulation clips, D8 case 009, one per controller |
| `videos/real_robot/` | Four selected physical-robot recordings; controller labels retained, seed unverified |
| `previews/` | One thumbnail per clip |
| [`docs/robot_implementation.md`](docs/robot_implementation.md) | Robot implementation: platform and sensors, observation construction (29 / 41 / 67 / 201 values), ROS 2 topics and frame conventions, decision schedules, state management, chassis adaptation and safety gating |
| `manifest.json` | Per clip: recorded controller, outcome, initial condition, duration, speed, file size, SHA-256 |
| `SHA256SUMS` | Checksums of all videos and previews |

The simulation videos use the MuJoCo 2D models; physical-recording labels are described below. Their parameters, training settings and the
frozen rule are published in [SDRL-1v2-MuJoCo](https://github.com/yang-12345-study/SDRL-1v2-MuJoCo):
`weights/mujoco_planar_d8/` (experts and SDRL-NN), `llm_rules/frozen_rules/` (SDRL-Rule, tag
`v2d8_r0_k0`) and `docs/paper_parameters.md` (scene and training settings).

## Robot setup at a glance

| Item | Value |
|---|---|
| Robots | 3 Yahboom robots with four-wheel omnidirectional Mecanum chassis: 1 evader, 2 pursuers |
| Sensors | Angstrong HP60C depth camera (640 × 480), 2D lidar, IMU, odometry |
| Onboard computer | NVIDIA Jetson Orin Nano, 8 GB |
| Software | ROS 2; commands as `geometry_msgs/Twist` on `/cmd_vel` at 20 Hz |
| Control period / expert update / selector update | 0.05 s / 1.25 s / 2.50 s, at most two switches per episode |
| Policy inputs | 29-value shared observation; 41-value expert input with LSTM state; 201-value SDRL-NN input (3 × 67); SDRL-Rule uses the newest 67-value frame |
| Safety | actuation disabled by default; stop on emergency stop, stale observations, missing targets, sensor or inference failure; shadow mode and restricted-speed checks before task runs |

Full description: [docs/robot_implementation.md](docs/robot_implementation.md).

## MuJoCo 2D car simulation

The four simulation videos use **D8, case 009**, with the same initial state for every method. These are planar ground vehicles, not the 3D aircraft or Aero environments.

| Method | Outcome in this case | Video |
|---|---|---|
| Pure | Out of bounds | [Watch video](videos/mujoco_2d/mujoco_2d_1v2_d8_case009_pure.mp4) |
| Residual | Intercepted | [Watch video](videos/mujoco_2d/mujoco_2d_1v2_d8_case009_residual.mp4) |
| SDRL-NN | Goal reached | [Watch video](videos/mujoco_2d/mujoco_2d_1v2_d8_case009_sdrl_nn.mp4) |
| SDRL-Rule | Goal reached | [Watch video](videos/mujoco_2d/mujoco_2d_1v2_d8_case009_sdrl_rule.mp4) |

Pure and Residual are the underlying experts. SDRL-NN selects between them with a learned switching policy. SDRL-Rule uses a frozen extracted switching rule. This case was selected to illustrate different outcomes: both SDRL variants reach the goal, while Pure exits the permitted area and Residual is intercepted. It is not an estimate of overall success rate.

## Physical-robot recordings

Four selected physical-robot recordings are provided under the supplied labels Pure, Residual, SDRL-NN and SDRL-Rule. Seeds are unverified. The SDRL-Rule-labelled recording's provenance does not independently establish a frozen-rule controller trial. Outcomes follow the original source labels.

| Recording label | Seed | Outcome | Video |
|---|---|---|---|
| Pure | Unverified | Failure | [Watch video](videos/real_robot/real_robot_1v2_seed17_pure.mp4) |
| Residual | Unverified | Failure | [Watch video](videos/real_robot/real_robot_1v2_seed17_residual.mp4) |
| SDRL-NN | Unverified | Success | [Watch video](videos/real_robot/real_robot_1v2_seed17_sdrl_nn.mp4) |
| SDRL-Rule | Unverified | Success | [Watch video](videos/real_robot/real_robot_1v2_seed17_sdrl_rule.mp4) |

These are selected recordings, not a verified same-seed paired experiment. The SDRL-Rule-labelled file is available again; its bytes match the previously labelled illustrative SDRL recording, so its filename alone does not establish an independent rule-controller trial.

## Playback

- H.264 MP4, 24 fps, no audio. Simulation videos are 1280 × 720; robot panels are 640 × 960 and retain the camera view, telemetry and charts.
- Simulation clips were additionally sped up **3×** from an existing 2× render, giving **6× simulation speed**. Each lasts approximately **19.25 s**.
- Robot panels were additionally sped up **4×** from an existing 2× playback edit, giving **8× original recording speed**. Each lasts approximately **20.58 s**.
- Early termination uses the actual terminal frame, held to the common duration. Some robot panels therefore include a final-frame hold. The underlying trajectories and recorded outcomes were not altered.
- Existing on-screen speed text and clocks belong to the original edit and were retained. The speeds above describe these uploaded files.
- Open each video link to preview or download. All clips within one setting can start at time zero for comparison.

## File index and integrity

`manifest.json` records the recorded controller, outcome, initial condition where available, duration, speed, file size and SHA-256 hash of every clip. `SHA256SUMS` lists checksums for all videos and previews. `previews/` contains thumbnails.

This repository contains demonstrations and their metadata; the linked code repositories provide training code, model parameters and frozen rules. The clips are selected single trials. The reported performance is documented in the paper.

## Physical platform

The physical platform is three Yahboom robots with four-wheel omnidirectional Mecanum chassis, one evader and two pursuers, each with an NVIDIA Jetson Orin Nano and ROS 2 body-velocity commands at 20 Hz, running the same controllers as in simulation. Sensors, observation construction, ROS interfaces, decision schedules and command gating are described in [docs/robot_implementation.md](docs/robot_implementation.md). The four robot panels are selected recordings; the outcome of one initial condition is not evidence about any method's overall rate.

## Related material

- [Project website](https://yang-12345-study.github.io/SDRL-MuJoCo-RealRobot-Videos/)
- [Website maintenance](WEBSITE.md)

- [Gym comparison videos](https://github.com/yang-12345-study/SDRL-Gym-Comparison-Videos)
- [MuJoCo project](https://github.com/yang-12345-study/SDRL-1v2-MuJoCo)
- [Original real-robot collection](https://huggingface.co/datasets/shuod132/SDRL-Pursuit-Evasion-Videos/tree/main/real_robot_videos)
