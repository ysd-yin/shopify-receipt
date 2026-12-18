import { authenticate } from "../shopify.server";
import {
  getShopSettingsBundle,
  toPublicSettingsPayload,
} from "../models/settings.server";

/**
 * Public settings for Thank you / checkout UI extensions.
 * Theme Liquid prefers app metafields; this endpoint is the live source for JS surfaces.
 */
export const loader = async ({ request }) => {
  let shop = null;
  let cors = null;

  try {
    const checkout = await authenticate.public.checkout(request);
    shop = checkout.sessionToken.dest.replace(/^https:\/\//, "");
    cors = checkout.cors;
  } catch {
    // Theme / local probes may call without a checkout session token.
    const url = new URL(request.url);
    shop = url.searchParams.get("shop");
  }

  if (!shop) {
    const errorResponse = Response.json(
      { error: "shop or checkout session required" },
      { status: 400, headers: fallbackCorsHeaders() },
    );
    return cors ? cors(errorResponse) : errorResponse;
  }

  const bundle = await getShopSettingsBundle(shop);
  const payload = toPublicSettingsPayload(bundle);
  const response = Response.json(payload, {
    headers: fallbackCorsHeaders(),
  });
  return cors ? cors(response) : response;
};

export const action = async ({ request }) => {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: fallbackCorsHeaders() });
  }
  return loader({ request });
};

function fallbackCorsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
  };
}
