import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import {
  getShopSettingsBundle,
  toPublicSettingsPayload,
} from "../models/settings.server";

/**
 * Stub upload endpoint for the Thank you checkout UI extension.
 * Extension POSTs multipart form data with network_access enabled.
 * Binary storage is out of scope — metadata only for Admin list stubs.
 */
export const loader = async ({ request }) => {
  try {
    const { cors } = await authenticate.public.checkout(request);
    return cors(
      Response.json({ ok: true, message: "POST a receipt upload (stub)." }),
    );
  } catch {
    return Response.json(
      { ok: true, message: "POST a receipt upload (stub)." },
      { headers: fallbackCorsHeaders() },
    );
  }
};

export const action = async ({ request }) => {
  let shop = "unknown.myshopify.com";
  let cors = null;

  try {
    const checkout = await authenticate.public.checkout(request);
    shop = checkout.sessionToken.dest.replace(/^https:\/\//, "");
    cors = checkout.cors;
  } catch {
    if (process.env.NODE_ENV === "production") {
      return Response.json(
        { error: "Unauthorized" },
        { status: 401, headers: fallbackCorsHeaders() },
      );
    }
  }

  const contentType = request.headers.get("content-type") || "";
  let orderId = null;
  let orderName = null;
  let fileName = null;

  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    orderId = stringOrNull(form.get("orderId"));
    orderName = stringOrNull(form.get("orderName"));
    const file = form.get("file");
    if (file && typeof file === "object" && "name" in file) {
      fileName = file.name;
    }
  } else {
    const body = await request.json().catch(() => ({}));
    orderId = body.orderId ?? null;
    orderName = body.orderName ?? null;
    fileName = body.fileName ?? null;
  }

  if (!orderId && !orderName) {
    const errorResponse = Response.json(
      { error: "orderId or orderName is required" },
      { status: 400, headers: fallbackCorsHeaders() },
    );
    return cors ? cors(errorResponse) : errorResponse;
  }

  const settingsPayload = toPublicSettingsPayload(
    await getShopSettingsBundle(shop),
  );
  if (!settingsPayload.receiptUploadEnabled) {
    const disabledResponse = Response.json(
      { error: "Receipt upload is disabled in app settings." },
      { status: 403, headers: fallbackCorsHeaders() },
    );
    return cors ? cors(disabledResponse) : disabledResponse;
  }

  const resolvedOrderId = orderId ?? `name:${orderName}`;

  const record = await prisma.receiptVerification.upsert({
    where: {
      shop_orderId: {
        shop,
        orderId: resolvedOrderId,
      },
    },
    create: {
      shop,
      orderId: resolvedOrderId,
      orderName,
      fileName,
      status: "pending_review",
    },
    update: {
      orderName: orderName ?? undefined,
      fileName: fileName ?? undefined,
      status: "pending_review",
    },
  });

  const success = Response.json(
    {
      ok: true,
      id: record.id,
      status: record.status,
      note: "File bytes not stored in this scaffold; metadata only.",
    },
    { headers: fallbackCorsHeaders() },
  );

  return cors ? cors(success) : success;
};

function stringOrNull(value) {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function fallbackCorsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
  };
}
