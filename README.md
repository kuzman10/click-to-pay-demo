# Electro Shop — Click to Pay demo

Demo application for the bachelor thesis „Анализа и имплементација Click to Pay концепта у системима електронског пословања“ (*Analysis and Implementation of the Click to Pay Concept in E-Business Systems*).
The client is a React application (built with Vite) and the backend is a Node.js + Express REST API. The Click to Pay integration uses G+D Netcetera SRCi.

> The demo processes no payments. `POST /payment` only records a successfully completed Click to Pay checkout (`processingMode: DEMO`, `paymentProcessed: false`).

## Getting started

```bash
npm install
cp .env.example .env   # fill in the Netcetera sandbox values once available
npm run dev            # Express API + React client with Vite: http://localhost:3000
npm test               # API tests (node:test)

npm run build          # production build of the React client into dist/
npm start              # serves the API and the built client
```

## Structure

| Path | Purpose |
| --- | --- |
| `server/index.js` | Starts the server; Vite middleware in development, built client from `dist/` in production |
| `server/app.js` | Express app: API routes and error handling |
| `server/domain/` | Cart pricing and checkout recording (idempotent) |
| `server/repository/` | Storage layer; in-memory for now, JSON file or database later |
| `server/data/products.json` | Static catalog of 12 products (EUR, prices in cents) |
| `server/sdk.js` | Location and version of the installed Click to Pay SDK |
| `client/src/ctp/ctp-adapter.js` | **The only place** that knows about the Netcetera SDK (framework independent) |
| `client/src/pages/ShopPage.jsx` | Shop: catalog and cart |
| `client/src/pages/CheckoutPage.jsx` | Checkout: order summary, payment method, Click to Pay component, result |
| `client/src/components/ManualEntryForm.jsx` | Manual card entry form (per the Netcetera UX guide) passed to the SDK `checkout()` method |
| `client/src/components/` | Header, product card, cart panel, order summary, checkout result |
| `client/src/services/` | API calls, local storage and cart synchronization |
| `vite.config.mjs` | Vite configuration for the React client |

## API

`GET /products`, `POST /cart`, `POST /payment` (`Idempotency-Key` header), `GET /config` (public part of the Click to Pay configuration).
The server also exposes `GET /orders` and `GET /payments` for the recorded checkouts; the UI does not use them.
The SDK script is served at `/vendor/click-to-pay-sdk.js`.

## Integration status

- [x] React client (Vite) with shop and checkout pages
- [x] Catalog, cart, server-side pricing, cart locked during the SDK flow
- [x] Checkout recording with idempotency and retry after failure
- [x] Output display (page memory only)
- [x] Adapter for the `<click-to-pay>` component (SDK 5.0.0): configuration, events, saved card, manual entry via `checkout()`, display of `checkoutResponseSignature`
- [x] SDK `@netceterapx/click-to-pay-sdk@5.0.0` (public npm, MIT), pinned in `package.json`
- [x] Mastercard sandbox configuration (`CTP_SRC_INITIATOR_ID`, `CTP_SRCI_DPA_ID`)
- [x] End-to-end payment with the real SDK in the Mastercard sandbox on `http://localhost:3000`
- [ ] Choice of persistent storage

Without the sandbox values in `.env`, the Pay button shows the `SDK_NOT_CONFIGURED` error. Success is never simulated.

## Sources (accessed 2 Nov 2026)

- G+D Netcetera, Click to Pay SRCi documentation: https://srci-docs.prod.srci.cloud.netcetera.com/
  - SDK integration: https://srci-docs.prod.srci.cloud.netcetera.com/sdk-integration/
  - SDK configuration guide: https://srci-docs.prod.srci.cloud.netcetera.com/sdk-config-guide/
  - Mastercard configuration: https://srci-docs.prod.srci.cloud.netcetera.com/sdk-config-mc/
  - Checkout API: https://srci-docs.prod.srci.cloud.netcetera.com/sdk-checkout-api/
  - Checkout response: https://srci-docs.prod.srci.cloud.netcetera.com/sdk-checkout-response/
  - UX guide: https://srci-docs.prod.srci.cloud.netcetera.com/sdk-integration-ux-guide/
  - SRCI Server payload endpoint: https://srci-docs.prod.srci.cloud.netcetera.com/server-payload-endpoint/
- SDK npm package: https://www.npmjs.com/package/@netceterapx/click-to-pay-sdk (version 5.0.0, published 14 Oct 2026)
- Mastercard Click to Pay sandbox profile enrollment: https://sandbox.src.mastercard.com/profile/enroll
