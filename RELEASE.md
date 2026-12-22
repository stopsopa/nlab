# Release

How a version of nlab gets to npm: commits written as [Conventional Commits](https://www.conventionalcommits.org)
decide the version number and write the changelog, one merge of a pull request is the decision "release now", and
GitHub Actions publishes the package. Nobody types a version number, a tag or a changelog by hand.

```
commits on master ──> release-please keeps PR "chore(master): release x.y.z" up to date
                                           │
                                    you merge the PR
                                           │
                       tag vx.y.z + GitHub release with the notes
                                           │
                    job "npm": npm publish (trusted publishing, OIDC)
```

## Tools

| tool                                                                                                   | where                                               | role                                                                                                      |
| ------------------------------------------------------------------------------------------------------ | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Conventional Commits                                                                                   | every commit message                                | the only input: type of the commit = size of the version bump, subject = line of the changelog            |
| [release-please](https://github.com/googleapis/release-please) (`googleapis/release-please-action@v5`) | `.github/workflows/tests.yml`, job `release-please` | reads the commits, keeps the release pull request, after its merge creates the tag and the GitHub release |
| `release-please-config.json`                                                                           | root                                                | what is released (release type `node`, tags `vx.y.z`)                                                     |
| `.release-please-manifest.json`                                                                        | root                                                | the last released version, release-please counts from it                                                  |
| npm trusted publishing                                                                                 | `.github/workflows/tests.yml`, job `npm`            | `npm publish` authenticated with OIDC, no `NPM_TOKEN`                                                     |

No semantic-release, no manual `git tag`, no `npm version`.

## Commit message = version bump

| commit                                                           | bump                     | in the changelog                         |
| ---------------------------------------------------------------- | ------------------------ | ---------------------------------------- |
| `feat(scope): ...`                                               | minor `0.18.0 -> 0.19.0` | section "Features"                       |
| `fix(scope): ...`, `perf(scope): ...`                            | patch `0.18.0 -> 0.18.1` | "Bug Fixes" / "Performance Improvements" |
| any type with `!` (`feat!: ...`) + footer `BREAKING CHANGE: ...` | major                    | "⚠ BREAKING CHANGES"                     |
| `docs`, `refactor`, `test`, `chore`, `ci`, `build`, `style`      | none                     | not listed                               |

- The biggest bump among the commits since the last release wins.
- Only commits without a bump since the last release: no release pull request is opened at all.

## What happens, step by step

1. **Push to `master`.** Job `test` runs, then job `release-please`.
2. **Release pull request.** release-please opens (or updates - there is always at most one) the pull request
   **"chore(master): release x.y.z"**. It changes `package.json` (`"version"`), `.release-please-manifest.json`
   and `CHANGELOG.md`. Every next push to `master` rewrites it. Nothing is released yet, job `npm` is skipped.
3. **Merge of the pull request = the release.** The only manual step.
4. **Tag and GitHub release.** The merge is a push to `master`: release-please creates the tag `vx.y.z` and the
   GitHub release, output `release_created` is `true`.
5. **Publish.** Job `npm` (condition: `release_created == 'true'`) runs `npm publish` on node 24.

## Everyday use

```sh
# is there something to release?
gh pr list --search "chore(master): release"

# release it
gh pr merge <number> --merge

# watch the publish
gh run watch
```

After the merge `master` has new commits of the bot: `git pull` before the next work.

## One-time setup

- **GitHub: Settings > Actions > General > Workflow permissions**: **Allow GitHub Actions to create and approve
  pull requests** has to be ticked.
- **npmjs.com: package `nlab` > Settings > Trusted Publisher**: GitHub Actions, user `stopsopa`, repository `nlab`,
  workflow filename `tests.yml`, environment empty.

## The release pull request must not start a workflow

The release pull request is opened by `github-actions[bot]`: every workflow with the trigger `pull_request` would
wait for "Approve and run" of a maintainer after each push to `master`. That is why `tests.yml` has no
`pull_request` trigger and ignores pushes to `release-please--**`. Every branch is tested when it is pushed.
Not covered: pull requests from forks.

## Good to know

- Force a version: a commit with the footer `Release-As: 1.0.0` makes the next release exactly that.
- Tags live on `master`. The release branch exists only as long as its pull request is open.
