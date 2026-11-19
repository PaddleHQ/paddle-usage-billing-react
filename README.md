# @paddle/usage-billing-react

React bindings for Paddle usage-based billing, built on [`@paddle/usage-billing-js`](../usage-billing-js/README.md). The embed components are thin wrappers around the core package's `mountEmbed` and `openEmbedDialog`.

| Export | What it does |
| --- | --- |
| `PaddleUBBProvider` | Provides the wallet client, the embed settings (`embed={{ environment, getCustomerAuthToken }}`, plus optional `theme`, `readyTimeoutMs`, `onError` and `_baseUrl` for local development), `openEmbed(view)` and `invalidate()`. When the embed opens or mounts, it calls your `getCustomerAuthToken`, which fetches `{ customerAuthToken, expiresIn }` from your backend (`expiresIn` in seconds, as in OAuth's `expires_in`), and passes both tokens in the iframe URL's hash. It keeps the token in memory and reuses it until less than 5 minutes are left. The dialog stays hidden until the embed has loaded; `embedStatus` (`closed`, `authorizing`, `loading`, `open`, `error`) and `embedView` let you show a spinner on the button that opened it, or your own placeholder, until it's `open`. If it fails before opening, the status is `error` and `embedError` says why. Mark the pending button `aria-disabled` rather than `disabled`, so it keeps focus and the dialog returns focus to it when it closes. |
| `PaddleWallet`, `useWallet`, `useUsageBalance`, `withPaddleWallet` | Loads the customer's balances once and shares them, along with the current usage notification and dismissal state. |
| `PaddleEmbedFrame` | An embed page in the page rather than a dialog, e.g. `<PaddleEmbedFrame page="invoices" />` or `<PaddleEmbedFrame page="billing" view="top-up" />`. It stays invisible until the embed is ready, holding `initialHeight` so nothing shifts. `fallback` shows in that space while it loads (a skeleton, say) and `renderError(error)` if it fails first; `onReady` and `onError` report both. |
| `useUBBRequest` | The generic data hook behind the wallet. |

The UI components (usage credits card, usage notification) aren't in this package. They ship as paddle-ui shadcn registry items.

`react` 18 or later is a peer dependency.

## Development

`@paddle/usage-billing-js` isn't on npm yet, so `pnpm-workspace.yaml` links it from a clone next to this repo. Clone and build it first:

```sh
git clone https://github.com/PaddleHQ-Playground/paddle-usage-billing-js.git ../paddle-usage-billing-js
(cd ../paddle-usage-billing-js && pnpm install && pnpm build)
pnpm install
pnpm build       # or pnpm watch
pnpm test        # Vitest with jsdom and React Testing Library; pnpm test:watch while developing
pnpm lint        # including React's rules of hooks
pnpm typecheck   # checks against the core package's source
```

Tests sit next to the code as `src/*.test.tsx`, with shared helpers in `test/`, and are left out of `dist`. They mock the core package's `openEmbedDialog` and `mountEmbed`, which have their own tests there.

The published `package.json` asks for `@paddle/usage-billing-js@^0.1.0`; the link is a local override and isn't published. Remove it from `pnpm-workspace.yaml` once that version is on npm.

## CI and releases

| Workflow | Runs on | What it does |
| --- | --- | --- |
| Lint | Pull requests and pushes to `main` | Lint, typecheck and build. On pull requests, also checks the title is a [conventional commit](https://www.conventionalcommits.org/), since squash merges use it as the commit message. |
| Test | Pull requests and pushes to `main` | `pnpm test` |
| Publish | Pushes to `main` | [release-please](https://github.com/googleapis/release-please) keeps a release PR open with the next version and changelog. Merging it tags the release, then the package is linted, tested, built and published to npm with trusted publishing. |

`feat:` bumps the minor version, `fix:` the patch, and `feat!:` or a `BREAKING CHANGE` footer the minor while the version is `0.x`.

Until `@paddle/usage-billing-js` is on npm, every workflow checks it out and builds it next to this repo, where `pnpm-workspace.yaml` links it. If that repo is private, set a `USAGE_BILLING_JS_READ_TOKEN` secret that can read it. Publish it before publishing this package, which depends on it from npm.
