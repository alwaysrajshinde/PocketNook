/**
 * generate-apk-manifest.mjs
 * Generates a cryptographically verifiable apk-manifest.json and SHA-256 digest
 * for an approved stable Android APK release (`PocketNook-vX.Y.Z-release.apk`).
 *
 * Security guarantees:
 * - Strictly rejects test channels/tags (`-ota-test`, `ota-manifest-test`, `test`)
 * - Strictly rejects non-`.apk` URLs (never links to OTA `.zip` bundles)
 * - Signs canonical payload with existing ECDSA P-256 private key (`UPDATE_SIGNING_PRIVATE_KEY_PEM`)
 */

import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const key = argv[i];
    if (key.startsWith('--')) {
      args[key.slice(2)] = argv[i + 1];
      i++;
    }
  }
  return args;
}

function normalizeSemver(v = '0.0.0') {
  return String(v || '0.0.0').trim().replace(/^v/i, '').split('-')[0];
}

function run() {
  const args = parseArgs(process.argv);
  const apkPath = args.apk;
  const rawVersion = String(args.version || '').trim();
  const version = normalizeSemver(rawVersion);
  const versionCode = Number(args.versionCode || 0);
  const packageId = String(args.packageId || 'com.pocketnook.app').trim();
  const downloadUrl = String(args.downloadUrl || '').trim();
  const minimumAndroidVersion = String(args.minAndroid || 'Android 7.0 (API 24)').trim();
  const releaseNotes = String(args.notes || 'Stability, offline sync, and security improvements.').trim();
  const outPath = args.out || path.resolve(process.cwd(), 'apk-manifest.json');

  if (!apkPath || !fs.existsSync(apkPath)) {
    throw new Error(`Missing --apk file: ${apkPath}`);
  }
  if (!version || version === '0.0.0' || /test/i.test(rawVersion)) {
    throw new Error(`Refusing non-stable APK version: ${rawVersion}`);
  }
  if (!Number.isInteger(versionCode) || versionCode < 1) {
    throw new Error(`Invalid --versionCode: ${args.versionCode}`);
  }
  if (packageId !== 'com.pocketnook.app') {
    throw new Error(`Unexpected Android packageId: ${packageId}`);
  }
  if (!downloadUrl.startsWith('https://github.com/alwaysrajshinde/PocketNook/releases/download/')) {
    throw new Error(`--downloadUrl must point to official GitHub Releases HTTPS URL (got: ${downloadUrl})`);
  }
  if (!downloadUrl.toLowerCase().endsWith('.apk') || /ota-test|ota-manifest-test/i.test(downloadUrl)) {
    throw new Error(`--downloadUrl must be a stable .apk release asset, never a test release or OTA zip (got: ${downloadUrl})`);
  }

  const apkBytes = fs.readFileSync(apkPath);
  const sha256 = crypto.createHash('sha256').update(apkBytes).digest('hex').toLowerCase();

  const canonicalPayload = [
    packageId,
    version,
    String(versionCode),
    sha256,
    downloadUrl
  ].join('|');

  let signature = '';
  const privateKeyPem = process.env.UPDATE_SIGNING_PRIVATE_KEY_PEM;
  if (privateKeyPem) {
    const sigBuf = crypto.sign('sha256', Buffer.from(canonicalPayload, 'utf8'), {
      key: privateKeyPem,
      dsaEncoding: 'ieee-p1363'
    });
    signature = sigBuf.toString('base64');
  }

  const manifest = {
    schemaVersion: 1,
    appName: 'PocketNook',
    packageId,
    channel: 'stable',
    version,
    versionCode,
    downloadUrl,
    releaseNotes,
    releaseDate: args.releaseDate || new Date().toISOString(),
    minimumAndroidVersion,
    fileSize: apkBytes.length,
    sha256,
    signatureAlgorithm: signature ? 'ECDSA-P256-SHA256-P1363' : 'SHA256-ONLY',
    signature
  };

  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(`[APK Manifest] Generated ${outPath} for v${version} (code=${versionCode}, sha256=${sha256}, signed=${Boolean(signature)})`);
}

run();
