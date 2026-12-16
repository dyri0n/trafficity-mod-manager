---
name: issue-triage
description: Step-by-step GitHub issue reading, root-cause triage, and response workflow for trafficity-mod-manager, ending with a concise root-cause report, minimal fix plan, and ready-to-paste GitHub replies.
---

# Issue Triage Skill (`issue-triage`)

Use this skill whenever reading, triaging, or responding to open GitHub issues on `dyri0n/trafficity-mod-manager`.

## Execution Mode — Delegate to a Subagent

Delegate issue fetching and codebase root-cause tracing to a subagent (`invoke_subagent` with `TypeName: "self"`, `Role: "Issue Reader & Triage"`) so the main conversation stays clean and focused on maintainer decisions.

## Step 1 — Fetch Open Issues & Comments

```bash
curl -sS -H "Accept: application/vnd.github+json" "https://api.github.com/repos/dyri0n/trafficity-mod-manager/issues?state=open" \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.filter(i=>!i.pull_request).map(i=>({number:i.number,title:i.title,user:i.user?.login,comments:i.comments,url:i.html_url})));'
```

For each relevant issue `<N>`, fetch the full body and comments:
```bash
curl -sS -H "Accept: application/vnd.github+json" "https://api.github.com/repos/dyri0n/trafficity-mod-manager/issues/<N>"
curl -sS -H "Accept: application/vnd.github+json" "https://api.github.com/repos/dyri0n/trafficity-mod-manager/issues/<N>/comments"
```

## Step 2 — Root-Cause Trace & Minimal Fix Plan

Inspect the relevant files (`ui/Backend.cpp`, `ui/Main.qml`, `src/`, `runtime/loader.js`, `examples/`) without editing files yet:
1. Summarize the user's report and any comments in 1–2 plain sentences.
2. Identify the exact root cause with file paths and line numbers.
3. Propose the smallest, cleanest fix + test coverage needed.

## Step 3 — Ready-to-Paste GitHub Reply Stencils

Keep replies friendly, concise, non-technical, and avoid em dashes (`—`).

### Fixed in Beta (issue stays open until merged to `main`)
```markdown
Thanks for reporting this!

This is fixed in the `<vX.Y.Z-beta.N>` pre-release:
- <1-line plain-English summary of the user-facing change>

You can try it early here: https://github.com/dyri0n/trafficity-mod-manager/releases/tag/<vX.Y.Z-beta.N> (once installed, you can also enable **Beta updates** in the manager to get future beta builds automatically).

It will stay open until merged into the stable `<vX.Y.Z>` release. Let us know if it works as expected!
```

### Fixed in Stable (closing)
```markdown
Thanks for reporting this!

This has been fixed in `<vX.Y.Z>`:
- <1-line plain-English summary of the user-facing change>

Please update to `<vX.Y.Z>` and reopen if you still run into it.
```

### Needs More Info
```markdown
Thanks for opening this!

Could you share a bit more detail so we can reproduce it?
- <specific question, e.g. OS, Mod Manager version, or steps to reproduce>

Once we have that, we'll look into it right away.
```
