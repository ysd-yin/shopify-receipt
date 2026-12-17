# Receipt Payment Verification (Shopify app)

Shopify embedded app scaffold for **FPS / PayMe–style manual receipt payment verification**.

Customers complete checkout with an unpaid / pending (manual) payment method, upload a payment receipt on the **Thank you** page, and merchants review matches in Admin under **Receipt verifications**.

This is **not** a Shopify Payments App. Arbitrary apps cannot inject a full custom payment gateway into Checkout without Payments App Partner approval and PCI scope. This project uses Checkout Extensibility + Admin APIs instead.

## What was generated

| Piece | Path |
| --- | --- |
| React Router Shopify app template | `app/`, `shopify.app.toml`, `prisma/` |
| Admin page: Receipt verifications | `app/routes/app.receipt-verifications.tsx` |
| Thank you UI extension (DropZone upload) | `extensions/receipt-upload/` |
| Upload API stub | `app/routes/api.receipt-upload.tsx` |
| Order webhooks | `app/routes/webhooks.orders.create.tsx`, `webhooks.orders.paid.tsx` |
| Scopes + webhook subscriptions | `shopify.app.toml` |

Base template: [Shopify/shopify-app-template-react-router](https://github.com/Shopify/shopify-app-template-react-router) (current Remix successor).  
`shopify app init` could not run non-interactively here without Partner `--organization-id` / `--client-id`; the official template was cloned and customized offline.

## Upload surface choice

**Primary: Thank you page** — Checkout UI extension target `purchase.thank-you.block.render`.

Reasons:

1. Shopify documents **DropZone** (`<s-drop-zone>`) on Thank you block targets — file selection is supported.
2. The order already exists (`order.id` / `order.name`), which is what merchants need for receipt matching.
3. Thank you targets **cannot write cart/checkout metafields**; the extension must `fetch` the app backend (`network_access = true`) to store the file reference.

**Not used as primary:**

- **Checkout (`purchase.checkout.*`)** — DropZone exists, but payment receipt upload usually belongs *after* the order is created; pending/manual payment UX is clearer post-purchase.
- **Order status (`customer-account.order-status.block.render`)** — also supports DropZone, but requires a **separate Customer Account UI extension** (different extension type). Good follow-up for buyers who leave Thank you without uploading.
- **Payments App** — out of scope for this scaffold.

**Limitation:** Checkout UI extensions for production checkout customization generally need **Shopify Plus** (or a Plus development store for testing). Confirm current Partner / plan requirements before merchant rollout.

## Architecture (FPS / PayMe receipt flow)

```
Buyer selects manual / offline-style payment
        │
        ▼
Order created (unpaid / pending) ── orders/create webhook ──► ReceiptVerification row
        │
        ▼
Thank you extension: DropZone (image/PDF)
        │
        ▼
POST /api/receipt-upload (session token) ──► store metadata (+ later: Files/R2/S3)
        │
        ▼
Admin “Receipt verifications” ── merchant approve ──► mark paid / tag / metafield
        │
        ▼
orders/paid webhook ──► sync status
```

## Local development

### Prerequisites

- Node.js ≥ 22.12
- [Shopify CLI](https://shopify.dev/docs/apps/tools/cli/getting-started) (`npm i -g @shopify/cli` or `npx @shopify/cli`)
- Shopify Partner account + development store

### Partner Dashboard next steps

1. Create (or open) a Partner app in [Dev Dashboard](https://dev.shopify.com/dashboard).
2. From this repo:

   ```bash
   npm install
   npx shopify app config link   # writes client_id into shopify.app.toml
   npx shopify app dev
   ```

3. Install the app on a development store when CLI prompts.
4. In **Checkout and accounts editor**, add the **Receipt upload** block on the Thank you page.
5. Configure a manual / custom payment instruction (or draft-order / pending flow) so orders can sit unpaid until receipt verification.

### Useful scripts

```bash
npm run dev          # shopify app dev
npm run typecheck
npm run setup        # prisma generate + migrate
```

## Out of scope (this pass)

- Real FPS / PayMe bank APIs
- Production object storage credentials
- Partner Payments App certification
- Production hosting / deploy

## License

See `LICENSE.md` (from the Shopify app template).
