# Contributing

If you've spotted a problem with this package or have a feature request, please open an issue.

For help with the Paddle API or building your integration, contact our support team at [sellers@paddle.com](mailto:sellers@paddle.com).

To report a security vulnerability, follow [SECURITY.md](SECURITY.md) rather than opening an issue.

## Making changes

See [Development](README.md#development) in the README to set up, build and test the package.

Pull request titles must be [conventional commits](https://www.conventionalcommits.org/) (`feat: …`, `fix: …`). Pull requests are squash-merged, so the title becomes the commit message.

## Releasing

Every pull request needs exactly one of these labels: `norelease`, `release:patch`, `release:minor` or `release:major`. The Label Checker workflow fails without one.

To release, open a pull request that bumps `version` in `package.json` to the next version for its label, adds the release to [CHANGELOG.md](CHANGELOG.md), and has the matching `release:*` label. The Label Checker fails if the version doesn't match the label. While the version is `0.x`, breaking changes bump the minor version. Once it's merged, Release on Push tags it and creates the GitHub release, and Publish to latest Tag publishes it to npm.
