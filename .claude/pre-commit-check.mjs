#!/usr/bin/env node
// Repo-native commit gate for working ON cleantake. Never ships to users.
// Runs the official plugin validator plus a Python import check, because a broken
// manifest or a script that will not import breaks install for everyone.

import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'

const chunks = []
process.stdin.on('data', c => chunks.push(c))
process.stdin.on('end', () => {
  let command = ''
  try {
    command = JSON.parse(Buffer.concat(chunks).toString()).tool_input?.command || ''
  } catch { process.exit(0) }
  if (!/\bgit\s+commit\b/.test(command)) process.exit(0)

  const root = process.env.CLAUDE_PROJECT_DIR || process.cwd()
  // Only gate this repo. A sibling repo touched in the same session is none of our business.
  if (!existsSync(path.join(root, '.claude-plugin/marketplace.json'))) process.exit(0)

  const failures = []
  const run = (label, cmd, args) => {
    try {
      execFileSync(cmd, args, { cwd: root, stdio: 'pipe' })
    } catch (e) {
      if (e.code === 'ENOENT') return // tool not installed; not a reason to block a commit
      failures.push(`${label}:\n${(e.stdout?.toString() || e.message).slice(0, 500)}`)
    }
  }

  run('generated plugin adapters', 'node', ['scripts/build-plugins.mjs', '--check'])
  run('marketplace manifest', 'claude', ['plugin', 'validate', '.', '--strict'])
  run('plugin manifest', 'claude', ['plugin', 'validate', 'plugin', '--strict'])
  run('python scripts', 'python3', ['-m', 'compileall', '-q', 'plugin/skills/cleantake/scripts'])

  if (failures.length) {
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: 'cleantake pre-commit checks failed:\n\n' + failures.join('\n\n') + '\n\nFix these, then commit again.',
      },
    }))
  }
  process.exit(0)
})
