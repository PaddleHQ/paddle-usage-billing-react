# @paddle/usage-billing-react

React bindings for Paddle usage-based billing, built on [`@paddle/usage-billing-js`](https://github.com/PaddleHQ-Playground/paddle-usage-billing-js#readme). The embed components are thin wrappers around the core package's `mountEmbed` and `openEmbedDialog`.

## Install

```sh
pnpm add @paddle/usage-billing-react
```

`@paddle/usage-billing-js` comes with it as a dependency. `react` 18 or later is a peer dependency.

## Usage

Wrap your app in `PaddleUBBProvider`, then put `PaddleWallet` around anything that shows balances:

```tsx
import { PaddleUBBProvider, PaddleWallet, usePaddleUBB, useWallet } from "@paddle/usage-billing-react";

// Module scope, so the provider gets the same object on every render.
const embed = {
  environment: "sandbox",
  // Your backend creates the token with the Paddle API and returns { customerAuthToken, expiresIn }.
  getCustomerAuthToken: () => fetch("/api/paddle-ubb/customer-auth-token").then((res) => res.json()),
} as const;

export function App() {
  return (
    <PaddleUBBProvider embed={embed}>
      <PaddleWallet>
        <Balances />
      </PaddleWallet>
    </PaddleUBBProvider>
  );
}

function Balances() {
  const { balances, status } = useWallet();
  const { openEmbed, embedStatus } = usePaddleUBB();

  if (status === "loading") return <p>Loading…</p>;

  return (
    <>
      <ul>
        {balances.map((b) => (
          <li key={b.id}>
            {b.unit?.name}: {b.balance.remaining.total} left
          </li>
        ))}
      </ul>
      <button aria-disabled={embedStatus === "authorizing" || embedStatus === "loading"} onClick={() => openEmbed("top-up")}>
        Top up
      </button>
    </>
  );
}
```

The wallet reads balances from your own wallet route (`/api/paddle-ubb/wallet` by default), never from Paddle directly. See [your wallet route](https://github.com/PaddleHQ-Playground/paddle-usage-billing-js#your-wallet-route) in the core package for what it returns.

## API

| Export | What it does |
| --- | --- |
| `PaddleUBBProvider`, `usePaddleUBB` | Provides the wallet client, the embed settings (`embed={{ environment, getCustomerAuthToken }}`, plus optional `theme`, `readyTimeoutMs`, `onError` and `_baseUrl` for local development), `openEmbed(view)` and `invalidate()`. When the embed opens or mounts, it calls your `getCustomerAuthToken`, which fetches `{ customerAuthToken, expiresIn }` from your backend (`expiresIn` in seconds, as in OAuth's `expires_in`), and passes both tokens in the iframe URL's hash. It keeps the token in memory and reuses it until less than 5 minutes are left. The dialog stays hidden until the embed has loaded; `embedStatus` (`closed`, `authorizing`, `loading`, `open`, `error`) and `embedView` let you show a spinner on the button that opened it, or your own placeholder, until it's `open`. If it fails before opening, the status is `error` and `embedError` says why. Mark the pending button `aria-disabled` rather than `disabled`, so it keeps focus and the dialog returns focus to it when it closes. |
| `PaddleWallet`, `useWallet`, `useUsageBalance`, `withPaddleWallet` | Loads the customer's balances once and shares them, along with the current usage notification and dismissal state. |
| `PaddleEmbedFrame` | An embed page in the page rather than a dialog, e.g. `<PaddleEmbedFrame page="invoices" />` or `<PaddleEmbedFrame page="billing" view="top-up" />`. It stays invisible until the embed is ready, holding `initialHeight` so nothing shifts. `fallback` shows in that space while it loads (a skeleton, say) and `renderError(error)` if it fails first; `onReady` and `onError` report both. |
| `useUBBRequest` | The generic data hook behind the wallet. |

The UI components (usage credits card, usage notification) aren't in this package. They ship as paddle-ui shadcn registry items.

## Development

```sh
pnpm install
pnpm build       # or pnpm watch
pnpm test        # Vitest with jsdom and React Testing Library; pnpm test:watch while developing
pnpm lint        # including React's rules of hooks
pnpm typecheck
```

Tests sit next to the code as `src/*.test.tsx`, with shared helpers in `test/`, and are left out of `dist`. They mock the core package's `openEmbedDialog` and `mountEmbed`, which have their own tests there.

## CI and releases

| Workflow | Runs on | What it does |
| --- | --- | --- |
| Lint | Pull requests and pushes to `main` | Lint, typecheck and build. On pull requests, also checks the title is a [conventional commit](https://www.conventionalcommits.org/), since squash merges use it as the commit message. |
| Test | Pull requests and pushes to `main` | `pnpm test` |
| Publish | Pushes to `main` | [release-please](https://github.com/googleapis/release-please) keeps a release PR open with the next version and changelog. Merging it tags the release, then the package is linted, tested, built and published to npm with trusted publishing. |

`feat:` bumps the minor version, `fix:` the patch, and `feat!:` or a `BREAKING CHANGE` footer the minor while the version is `0.x`.

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md). To report a vulnerability, follow [SECURITY.md](SECURITY.md) rather than opening an issue.

## License

[Apache-2.0](LICENSE)
