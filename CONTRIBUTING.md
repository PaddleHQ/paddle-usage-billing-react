# Contributing

If you've spotted a problem with this package or have a feature request, please open an issue.

For help with the Paddle API or building your integration, contact our support team at [sellers@paddle.com](mailto:sellers@paddle.com).

To report a security vulnerability, follow [SECURITY.md](SECURITY.md) rather than opening an issue.

## Making changes

See [Development](README.md#development) in the README to set up, build and test the package.

Pull request titles must be [conventional commits](https://www.conventionalcommits.org/) (`feat: …`, `fix: …`). Pull requests are squash-merged, so the title becomes the commit message.

## Releasing

Open a pull request titled `chore: release vX.Y.Z` that bumps `version` in `package.json` and adds the release to [CHANGELOG.md](CHANGELOG.md). While the version is `0.x`, breaking changes bump the minor version. Once it's merged, the Publish workflow sees a version that isn't on npm yet, publishes it, and creates the GitHub release.
