import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const ROOT = new URL("../../", import.meta.url);

const MINIMUM: Record<string, readonly [number, number, number]> = {
  "es-toolkit": [1, 53, 1],
  "js-yaml": [4, 3, 3],
  ws: [8, 23, 4],
  "http-cache-semantics": [4, 3, 0],
  sharp: [0, 35, 5],
  katex: [0, 18, 2],
  parse5: [8, 1, 1],
  mailparser: [3, 15, 11],
  "@vitest/mocker": [4, 1, 12],
  tar: [8, 2, 3],
  "better-auth": [1, 7, 16],
  next: [16, 4, 5],
  papaparse: [5, 7, 1],
  undici: [7, 30, 1],
  zod: [4, 6, 6],
  "cross-spawn": [7, 1, 2],
  dompurify: [3, 5, 1],
};

function supported(version: string, minimum: readonly number[]) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) return false;
  const parts = version.split(".").map(Number);
  const index = minimum.findIndex((part, i) => part !== parts[i]);
  return index < 0 || parts[index]! > minimum[index]!;
}

/** Every version of every package the lockfile resolves. */
function lockedVersions(file = "pnpm-lock.yaml"): Map<string, Set<string>> {
  const text = readFileSync(new URL(file, ROOT), "utf8");
  const found = new Map<string, Set<string>>();
  // The lockfile writes a package as "<name>@<version>:" on its own line, in both the packages and the snapshots
  // sections. The name may be scoped ("@scope/name"), which keeps its own "@".
  for (const line of text.split(/\r?\n/)) {
    const match = /^ {2}'?((?:@[^/\s]+\/)?[^@\s']+)@(\d[^:']*)'?:\s*$/u.exec(line);
    if (!match) continue;
    const [, name, version] = match;
    if (!name || !version) continue;
    const versions = found.get(name) ?? new Set<string>();
    versions.add(version.split("(", 1)[0]!);
    found.set(name, versions);
  }
  return found;
}

describe("the dependencies the app ships with", () => {
  it("meet the minimum patched versions", () => {
    const locked = lockedVersions();
    const problems: string[] = [];
    for (const [name, minimum] of Object.entries(MINIMUM)) {
      const versions = locked.get(name);
      if (!versions) continue;
      for (const version of versions) {
        if (!supported(version, minimum)) problems.push(`${name}@${version}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it("ships patched WebSockets in the app and standalone relay", () => {
    for (const dir of ["", "relay/"]) {
      const manifest = JSON.parse(readFileSync(new URL(dir + "package.json", ROOT), "utf8"));
      const versions = lockedVersions(dir + "pnpm-lock.yaml").get("ws");
      expect(versions?.has(manifest.dependencies.ws)).toBe(true);
      for (const version of versions ?? []) expect(supported(version, MINIMUM.ws!), version).toBe(true);
    }
  });

  it("keeps semver 7 range parsing on the patched line", () => {
    for (const version of lockedVersions().get("semver") ?? []) {
      if (version.startsWith("7.")) expect(supported(version, [7, 8, 6]), version).toBe(true);
    }
  });

  it("keeps each brace-expansion line on its patched release", () => {
    for (const version of lockedVersions().get("brace-expansion") ?? []) {
      const major = Number(version.split(".")[0]);
      const floor = major === 1 ? [1, 1, 21] : major === 2 ? [2, 1, 7] : [5, 0, 12];
      expect(supported(version, floor), version).toBe(true);
    }
  });

  it("checks the whole range and rejects prereleases", () => {
    expect(supported("7.5.1", MINIMUM.tar!)).toBe(false);
    expect(supported("8.2.3-beta", MINIMUM.tar!)).toBe(false);
    expect(supported("8.2.0", MINIMUM.tar!)).toBe(false);
    expect(supported("8.2.2", MINIMUM.tar!)).toBe(false);
    expect(supported("8.2.3", MINIMUM.tar!)).toBe(true);
  });

  it("keeps the advisory list honest: a listed version is one the lockfile could still resolve", () => {
    // A package that left the tree entirely makes its entry dead weight, so the list is trimmed with it.
    const locked = lockedVersions();
    for (const name of Object.keys(MINIMUM)) {
      expect(locked.has(name), name).toBe(true);
    }
  });
});
