import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

/**
 * Stub upload endpoint for the Thank you checkout UI extension.
 * Extension POSTs multipart form data with network_access enabled.
 * Binary storage is out of scope — metadata only for Admin list stubs.
 */
export const loader = async ({ request }: LoaderFunctionArgs) => {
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

export const action = async ({ request }: ActionFunctionArgs) => {
  let shop = "unknown.myshopify.com";
  let cors:
    | ((response: Response) => Response)
    | ((body: unknown) => Response)
    | null = null;

  try {
    const checkout = await authenticate.public.checkout(request);
    shop = checkout.sessionToken.dest.replace(/^https:\/\//, "");
    cors = checkout.cors as (response: Response) => Response;
  } catch {
    if (process.env.NODE_ENV === "production") {
      return Response.json(
        { error: "Unauthorized" },
        { status: 401, headers: fallbackCorsHeaders() },
      );
    }
  }

  const contentType = request.headers.get("content-type") || "";
  let orderId: string | null = null;
  let orderName: string | null = null;
  let fileName: string | null = null;

  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    orderId = stringOrNull(form.get("orderId"));
    orderName = stringOrNull(form.get("orderName"));
    const file = form.get("file");
    if (file && typeof file === "object" && "name" in file) {
      fileName = file.name;
    }
  } else {
    const body = (await request.json().catch(() => ({}))) as {
      orderId?: string;
      orderName?: string;
      fileName?: string;
    };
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

function stringOrNull(value: FormDataEntryValue | null): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function fallbackCorsHeaders(): HeadersInit {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
  };
}
