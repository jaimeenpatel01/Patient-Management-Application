---
description: Group the working tree into categorized commits and commit them
argument-hint: "[optional scope hint, e.g. 'only src/lib' or 'one commit']"
allowed-tools: Bash(git status:*), Bash(git diff:*), Bash(git log:*), Bash(git add:*), Bash(git reset:*), Bash(git commit:*), Bash(git rev-parse:*), Bash(git branch:*), Bash(git stash:*), Read, Grep, Glob
---

Commit the current work as a series of **categorized** commits — one commit per
coherent change, not one commit per file and not one commit for everything.

Extra instruction from the user (may be empty): $ARGUMENTS

## 1. Read the tree before touching it

Run these in parallel and read them properly:

```bash
git status --porcelain=v1
git diff            # unstaged
git diff --cached   # already staged
git log --oneline -15
git branch --show-current
```

- Match the subject style of the recent commits (this repo uses Conventional
  Commits: `feat(scope): …`, `fix(db): …`, `chore(release): …`).
- If the tree is clean, say so and stop.
- If there are **already staged** changes, assume the user staged them
  deliberately: commit those first, on their own, before grouping the rest.
- If the current branch is the default branch (`main`), stop and ask before
  committing — offer to create a branch first.

## 2. Group the changes

Read the actual diff of every changed file — group by *what the change does*,
never by directory alone. A new component plus the screen that renders it plus
its test is **one** commit.

Typical categories in this repo, in the order they should be committed
(dependencies first, so each commit leaves the tree buildable):

| Order | Type | Covers |
|---|---|---|
| 1 | `chore(deps)` | `package.json`, `package-lock.json`, `patches/` |
| 2 | `feat(db)` / `fix(db)` | `supabase/migrations/`, `supabase/functions/` |
| 3 | `feat` / `fix` / `perf` / `refactor` | app + service + lib code, with its own tests |
| 4 | `test` | test-only changes not belonging to a code commit above |
| 5 | `style` | formatting only, no behaviour change |
| 6 | `docs` | `CLAUDE.md`, `README.md`, `admin/README.md` |
| 7 | `ci` | `.github/workflows/` |
| 8 | `chore(release)` | `app.json` version + `src/constants/options.ts` `APP_VERSION` (these two always commit **together**) |

Rules:
- **Never split a change that only works as a whole.** A version bump is one
  commit covering both files; a migration and the TypeScript type mirroring it
  in `src/types/index.ts` go together.
- Untracked files are included — `git add` them like any other change. Skip
  anything that looks secret or local-only (`.env*`, `*.aab`, `*.apk`,
  `admin/.env.admin*`, build output) and say in your summary that you skipped it.
- If one file contains two unrelated changes, commit it once in the category
  that dominates and mention the mixed file in your summary. Do not use
  `git add -p`.

## 3. Show the plan, then commit

Print the plan first — numbered, each entry with its subject line and its file
list — then make the commits without waiting for approval, unless:

- something was skipped as secret/local, or
- the branch is `main`, or
- the user's `$ARGUMENTS` asked you to confirm.

In those cases ask first.

Commit each group with an explicit path list, never `git add -A`:

```bash
git add <paths for this group> && git commit -m "$(cat <<'EOF'
<type>(<scope>): <subject in the imperative, lower case, no trailing period>

<body: why, only when the subject doesn't already say it>
EOF
)"
```

If this session's system prompt carries a Claude Code attribution line
(`Co-Authored-By: …`), end every commit message with it, separated by a blank
line. Use it verbatim — don't invent the model name.

## 4. Afterwards

- **Do not push**, and do not create a PR, unless the user asked in `$ARGUMENTS`.
- If a commit fails (a pre-commit hook, a conflict), stop, report the real
  output, and leave the remaining groups uncommitted rather than forcing past it.
- Finish with `git log --oneline -<n>` and a one-line-per-commit summary, plus
  anything still left in the working tree and why.
