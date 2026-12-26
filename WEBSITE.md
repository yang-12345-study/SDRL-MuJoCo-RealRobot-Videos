# SDRL project website

https://yang-12345-study.github.io/SDRL-MuJoCo-RealRobot-Videos/

GitHub Pages publishes `main/docs`. Pushing updates rebuilds the site at the same address.

## Content and files

- 34 clips: 26 aircraft demonstrations (24 Gym and 2 MuJoCo V14 single-policy baselines), 4 MuJoCo 2D demonstrations, and 4 selected physical-robot recordings with unverified seeds.
- Case-330 Gym trajectories: SDRL-NN/SDRL-Rule in 3D; four controllers in Aero. Playback uses saved frames.
- Paper training budgets, configuration links and historical checkpoint counts, frozen LLM rules, original prompts and extraction records.
- Planar D8 four-leaf tree and three offline self-check commands; robot hardware and control schedules.
- `docs/index.html`, `docs/site.css`, `docs/site.js`: page, styles and interactive controls.
- `docs/assets/`: videos, thumbnails, trajectory logs, D8 tree and manifests.
- `docs/robot_implementation.md`: physical platform and control interface.

All 26 clips from the original aircraft collection are included. The original aircraft collection remains at https://github.com/yang-12345-study/SDRL-Gym-Comparison-Videos .

The aircraft clips are selected demonstrations, not aggregate success-rate evidence. The nine selector-baseline methods are shown for selected-case outcomes; their checkpoints and evaluation entry points are not included. The Aero Pure and Residual examples map to the published Gym single-policy baselines aero_pure_24M (24,002,560 steps) and aero_residual_24M (24,018,944 steps), distinct from the frozen SDRL experts.

## Verify and preview

From this repository root:

```bash
python scripts/verify_site.py
python -m http.server 8766 --bind 127.0.0.1 --directory docs
```

Open http://127.0.0.1:8766/ . Imported CSV/JSON files are processed inside the browser tab.

## Update and deploy

The canonical authoring source is the Videos directory under `D:/duojieduan_New/paper/mujoco_port/_repo_work_20261209/stage/`.

The Videos stage now contains the whole website. When stage contains `docs/index.html`, `push_all.ps1` mirrors the full staged site, including removal of retired assets. When stage lacks a website, the script protects the existing website from mirror deletion. Run without arguments to review changes; use `-Push` to commit and push all three repositories. Check `pages-build-deployment` in Actions after upload.

For direct repository edits:

```bash
git add docs README.md WEBSITE.md scripts/verify_site.py
git commit -m "Update project website"
git push origin main
```

Keep `.nojekyll` in `docs/`. The website address stays the same after updates.

Four selected physical-robot recordings are provided under the supplied labels Pure, Residual, SDRL-NN and SDRL-Rule. Seeds are unverified. The SDRL-Rule-labelled recording's provenance does not independently establish a frozen-rule controller trial.
