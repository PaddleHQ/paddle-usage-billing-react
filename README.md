# @paddle/usage-billing-react

React bindings for Paddle usage-based billing, built on [`@paddle/usage-billing-js`](https://github.com/PaddleHQ/paddle-usage-billing-js#readme).

## Install

```sh
pnpm add @paddle/usage-billing-react
```

`@paddle/usage-billing-js` comes with it as a dependency. `react` 18 or later is a peer dependency.

## Usage

Wrap your app in `PaddleUBBProvider`, then put `PaddleWallet` around anything that shows balances:

```tsx
import { PaddleUBBProvider, PaddleWallet, useWallet } from "@paddle/usage-billing-react";

export function App() {
  return (
    <PaddleUBBProvider>
      <PaddleWallet>
        <Balances />
      </PaddleWallet>
    </PaddleUBBProvider>
  );
}

function Balances() {
  const { balances, status, error, refresh } = useWallet();

  if (status === "loading") return <p>Loading…</p>;
  if (status === "error" && !balances.length) {
    return (
      <p>
        Couldn't load balances: {error?.message} <button onClick={refresh}>Try again</button>
      </p>
    );
  }

  return (
    <ul>
      {balances.map((b) => (
        <li key={b.id}>
          {b.unit?.name}: {b.balance.remaining.total} left
        </li>
      ))}
    </ul>
  );
}
```

The wallet reads balances from your own wallet route (`/api/paddle-ubb/wallet` by default), never from Paddle directly. See [your wallet route](https://github.com/PaddleHQ/paddle-usage-billing-js#your-wallet-route) in the core package for what it returns.

## API

| Export | What it does |
| --- | --- |
| `PaddleUBBProvider`, `usePaddleUBB` | Provides the wallet client and `invalidate()`, which makes every read refetch. |
| `PaddleWallet`, `useWallet`, `useUsageBalance`, `withPaddleWallet` | Loads the customer's balances once and shares them, along with the current usage notification and dismissal state. |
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

Tests sit next to the code as `src/*.test.tsx`, with shared helpers in `test/`, and are left out of `dist`.

## CI and releases

| Workflow | Runs on | What it does |
| --- | --- | --- |
| Lint | Pull requests and pushes to `main` | Lint, typecheck and build. On pull requests, also checks the title is a [conventional commit](https://www.conventionalcommits.org/), since squash merges use it as the commit message. |
| Test | Pull requests and pushes to `main` | `pnpm test` |
| Label Checker | Pull requests | Checks the pull request has exactly one of `norelease`, `release:patch`, `release:minor` or `release:major`, and that a `release:*` label matches the version in `package.json`. |
| Release on Push | Manual dispatch for now; pushes to `main` once `@paddle/usage-billing-js` is on npm | Tags the release and creates the GitHub release from the merged pull request's `release:*` label. |
| Publish to latest Tag | Manual dispatch for now; pushes to `main` once `@paddle/usage-billing-js` is on npm | If the version in `package.json` isn't on npm yet, lints, typechecks, tests and builds the package, then publishes it with npm trusted publishing. It runs in the `release` environment, so it can wait for approval. |

To cut a release, see [Releasing](CONTRIBUTING.md#releasing).

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md). To report a vulnerability, follow [SECURITY.md](SECURITY.md) rather than opening an issue.

## License

[Apache-2.0](LICENSE)
