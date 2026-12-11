# Robot implementation

Physical 1v2 deployment interface described in this deployment specification. This specification does not establish the controller identity or seed of any recording. No independently verified physical SDRL-Rule recording is included in this release.
The controllers on the robots are the MuJoCo 2D experts and selectors whose parameters are published in
the [MuJoCo repository](https://github.com/yang-12345-study/SDRL-1v2-MuJoCo) under
`weights/mujoco_planar_d8/` and `llm_rules/frozen_rules/`.

## Platform and sim-to-real interface

| Item | Value |
|---|---|
| Robots | 3 Yahboom robots, four-wheel omnidirectional Mecanum chassis: 1 evader, 2 pursuers |
| Depth camera | Angstrong HP60C, 640 × 480 pixels |
| Other sensors | 2D lidar, inertial measurement unit (IMU) |
| Onboard computer | NVIDIA Jetson Orin Nano, 8 GB memory |
| Middleware | ROS 2 (perception, policy inference, chassis control) |
| Command rate | body-velocity commands at 20 Hz (control period 0.05 s) |

The sim-to-real interface preserves observation definitions, preprocessing, frozen expert weights,
behavior primitives, recurrent states and decision schedules. Simulation generates noisy sensor
measurements; the robots supply camera, lidar, odometry and IMU measurements. After this interface both
use a common observation and execution contract, without assuming identical contact dynamics.

## Perception and observation construction

- Camera measurements contain bearing, confidence, depth and a depth-validity flag. Valid depth provides
  range; otherwise image bearings are associated with lidar measurements.
- Labels and track association keep separate goal and pursuer identities.
- Odometry and IMU predict ego motion; known goal coordinates and goal range–bearing measurements correct
  the pose estimate. The initial navigation pose and the known goal location are explicit input
  assumptions.
- Simulation truth generates sensor measurements and evaluates outcomes; it does not supply noise-free
  trajectories to the policy.

| Observation | Dimension | Content |
|---|---:|---|
| Shared observation | 29 | 7 entries per object (range, radial relative velocity, bearing sine and cosine, bearing rate, confidence, measurement age) + 8 entries for measured body velocity, previous command and sensor health |
| Expert input | 41 | shared observation augmented with geometric, pose and behavior states; separate LSTM state per expert |
| SDRL-NN input | 201 | three stacked 67-dimensional high-level frames |
| SDRL-Rule input | 67 | newest high-level frame; physical features computed from it |

During measurement gaps, geometry is predicted and confidence and age are updated; missing targets are
not encoded as zero range. The stacked frames follow the selector schedule, not consecutive camera or
control samples.

## Communication interfaces

| Channel | Topic / type |
|---|---|
| Laser scans | `/scan` |
| Odometry | `/odom` |
| Camera and fused measurements | identity-specific topics |
| Chassis command | `/cmd_vel`, `geometry_msgs/Twist` |
| Forward / lateral / angular velocity | `linear.x` / `linear.y` / `angular.z` |

Separate namespaces or ROS domains isolate the command channel of each robot, each with a single command
publisher. The ROS body frame has forward $x$, leftward $y$ and positive counterclockwise rotation;
explicit adapters map these signs and units to the training conventions. Each control cycle checks
message dimensions, finite values, measurement ages and sensor health; asynchronous sensors need not all
provide a new sample at every cycle.

## Decision schedules and state management

| Item | Value |
|---|---|
| Control period | 0.05 s |
| Expert behavior-request update | every 25 cycles (1.25 s) |
| SDRL expert selection | every two expert cycles (2.50 s) |
| Switches per episode | at most 2 |

Between selections the expert identity is held while closed-loop primitives keep using fresh
observations. With selector history $Z_k$, expert input $o^{(i)}_{t_k}$, recurrent state $h^{(i)}_k$ and
primitive state $\xi^{\mathrm{prim}}_t$, execution at decision times $t_k$ is

```math
z_{t_k} = \mathcal C(\pi_S(Z_k), \xi^{\mathrm{prim}}_{t_k}, b_k),\qquad
(\mathbf a_i(t_k), \hat h^{(i)}_{k+1}) = \pi_i(o^{(i)}_{t_k}, h^{(i)}_k),\qquad
\mathbf u^{\mathrm{int}}_t = \mathcal E_{z_{t_k}}(\mathbf a_{z_{t_k}}(t_k), o_t, \xi^{\mathrm{prim}}_t).
```

$\mathcal C$ enforces the training-time handover constraints with remaining budget $b_k$, and
$\mathcal E$ interprets the selected expert's primitive. SDRL-Rule replaces $\pi_S$ with the frozen rule;
no online LLM call is made.

Both experts keep memory along the actual observation history. Candidate previews cache actions and
proposed next states, committed once per expert update. Switching does not clear memory. An episode
reset clears recurrent states, candidate caches, history frames, primitive timers and switch counters
together.

## Chassis adaptation and command gating

```math
\mathbf u^{\mathrm{cmd}}_t = \mathcal B(\mathbf u^{\mathrm{int}}_t; \vartheta_{\mathrm{ch}}),\qquad
\mathbf u^{\mathrm{sent}}_t = \mathcal H(\mathbf u^{\mathrm{cmd}}_t, s^{\mathrm{safe}}_t),\qquad
\mathbf u^{\mathrm{cmd}}_t = [v_x, v_y, \omega_z]^\top\ (\mathrm{m/s},\ \mathrm{rad/s}).
```

The adapter $\mathcal B$ applies unit conversion, sign mapping, saturation and velocity-rate limits with
chassis mapping $\vartheta_{\mathrm{ch}}$; $\mathcal H$ is the independent enable and safety gate.
Base guidance and residual composition keep their training semantics; residual outputs are never sent
directly as complete velocity commands.

Actuation is disabled by default. Emergency stops, stale observations, missing required targets and
sensor or inference failures trigger stopping. Primitive requests, adapted commands and transmitted
commands are logged separately. Shadow mode suppresses actuation; restricted-speed checks precede
task-level operation.
