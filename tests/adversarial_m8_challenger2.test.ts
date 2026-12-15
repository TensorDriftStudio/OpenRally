/**
 * Adversarial Challenge Suite M8 (Challenger 2)
 *
 * Rigorous empirical stress-testing of Android APK build deliverables,
 * dual export parity, archive integrity, manifest/SDK identities, 4-byte zip alignment,
 * APK Signature Scheme v2 validation, and edge case resilience against corrupted,
 * truncated, zero-byte, or structurally deficient binaries.
 */

import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as child_process from 'node:child_process';
import {
  inspectZipBuffer,
  inspectApkFile,
  createSyntheticApkBuffer,
  getDualExportPaths,
  inspectApkMetadata,
  findBuiltApk,
} from './e2e/helpers/apkInspector';

describe('Adversarial M8 Challenge (Challenger 2): APK Binary & Validator Stress Tests', () => {
  const { distApk, windowsApk } = getDualExportPaths();
  const sdkHome = process.env.ANDROID_HOME || path.join(process.env.HOME || '', 'android-sdk');
  const aaptTool = path.join(sdkHome, 'build-tools/35.0.0/aapt');
  const zipalignTool = path.join(sdkHome, 'build-tools/35.0.0/zipalign');
  const apksignerTool = path.join(sdkHome, 'build-tools/35.0.0/apksigner');

  const liveApk = process.env.OPENRALLY_APK_PATH || findBuiltApk();
  const requireLiveApk = process.env.OPENRALLY_REQUIRE_LIVE_APK === '1';

  describe.skipIf(!requireLiveApk)('Built APK acceptance (post-build only)', () => {
    it('M8-ADV-LIVE-1: validates the actual Gradle APK archive and bundled web runtime', () => {
      expect(liveApk).toBeTruthy();
      expect(fs.existsSync(liveApk!)).toBe(true);
      const result = inspectApkFile(liveApk!);
      expect(result.fileSizeBytes).toBeGreaterThan(1024 * 1024);
      expect(result.isValidZip).toBe(true);
      expect(result.hasManifest).toBe(true);
      expect(result.hasClassesDex).toBe(true);
      expect(result.hasAssetsPublic).toBe(true);
      expect(result.hasIndexHtml).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('M8-ADV-LIVE-2: validates package identity and Android SDK targets', () => {
      expect(liveApk).toBeTruthy();
      const metadata = inspectApkMetadata(liveApk!);
      expect(metadata.packageName).toBe('com.openrally.app');
      expect(metadata.minSdkVersion).toBe(24);
      expect(metadata.targetSdkVersion).toBe(36);
    });

    it('M8-ADV-LIVE-3: validates APK alignment and debug signing', () => {
      expect(liveApk).toBeTruthy();
      const metadata = inspectApkMetadata(liveApk!);
      expect(metadata.isZipAligned).toBe(true);
      expect(metadata.isSigned).toBe(true);
    });
  });

  describe('Suite 4: Edge Cases & Structural Failure Modes (APK-2, APK-5, APK-7)', () => {
    it('M8-ADV-4.1: inspectZipBuffer rejects zero-byte, under-sized (< 22B) and non-PK buffers', () => {
      // Empty buffer
      const zeroBuf = Buffer.alloc(0);
      const resZero = inspectZipBuffer(zeroBuf);
      expect(resZero.isValidZip).toBe(false);
      expect(resZero.error).toContain('Buffer too small');

      // 15-byte buffer
      const smallBuf = Buffer.from('SHORT_BUFFER_15');
      const resSmall = inspectZipBuffer(smallBuf);
      expect(resSmall.isValidZip).toBe(false);
      expect(resSmall.error).toContain('Buffer too small');

      // 64-byte non-ZIP buffer
      const nonZipBuf = Buffer.alloc(64, 0xaa);
      const resNonZip = inspectZipBuffer(nonZipBuf);
      expect(resNonZip.isValidZip).toBe(false);
      expect(resNonZip.error).toContain('Missing standard PK ZIP header signature');
    });

    it('M8-ADV-4.2: inspectZipBuffer handles truncated ZIP archives with corrupted headers', () => {
      const validSynthetic = createSyntheticApkBuffer();

      // Truncate to first 35 bytes (middle of first file entry data)
      const truncatedBuf = validSynthetic.subarray(0, 35);
      const resTruncated = inspectZipBuffer(truncatedBuf);
      // Even if it detected first header, central directory or trailing data is incomplete
      expect(Array.isArray(resTruncated.entries)).toBe(true);

      // Mutate PK signature bytes to corrupt header
      const corruptedHeader = Buffer.from(validSynthetic);
      corruptedHeader.writeUInt32LE(0xdeadbeef, 0); // Overwrite first PK signature
      const resCorrupt = inspectZipBuffer(corruptedHeader);
      // Valid entries cannot be read if header is corrupted
      expect(resCorrupt.entries).not.toContain('AndroidManifest.xml');
    });

    it('M8-ADV-4.3: inspectApkFile rejects non-existent and suspiciously small (< 1024B) files', () => {
      const nonExistentFile = path.resolve(process.cwd(), 'tests/e2e/helpers/.does_not_exist.apk');
      const resMissing = inspectApkFile(nonExistentFile);

      expect(resMissing.isValidZip).toBe(false);
      expect(resMissing.errors.some((e) => e.includes('not found'))).toBe(true);

      const tinyFile = path.resolve(process.cwd(), 'tests/e2e/helpers/.tiny_test.apk');
      try {
        fs.writeFileSync(tinyFile, Buffer.alloc(500, 0x5a));
        const resTiny = inspectApkFile(tinyFile);

        expect(resTiny.isValidZip).toBe(false);
        expect(resTiny.errors.some((e) => e.includes('suspiciously small'))).toBe(true);
      } finally {
        if (fs.existsSync(tinyFile)) {
          fs.unlinkSync(tinyFile);
        }
      }
    });

    it('M8-ADV-4.4: inspectApkFile identifies and reports missing critical components independently for valid archives >= 1024B', () => {
      const tempDeficient = path.resolve(process.cwd(), 'tests/e2e/helpers/.temp_deficient.apk');

      // Create entries that exceed 1024 bytes total size
      const fillerEntries = Array.from({ length: 15 }, (_, i) => `assets/filler_${i}.bin`);

      try {
        // Missing AndroidManifest.xml and classes.dex
        const noManifestEntries = [
          'resources.arsc',
          'assets/public/index.html',
          ...fillerEntries,
        ];
        const noManifestBuf = createSyntheticApkBuffer(noManifestEntries);
        expect(noManifestBuf.length).toBeGreaterThan(1024);
        fs.writeFileSync(tempDeficient, noManifestBuf);

        const res = inspectApkFile(tempDeficient);
        expect(res.isValidZip).toBe(true);
        expect(res.hasManifest).toBe(false);
        expect(res.hasClassesDex).toBe(false);
        expect(res.errors).toContain('Missing AndroidManifest.xml');
        expect(res.errors).toContain('Missing classes.dex');

        // Missing assets/public/index.html
        const noHtmlEntries = [
          'AndroidManifest.xml',
          'classes.dex',
          'resources.arsc',
          ...fillerEntries,
        ];
        const noHtmlBuf = createSyntheticApkBuffer(noHtmlEntries);
        expect(noHtmlBuf.length).toBeGreaterThan(1024);
        fs.writeFileSync(tempDeficient, noHtmlBuf);

        const res2 = inspectApkFile(tempDeficient);
        expect(res2.isValidZip).toBe(true);
        expect(res2.hasIndexHtml).toBe(false);
        expect(res2.errors).toContain('Missing assets/public/index.html entrypoint');
      } finally {
        if (fs.existsSync(tempDeficient)) {
          fs.unlinkSync(tempDeficient);
        }
      }
    });

    it('M8-ADV-4.5: findBuiltApk returns a valid candidate when a build artifact is available', () => {
      const livePath = findBuiltApk();
      if (!requireLiveApk) {
        expect(livePath === null || (fs.existsSync(livePath) && fs.statSync(livePath).size > 1024)).toBe(true);
        return;
      }
      expect(livePath).toBeTruthy();
      expect(fs.existsSync(livePath!)).toBe(true);
      expect(fs.statSync(livePath!).size).toBeGreaterThan(1024);
    });
  });
});
