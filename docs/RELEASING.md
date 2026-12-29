# Releasing (maintainer notes)

`.github/workflows/release.yml` runs when a version tag is pushed. It checks and builds the plugin, attaches build provenance (GitHub artifact attestations) to `main.js`, `styles.css` and `manifest.json`, and creates a draft release with those three files.

1. Set `version` in `manifest.json` and `package.json` to the new version (e.g. `0.3.3`), and add a line to `versions.json`, e.g. `"0.3.3": "1.8.7"` (the right side is the lowest supported Obsidian version, the same as `minAppVersion` in `manifest.json`).
2. Commit and push. On the plugin's page in the community directory choose **Review branch** and enter the branch: the same scan as after a release, before there is one. An error there means the release would fail; fix it first. (A release that failed needs a new version number.) Warnings do not stop a release but lower the rating on the plugin's page; `tests/style-scan.test.ts` keeps the ones about styles out.
3. Tag and push the tag. The tag is the bare version number, **no leading v**:
   ```
   git tag 0.3.3
   git push origin 0.3.3
   ```
4. Open the Releases page, check the draft, write a few lines about what changed, and click Publish.

If the tag and the version in `manifest.json` differ, the workflow fails on purpose, so you remember to bump the version first.

Anyone can check that a release file was built by this workflow:
```
gh attestation verify main.js --repo 123parfait/obsidian-tex-lantern
```
