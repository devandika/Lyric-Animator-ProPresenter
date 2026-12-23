import { describe, it, expect, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const { pruneVideoCacheIfNeeded } = require("../videoCache.cjs");

const tempDirs = [];

function makeTempCacheDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vidcache-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    try {
      fs.rmSync(d, { recursive: true, force: true });
    } catch (_) {}
  }
});

describe("videoCache.pruneVideoCacheIfNeeded", () => {
  it("removes stale temp files and evicts oldest .webm files beyond maxBytes while protecting recent ones", () => {
    const dir = makeTempCacheDir();
    const now = Date.now();
    const oldTime = new Date(now - 60 * 60 * 1000);
    const midTime = new Date(now - 30 * 60 * 1000);
    const freshTime = new Date(now - 10 * 1000);

    const staleTemp = path.join(dir, "aaaa_live_123_1.webm");
    const oldCached = path.join(dir, "bbbb.webm");
    const midCached = path.join(dir, "cccc.webm");
    const freshCached = path.join(dir, "dddd.webm");

    fs.writeFileSync(staleTemp, Buffer.alloc(2048));
    fs.writeFileSync(oldCached, Buffer.alloc(4096));
    fs.writeFileSync(midCached, Buffer.alloc(4096));
    fs.writeFileSync(freshCached, Buffer.alloc(4096));

    fs.utimesSync(staleTemp, oldTime, oldTime);
    fs.utimesSync(oldCached, oldTime, oldTime);
    fs.utimesSync(midCached, midTime, midTime);
    fs.utimesSync(freshCached, freshTime, freshTime);

    const res = pruneVideoCacheIfNeeded({
      cacheDir: dir,
      maxBytes: 8192,
      protectRecentMs: 10 * 60 * 1000
    });

    expect(fs.existsSync(staleTemp)).toBe(false);
    expect(fs.existsSync(oldCached)).toBe(false);
    expect(fs.existsSync(midCached)).toBe(true);
    expect(fs.existsSync(freshCached)).toBe(true);
    expect(res.removedFiles).toBe(2);
    expect(res.freedBytes).toBe(6144);
  });

  it("never evicts recently modified files even when total size exceeds maxBytes", () => {
    const dir = makeTempCacheDir();
    const recent1 = path.join(dir, "1111.webm");
    const recent2 = path.join(dir, "2222.webm");
    fs.writeFileSync(recent1, Buffer.alloc(4096));
    fs.writeFileSync(recent2, Buffer.alloc(4096));

    const res = pruneVideoCacheIfNeeded({
      cacheDir: dir,
      maxBytes: 1024,
      protectRecentMs: 10 * 60 * 1000
    });

    expect(res.removedFiles).toBe(0);
    expect(fs.existsSync(recent1)).toBe(true);
    expect(fs.existsSync(recent2)).toBe(true);
  });
});
