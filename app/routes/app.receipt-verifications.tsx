import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData, useRouteError } from "react-router";
import { authenticate } from "../shopify.server";
import { boundary } from "@shopify/shopify-app-react-router/server";
import prisma from "../db.server";

/**
 * Admin page stub: list FPS/PayMe receipt uploads pending merchant review.
 * Persistence uses the local ReceiptVerification model (SQLite via Prisma).
 * Replace stub rows with Admin API + Files / metafield lookups in a later pass.
 */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);

  const receipts = await prisma.receiptVerification.findMany({
    where: { shop: session.shop },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return { shop: session.shop, receipts };
};

export default function ReceiptVerificationsPage() {
  const { shop, receipts } = useLoaderData<typeof loader>();

  return (
    <s-page heading="Receipt verifications">
      <s-section heading="Pending review">
        <s-paragraph>
          Merchants review FPS / PayMe (and similar) payment receipts uploaded
          by customers on the Thank you page. Matching is by order id / order
          name. This page is a scaffold — verification actions are stubs.
        </s-paragraph>
        <s-paragraph>
          Shop: <code>{shop}</code>
        </s-paragraph>
      </s-section>

      <s-section heading="Receipts">
        {receipts.length === 0 ? (
          <s-paragraph>
            No receipt uploads yet. After a customer uploads on the Thank you
            extension, rows appear here.
          </s-paragraph>
        ) : (
          <s-unordered-list>
            {receipts.map((receipt) => (
              <s-list-item key={receipt.id}>
                Order {receipt.orderName ?? receipt.orderId ?? "unknown"} —{" "}
                {receipt.status}
                {receipt.fileName ? ` (${receipt.fileName})` : ""}
              </s-list-item>
            ))}
          </s-unordered-list>
        )}
      </s-section>

      <s-section slot="aside" heading="Next steps">
        <s-unordered-list>
          <s-list-item>Wire upload API from the checkout UI extension</s-list-item>
          <s-list-item>Store files (Shopify Files / R2 / S3)</s-list-item>
          <s-list-item>Mark order paid / tag after merchant approve</s-list-item>
        </s-unordered-list>
      </s-section>
    </s-page>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
