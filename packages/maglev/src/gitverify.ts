// SPDX-License-Identifier: MIT
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { ALLOWED_SIGNERS_PATH } from "./schema.js";

export interface CommitCheck {
  ok: boolean;
  detail: string;
}

export type CommitVerifier = (root: string, relPath: string) => CommitCheck;

function git(root: string, args: string[]): string {
  return execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 30_000,
    env: {
      PATH: process.env["PATH"] ?? "/usr/bin:/bin",
      GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_TERMINAL_PROMPT: "0",
      LC_ALL: "C",
    },
  }).trim();
}

/**
 * v1 signed-commit rule. The commit that ADDED the record file must carry an SSH signature that
 * verifies against clearance/allowed_signers (the pinned Red Team key), and the file must be
 * tracked and unmodified. Unsigned commits, commits signed by any other key, GPG-signed commits
 * (not pinned to the list), shallow clones and any git error all count as unsigned.
 */
export const verifyRecordCommit: CommitVerifier = (root, relPath) => {
  try {
    const allowed = join(root, ALLOWED_SIGNERS_PATH);
    if (!existsSync(allowed)) return { ok: false, detail: "no clearance/allowed_signers file" };
    if (git(root, ["rev-parse", "--is-shallow-repository"]) !== "false") {
      return { ok: false, detail: "shallow clone: cannot find the commit that added the record" };
    }
    git(root, ["ls-files", "--error-unmatch", "--", relPath]);
    if (git(root, ["status", "--porcelain", "--", relPath]) !== "") {
      return { ok: false, detail: "record file differs from the committed version" };
    }
    const sha = git(root, ["log", "-n1", "--diff-filter=A", "--format=%H", "--", relPath]);
    if (!/^[0-9a-f]{40}$/.test(sha)) return { ok: false, detail: "no commit adds this record" };
    const raw = git(root, ["cat-file", "commit", sha]);
    if (!raw.includes("gpgsig -----BEGIN SSH SIGNATURE-----")) {
      return { ok: false, detail: "commit " + sha.slice(0, 7) + " is not SSH-signed" };
    }
    git(root, ["-c", "gpg.ssh.allowedSignersFile=" + allowed, "verify-commit", sha]);
    return { ok: true, detail: "commit " + sha.slice(0, 7) + " verified against allowed_signers" };
  } catch (error) {
    const message = error instanceof Error ? error.message.split("\n")[0] : String(error);
    return { ok: false, detail: "commit signature check failed: " + String(message) };
  }
};
