# Releasing a module

The manual **Create Release** workflow creates the selected version tag and publishes three assets on both the `stable` and `prerelease` channels. Foundry uses **module.json** and **module.zip**. Hosts can separately download **item-piles-companion.zip** to run [Item Piles Companion](../webapp/README.md) outside Foundry.

## Prepare and verify locally

Use the Node.js version recorded in `.nvmrc` and the npm version pinned in `package.json` under `packageManager`. Both workflows install the root and web app dependencies from their respective lockfiles and run the Chromium UI checks. Locally, run `npm ci` at the root and then `npm run prestart` and `npm run test:ui` in `webapp/`.

Keep src/module.json, package.json, and literal MODULE_VERSION in src/scripts/constants.ts synchronized for regular development builds. For a release, choose an explicit unprefixed semantic version in the workflow or CLI; this value need not match the source metadata. Curate the relevant changes from Unreleased into a dated section matching the chosen release version:

```markdown
## [14.0.0] - YYYY-MM-DD

### Added

- Describe a meaningful change included in this release.
```

Replace YYYY-MM-DD with the intended release date. Keep the Unreleased heading for future work. Give each subsequent release its own version section. Preparing a version without its own valid, nonempty section fails clearly.

Use only the relevant categories: Added, Changed, Deprecated, Removed, Fixed, and Security. Omit empty categories. Each included category needs an actual list item; TODO, TBD, and empty placeholders are rejected. A prerelease such as 14.0.0-rc.1 needs its own `[14.0.0-rc.1]` entry; it does not borrow the final version's entry. The source identity files keep their own synchronized versions.

Then run:

```sh
npm run check
npm run release:prepare -- --tag 14.0.0 --repository p4535992/foundryvtt-item-piles-qol
npm run verify:package -- --artifacts artifacts --tag 14.0.0 --repository p4535992/foundryvtt-item-piles-qol
```

Use a new tag for each published version. The local release:prepare command requires `--tag`; it never guesses a version from source files. The chosen `14.0.0` tag produces generated `module.json.version` `14.0.0` and a download URL containing the exact tag. A leading `v` is rejected rather than normalized. Manual runs take a `version` input.

The release command creates a fresh temporary directory beneath .release-stage/, builds there, and packages that result. It does not package an existing development dist/ directory. If the manifest declares compendiums, it compiles them from packs-src/ into that same isolated output; a declared pack without source data fails the release.

The generated files are:

```text
artifacts/
  module.json
  module.zip
  item-piles-companion.zip
  install-section.md
  changelog-section.md
```

The two Markdown files preview the installation instructions and release notes. The publication job verifies both packages and reads `CHANGELOG.md` from the same commit used for the build. Links to the [feature index](../README.md#features) and individual guides in the published notes point to the release tag.

The Companion archive contains one `item-piles-companion/` folder. Its package metadata and lockfile use the selected version. The build includes the runtime files, public assets, example configuration, instructions and license. Private configuration, tests and installed dependencies stay out of the archive. Verification compares every file against the selected checkout. Before uploading the assets, the build job extracts the ZIP, prepares its dependencies, starts the server and checks the page, script and stylesheet.

Packaging writes the requested version and release URLs only into generated artifacts. The attached manifest is byte-identical to the one in the module ZIP. A missing or invalid changelog entry leaves all five previous artifacts intact. After validating the entry, the build clears those files so a later build failure cannot leave a stale ZIP ready for upload.

## Manifest URLs

For the example tag 14.0.0:

| Field or link          | Value                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------ |
| Attached manifest      | https://github.com/p4535992/foundryvtt-item-piles-qol/releases/download/14.0.0/module.json |
| `download`             | https://github.com/p4535992/foundryvtt-item-piles-qol/releases/download/14.0.0/module.zip  |
| `manifest` update feed | https://github.com/p4535992/foundryvtt-item-piles-qol/releases/latest/download/module.json |
| Latest stable release  | https://github.com/p4535992/foundryvtt-item-piles-qol/releases/latest                      |

The attached stable manifest installs the ZIP belonging to its exact release. Its update feed lets Foundry discover the latest stable version later.

A prerelease such as 14.0.0-rc.1 uses its own attached manifest URL as the `manifest` field: https://github.com/p4535992/foundryvtt-item-piles-qol/releases/download/14.0.0-rc.1/module.json. Both its manifest and ZIP remain pinned to that prerelease. Install the attached manifest of another prerelease explicitly to test it; there is no automatically moving prerelease feed. Publishing a prerelease leaves the latest stable release unchanged.

## Create a stable release

1. Commit the intended module changes and a nonempty, dated CHANGELOG.md section for the chosen stable version, such as `[14.0.0]`.
2. Open **Actions → Create Release → Run workflow**, select the source branch, choose `stable`, and enter `14.0.0` in the required `version` field (without a `v`).
3. Run the workflow. It validates the requested version and selected commit, runs the project checks, builds in isolated staging, verifies both archives, creates the exact tag, uploads all three release assets and publishes the completed release last.

The stable channel rejects prerelease suffixes and rejects publishing a version older than or equal to the latest stable release.

## Create a prerelease

Open the same **Actions → Create Release → Run workflow** screen, choose `prerelease`, and enter a full version with a suffix such as `14.0.0-rc.1` or `14.0.0-beta.2`. Commit a matching dated CHANGELOG.md entry first. The workflow rejects versions without a prerelease suffix or with a leading `v`.

The prerelease is tagged and published with GitHub's prerelease flag, and its manifest remains pinned to its own tag. It does not replace the latest stable release. Share the attached module.json URL with testers.

## Publication guarantees and reruns

The .github/workflows/release.yml workflow contains both build and publish jobs. The build job has read-only repository permissions. It passes the five verified files to a separate publication job through an artifact identified by its exact artifact ID. The download fails on an artifact digest mismatch. Only the publication job has contents write permission, and GH_TOKEN is exposed only to the publication helper. That job does not install dependencies or run npm scripts. GitHub provides the repository token for this job.

The helper checks the explicitly requested version, channel, commit, and verified package again before publication. Publication jobs are serialized across the repository, while independent builds can run in parallel. An existing tag is accepted only if it already points to that exact commit; tags are never moved. An existing published release is refused, so rerunning a successful release cannot replace its assets. Publish a new version when code changes. Stable publication also refuses to replace a newer latest stable release with an older version.

An interrupted draft may be resumed only for the same tag, source commit, and release channel. Rerun the original workflow execution to keep its selected commit. If its temporary build artifact has expired, rerun all jobs to rebuild it. A failure before publication leaves any created release as a draft; it is not exposed as a completed release without its assets. A branch advancing after dispatch does not change the commit being released.

## Announce or list a release manually

After publishing a stable release on GitHub, share its release page on Discord or submit the version through the Foundry package management page. For the Foundry submission, use the `module.json` asset URL for that exact release tag. Record the Foundry build you tested in `src/module.json` under `compatibility.verified` before building the release.

Run **Actions → Check → Run workflow** to check a branch independently. **Create Release** runs the same checks before packaging.

## Release description

.github/RELEASE_TEMPLATE.md is the English source for the generated installation instructions. It links to the attached version-specific manifest, the matching ZIP, the latest stable release, and the update feed. It also explains manual extraction into Data/modules/.

The workflow reads the exact version entry from CHANGELOG.md and appends or updates its curated changes section while preparing the draft. It also appends or updates the installation section. These sections use separate markers:

```text
<!-- foundry-module-template:installation:start -->
<!-- foundry-module-template:installation:end -->
<!-- foundry-module-template:changelog:start -->
<!-- foundry-module-template:changelog:end -->
```

Author-written text outside the markers is retained. An incomplete marker pair, duplicated markers, or reversed markers fail the update rather than replacing the description. Keep supplementary notes outside the generated sections; edit version changes in CHANGELOG.md. Release notes are not inferred from Git history or pull requests.

## Package contents and limits

The ZIP contains a single `item-piles-qol/` directory with the manifest, runtime JavaScript, compiled styles, translations, templates, assets and compiled compendiums. The README, changelog, wiki and screenshots stay in the repository. The verifier checks manifest paths, both manifest copies, release URLs, CRCs and ZIP bounds. It rejects repository documents at the module root, source files, tests, source maps, dependency directories, hidden files, unsafe paths and symbolic links.

The independent ZIP32 implementation uses Node.js and requires no system zip executable. It supports fewer than 65,535 file entries and up to 512 MiB of uncompressed module files. Identical built files produce identical archives under the same Node.js runtime.

The build places the [module license](../LICENSE), [third-party notices](../THIRD_PARTY_NOTICES.md) and search library licenses under `assets/licenses/`. Before setting `compatibility.verified`, test the package in a Foundry world with GM and player clients.
