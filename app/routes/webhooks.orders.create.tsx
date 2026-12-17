import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

/**
 * Stub: when an order is created (e.g. unpaid / pending manual FPS payment),
 * ensure a receipt-verification placeholder exists for admin matching.
 */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic, payload } = await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);

  const order = payload as {
    id?: number | string;
    admin_graphql_api_id?: string;
    name?: string;
    financial_status?: string;
  };

  const orderId =
    order.admin_graphql_api_id ??
    (order.id != null ? `gid://shopify/Order/${order.id}` : null);

  if (orderId) {
    await prisma.receiptVerification.upsert({
      where: {
        shop_orderId: {
          shop,
          orderId,
        },
      },
      create: {
        shop,
        orderId,
        orderName: order.name ?? null,
        status: "awaiting_upload",
        financialStatus: order.financial_status ?? null,
      },
      update: {
        orderName: order.name ?? undefined,
        financialStatus: order.financial_status ?? undefined,
      },
    });
  }

  return new Response();
};
