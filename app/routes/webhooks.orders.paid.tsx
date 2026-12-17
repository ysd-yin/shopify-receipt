import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

/**
 * Stub: if an order becomes paid (manual mark or other gateway),
 * sync receipt verification status so admin UI stays consistent.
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
    await prisma.receiptVerification.updateMany({
      where: { shop, orderId },
      data: {
        financialStatus: order.financial_status ?? "paid",
        status: "order_paid",
        orderName: order.name ?? undefined,
      },
    });
  }

  return new Response();
};
