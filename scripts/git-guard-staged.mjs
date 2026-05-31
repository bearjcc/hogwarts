#!/usr/bin/env node
/**
 * Pre-commit guard: block commits on main/master; warn/fail on oversized staged diffs.
 * Override: GIT_GUARD_SKIP=1
 */
import { execSync } from 'node:child_process';

const SOFT_FILES = 15;
const SOFT_LINES = 400;
const HARD_FILES = 40;
const HARD_LINES = 1200;
const PROTECTED_BRANCHES = new Set(['main', 'master']);

function git(args) {
  return execSync(`git ${args}`, { encoding: 'utf8' }).trim();
}

function countStaged() {
  const out = git('diff --cached --numstat');
  if (!out) return { files: 0, lines: 0 };

  let files = 0;
  let lines = 0;
  for (const line of out.split('\n')) {
    if (!line.trim()) continue;
    const parts = line.split('\t');
    if (parts.length < 3) continue;
    files += 1;
    const added = parts[0] === '-' ? 0 : Number(parts[0]) || 0;
    const removed = parts[1] === '-' ? 0 : Number(parts[1]) || 0;
    lines += added + removed;
  }
  return { files, lines };
}

if (process.env.GIT_GUARD_SKIP === '1') {
  console.warn('git-guard-staged: skipped (GIT_GUARD_SKIP=1)');
  process.exit(0);
}

const branch = git('rev-parse --abbrev-ref HEAD');
if (PROTECTED_BRANCHES.has(branch)) {
  console.error(
    `git-guard-staged: refusing commit on "${branch}". Create a feature branch first:\n` +
      `  git switch -c feature/<slug>\n` +
      `Or use: .\\scripts\\agent-task.ps1 -Name "<slug>"`
  );
  process.exit(1);
}

const { files, lines } = countStaged();
if (files === 0) {
  process.exit(0);
}

if (files > HARD_FILES || lines > HARD_LINES) {
  console.error(
    `git-guard-staged: staged diff too large (${files} files, ${lines} lines).\n` +
      `Hard limits: ${HARD_FILES} files / ${HARD_LINES} lines. Split into smaller commits.\n` +
      `Human override: GIT_GUARD_SKIP=1 git commit ...`
  );
  process.exit(1);
}

if (files > SOFT_FILES || lines > SOFT_LINES) {
  console.warn(
    `git-guard-staged: large staged diff (${files} files, ${lines} lines). ` +
      `Consider splitting (soft: ${SOFT_FILES} files / ${SOFT_LINES} lines).`
  );
}

process.exit(0);
