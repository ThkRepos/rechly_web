# Helper agents for Claude Code

Three small subagents that Claude Code can start by itself. This file has no `name`, so Claude Code reads it as documentation only.

| Agent | Model | Can do | Cannot do |
|---|---|---|---|
| `searcher` | Haiku | Read, Grep, Glob | Edit, run commands |
| `tester` | Sonnet | Read, Grep, Glob, run the repo's own check commands (allow-list in `.claude/hooks/agent-bash-guard.cjs`) | Edit, any other command |
| `reviewer` | same as main agent | Read, Grep, Glob, read-only git | Edit, run tests |

Rules for the main agent
- Hand over lookups, log reading and test runs. Keep design, debugging, money and tax logic, migrations, security calls and every edit yourself.
- A helper's answer is a lead. Read the cited lines before you act on them.
- The helpers never commit, push, deploy or touch live data.
