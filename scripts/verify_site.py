"""Verify published site paths, media hashes, and paired trajectory exports."""
import hashlib
import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / 'docs'


def main():
    html = (DOCS / 'index.html').read_text(encoding='utf-8')
    assert 'LOCAL REVIEW DRAFT' not in html
    assert 'Evidence boundary' not in html
    assert 'checklists/' not in html
    assert 'seed-04' not in html and 'seed 04' not in html
    assert 'Archived aircraft comparison' not in html
    assert 'Success (original label)' not in (DOCS / 'site.js').read_text(encoding='utf-8')
    for link in re.findall(r'(?:href|src)="([^"]+)"', html):
        if link.startswith(('https:', 'http:', '#', 'data:', 'mailto:')):
            continue
        assert (DOCS / link).is_file(), f'Missing page asset: {link}'
    videos = 0
    robot_controllers = []
    collection_counts = {'gym': 0, 'mujoco': 0, 'robot': 0}
    for filename in ('video_manifest_gym.json', 'video_manifest_mujoco.json'):
        manifest = json.loads((DOCS / 'assets' / filename).read_text(encoding='utf-8'))
        for item in manifest['videos']:
            if 'domain' in item:
                if item.get('method_id') in {'pure_v14_baseline', 'residual_v14_baseline'}:
                    assert item['domain'] == '3d' and item['case_id'] == 184
                    assert item['actual_backend'] == 'MuJoCo V14'
                    assert 'MuJoCo V14 baseline' in item['method']
                else:
                    assert item['actual_backend'] == 'Gym'
            elif item['setting'] == 'Physical robots':
                assert 'seed' not in item
                label = item['display_label']
                robot_controllers.append(label)
                assert label in {'Pure', 'Residual', 'SDRL-NN', 'SDRL-Rule'}
                assert item['independent_rule_experiment'] is None
                if label == 'SDRL-Rule':
                    assert item['actual_controller'] is None
                    assert item['illustrative_reuse']
                    assert 'does not independently establish' in item['identity_status']
                else:
                    assert item['actual_controller'] == label and not item['illustrative_reuse']
            collection = 'gym' if 'domain' in item else ('mujoco' if item['setting'] == 'MuJoCo 2D car' else 'robot')
            collection_counts[collection] += 1
            name = Path(item['file']).name
            if 'domain' in item:
                path = DOCS / 'assets/videos/gym' / item['domain'] / name
            else:
                collection = 'mujoco' if item['setting'] == 'MuJoCo 2D car' else 'robot'
                path = DOCS / 'assets/videos' / collection / name
            assert path.is_file(), f'Missing video: {path}'
            assert hashlib.sha256(path.read_bytes()).hexdigest() == item['sha256'], path
            assert (DOCS / 'assets/previews' / Path(item['preview']).name).is_file()
            videos += 1
    manifest_path = DOCS / 'assets/trajectories/manifest.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    for item in manifest['files']:
        path = manifest_path.parent / item['file']
        assert hashlib.sha256(path.read_bytes()).hexdigest() == item['sha256'], path
        sample = json.loads(path.read_text(encoding='utf-8'))
        assert sample['backend'] == 'Gym'
        expected = {'SDRL-NN', 'SDRL-Rule'} if sample['domain'] == '3d' else {'Pure', 'Residual', 'SDRL-NN', 'SDRL-Rule'}
        assert set(sample['methods']) == expected
        starts = []
        for method in sample['methods'].values():
            count = len(method['evader'])
            assert count > 1
            assert len(method['pursuers']) == 2
            assert all(len(pursuer) == count for pursuer in method['pursuers'])
            for series in [method['evader'], *method['pursuers'], [method['goal']]]:
                assert all(len(point) == 3 and all(math.isfinite(v) for v in point) for point in series)
            starts.append(method['evader'][0])
        assert all(point == starts[0] for point in starts)
    assert videos == 34, videos
    assert collection_counts == {'gym': 26, 'mujoco': 4, 'robot': 4}, collection_counts
    assert sorted(robot_controllers) == ['Pure', 'Residual', 'SDRL-NN', 'SDRL-Rule']
    gym_manifest = json.loads((DOCS / 'assets/video_manifest_gym.json').read_text(encoding='utf-8'))
    labels = {item.get('method_id'): item.get('method') for item in gym_manifest['videos']}
    assert labels['medium_pure'] == 'Pure (24M train-set baseline)'
    assert labels['medium_residual'] == 'Residual (24M train-set baseline)'
    v14_baselines = [item for item in gym_manifest['videos'] if item['actual_backend'] == 'MuJoCo V14']
    assert {item['method_id'] for item in v14_baselines} == {'pure_v14_baseline', 'residual_v14_baseline'}
    kinematic = [item for item in gym_manifest['videos'] if item['domain'] == '3d']
    assert len({item['initial_state_sha256'] for item in kinematic}) == 1
    budgets = html.split('id="paper-budgets">', 1)[1].split('</table>', 1)[0]
    rows = re.findall(r'<tr><th>([^<]+)</th>((?:<td>[0-9,]+</td>)+)</tr>', budgets)
    expected = [('Gym 3D', 34, 16, 84), ('Gym Aero', 23, 6, 52),
                ('MuJoCo 2D', 4, 3, 11), ('MuJoCo 3D', 18, 7, 43), ('MuJoCo Aero', 32, 8, 72)]
    assert len(rows) == len(expected)
    for (label, cells), (name, expert, selector, total) in zip(rows, expected):
        values = [int(x.replace(',', '')) for x in re.findall(r'<td>([^<]+)</td>', cells)]
        assert label == name and values == [x * 1_000_000 for x in (expert, expert, selector, total, total)]
    assert 'aero_pure_24M' in html and 'aero_residual_24M' in html
    assert 'clip-to-checkpoint mapping has not been established' not in html
    assert not list(DOCS.rglob('*seed04*'))
    assert 'Four selected physical-robot recordings' in html
    assert 'does not independently establish a frozen-rule controller trial' in html
    print(f'PASS: {videos} video hashes, posters, local page links, four supplied physical recording labels and provenance disclosures, and {len(manifest["files"])} Gym trajectory samples.')


if __name__ == '__main__':
    main()
