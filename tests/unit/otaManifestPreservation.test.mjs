import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

function git(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

async function simulateWorkflowPublish({ repoUrl, updateManifestJson, requireApkManifest = true }) {
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pn-ota-work-'));
  let remoteBranchExisted = false;
  let hadApkManifest = false;

  try {
    try {
      git(workDir, ['ls-remote', '--exit-code', '--heads', repoUrl, 'ota-manifest']);
      remoteBranchExisted = true;
    } catch {
      remoteBranchExisted = false;
    }

    if (remoteBranchExisted) {
      git(workDir, ['clone', '--depth', '1', '--branch', 'ota-manifest', repoUrl, '.']);
      try {
        await fs.access(path.join(workDir, 'apk-manifest.json'));
        hadApkManifest = true;
      } catch {
        hadApkManifest = false;
      }
    } else {
      git(workDir, ['init', '-b', 'ota-manifest']);
      git(workDir, ['remote', 'add', 'origin', repoUrl]);
    }

    await fs.writeFile(path.join(workDir, 'update-manifest.json'), JSON.stringify(updateManifestJson, null, 2));
    git(workDir, ['config', 'user.name', 'github-actions[bot]']);
    git(workDir, ['config', 'user.email', 'github-actions[bot]@users.noreply.github.com']);
    git(workDir, ['add', 'update-manifest.json']);
    try {
      git(workDir, ['diff', '--cached', '--quiet']);
    } catch {
      git(workDir, ['commit', '-m', `ota: publish signed update-manifest v${updateManifestJson.webVersion}`]);
    }

    if (requireApkManifest && (remoteBranchExisted || hadApkManifest)) {
      const files = git(workDir, ['ls-tree', '-r', '--name-only', 'HEAD']).split(/\r?\n/);
      assert.ok(files.includes('apk-manifest.json'), 'Resulting tree must preserve apk-manifest.json');
      JSON.parse(await fs.readFile(path.join(workDir, 'apk-manifest.json'), 'utf8'));
    }

    let pushed = false;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        git(workDir, ['push', 'origin', 'HEAD:ota-manifest']);
        pushed = true;
        break;
      } catch {
        git(workDir, ['fetch', 'origin', 'ota-manifest']);
        git(workDir, ['rebase', 'FETCH_HEAD']);
      }
    }
    assert.equal(pushed, true, 'Non-force push with rebase retry must succeed');
  } finally {
    await fs.rm(workDir, { recursive: true, force: true });
  }
}

test('android-build.yml guards against force-pushing and validates apk-manifest.json preservation', async () => {
  const workflowPath = path.resolve('.github/workflows/android-build.yml');
  const yml = await fs.readFile(workflowPath, 'utf8');

  assert.equal(/git\s+push\s+(--force|-f)\b/.test(yml), false, 'Workflow must never force-push ota-manifest');
  assert.match(yml, /concurrency:\s*\r?\n\s*group:\s*pocketnook-android-ota-publish\s*\r?\n\s*cancel-in-progress:\s*false/);
  assert.match(yml, /git ls-remote --exit-code --heads "\$REPO_URL" ota-manifest/);
  assert.match(yml, /git clone --depth 1 --branch ota-manifest "\$REPO_URL" "\$TMP_OTA"/);
  assert.match(yml, /git ls-tree -r --name-only HEAD \| grep -qx "apk-manifest\.json"/);
  assert.match(yml, /git rebase FETCH_HEAD/);
  assert.match(yml, /git push origin HEAD:ota-manifest/);
});

test('Isolated temporary Git repository preserves apk-manifest.json across OTA publish and concurrent updates', async () => {
  const bareDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pn-ota-bare-'));
  const seedDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pn-ota-seed-'));
  const verifyDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pn-ota-verify-'));
  const repoUrl = bareDir.replace(/\\/g, '/');

  try {
    git(bareDir, ['init', '--bare']);

    // 1. Case A: ota-manifest does not exist yet -> initializes cleanly
    await simulateWorkflowPublish({
      repoUrl,
      updateManifestJson: { webVersion: '2.4.8', sha256: 'a'.repeat(64) },
      requireApkManifest: false
    });

    // Seed apk-manifest.json onto remote ota-manifest (matching live production state)
    git(seedDir, ['clone', '--branch', 'ota-manifest', repoUrl, '.']);
    await fs.writeFile(
      path.join(seedDir, 'apk-manifest.json'),
      JSON.stringify({ packageId: 'com.pocketnook.app', version: '2.4.8', versionCode: 20 }, null, 2)
    );
    git(seedDir, ['config', 'user.name', 'Release Bot']);
    git(seedDir, ['config', 'user.email', 'bot@example.com']);
    git(seedDir, ['add', 'apk-manifest.json']);
    git(seedDir, ['commit', '-m', 'release: seed apk-manifest.json']);
    git(seedDir, ['push', 'origin', 'HEAD:ota-manifest']);

    // 2. Case B: Publish v2.4.9 OTA -> apk-manifest.json MUST be preserved untouched
    await simulateWorkflowPublish({
      repoUrl,
      updateManifestJson: { webVersion: '2.4.9', sha256: 'b'.repeat(64) },
      requireApkManifest: true
    });

    // 3. Case C: Simulate concurrent push race: clone -> remote gets apk-manifest v2.5.0 -> OTA push rebases cleanly
    const raceDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pn-ota-race-'));
    try {
      git(raceDir, ['clone', '--depth', '1', '--branch', 'ota-manifest', repoUrl, '.']);
      await fs.writeFile(
        path.join(raceDir, 'update-manifest.json'),
        JSON.stringify({ webVersion: '2.4.10', sha256: 'c'.repeat(64) }, null, 2)
      );
      git(raceDir, ['config', 'user.name', 'OTA Bot']);
      git(raceDir, ['config', 'user.email', 'ota@example.com']);
      git(raceDir, ['add', 'update-manifest.json']);
      git(raceDir, ['commit', '-m', 'ota: v2.4.10']);

      // Concurrent apk-manifest update lands first on remote
      git(seedDir, ['pull', '--rebase', 'origin', 'ota-manifest']);
      await fs.writeFile(
        path.join(seedDir, 'apk-manifest.json'),
        JSON.stringify({ packageId: 'com.pocketnook.app', version: '2.5.0', versionCode: 25 }, null, 2)
      );
      git(seedDir, ['add', 'apk-manifest.json']);
      git(seedDir, ['commit', '-m', 'release: apk 2.5.0']);
      git(seedDir, ['push', 'origin', 'HEAD:ota-manifest']);

      // Concurrent OTA push retries via fetch + rebase without force-pushing
      assert.throws(() => git(raceDir, ['push', 'origin', 'HEAD:ota-manifest']));
      git(raceDir, ['fetch', 'origin', 'ota-manifest']);
      git(raceDir, ['rebase', 'FETCH_HEAD']);
      git(raceDir, ['push', 'origin', 'HEAD:ota-manifest']);
    } finally {
      await fs.rm(raceDir, { recursive: true, force: true });
    }

    // Verify final remote ota-manifest contains BOTH latest manifests
    git(verifyDir, ['clone', '--branch', 'ota-manifest', repoUrl, '.']);
    const treeFiles = git(verifyDir, ['ls-tree', '-r', '--name-only', 'HEAD']).split(/\r?\n/);
    assert.ok(treeFiles.includes('apk-manifest.json'));
    assert.ok(treeFiles.includes('update-manifest.json'));

    const finalApk = JSON.parse(await fs.readFile(path.join(verifyDir, 'apk-manifest.json'), 'utf8'));
    const finalOta = JSON.parse(await fs.readFile(path.join(verifyDir, 'update-manifest.json'), 'utf8'));
    assert.equal(finalApk.version, '2.5.0');
    assert.equal(finalOta.webVersion, '2.4.10');
  } finally {
    await fs.rm(bareDir, { recursive: true, force: true });
    await fs.rm(seedDir, { recursive: true, force: true });
    await fs.rm(verifyDir, { recursive: true, force: true });
  }
});
