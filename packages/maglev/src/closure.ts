// SPDX-License-Identifier: MIT
import { readFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { existsSync, statSync } from "node:fs";

/**
 * Authoring aid: the closure of RELATIVE imports of a set of source files. A manifest's
 * waveform_paths should cover it. Workspace package imports (such as @an-alq/emitters) are not
 * relative, so they must be listed by hand.
 */

const IMPORT_RE =
  /(?:^|[\s;])(?:import|export)\b[^'";]*?\bfrom\s*["'](\.{1,2}\/[^"']+)["']|(?:^|[\s;])import\s*["'](\.{1,2}\/[^"']+)["']|import\(\s*["'](\.{1,2}\/[^"']+)["']\s*\)/g;

function resolveImport(root: string, fromPath: string, spec: string): string | null {
  const joined = posix.normalize(posix.join(dirname(fromPath), spec));
  const stem = joined.replace(/\.(?:js|jsx|mjs)$/, "");
  const candidates = [
    joined,
    stem + ".ts",
    stem + ".tsx",
    joined + ".ts",
    joined + ".tsx",
    joined + "/index.ts",
    joined + "/index.tsx",
  ];
  for (const candidate of candidates) {
    const full = join(root, candidate);
    if (existsSync(full) && statSync(full).isFile()) return candidate;
  }
  return null;
}

export function relativeImportClosure(
  root: string,
  entries: readonly string[],
): { files: string[]; unresolved: string[] } {
  const seen = new Set<string>();
  const unresolved: string[] = [];
  const queue = [...entries];
  while (queue.length > 0) {
    const current = queue.pop() as string;
    if (seen.has(current)) continue;
    seen.add(current);
    if (!/\.(?:ts|tsx|js|jsx|mjs)$/.test(current)) continue;
    const text = readFileSync(join(root, current), "utf8");
    for (const match of text.matchAll(IMPORT_RE)) {
      const spec = match[1] ?? match[2] ?? match[3];
      if (!spec) continue;
      const target = resolveImport(root, current, spec);
      if (target === null) unresolved.push(current + " -> " + spec);
      else queue.push(target);
    }
  }
  return { files: [...seen].sort(), unresolved };
}

/** Relative-import files that a manifest does not list. Empty means covered. */
export function undeclaredDependencies(
  root: string,
  waveformPaths: readonly string[],
): { missing: string[]; unresolved: string[] } {
  const { files, unresolved } = relativeImportClosure(root, waveformPaths);
  const listed = new Set(waveformPaths);
  return { missing: files.filter((file) => !listed.has(file)), unresolved };
}
