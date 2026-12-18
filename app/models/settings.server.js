import prisma from "../db.server";

export const PAYMENT_METHOD_TYPES = ["FPS", "PayMe", "BankTransfer", "Other"];

const DEFAULT_PAYMENT_METHODS = [
  {
    name: "FPS",
    type: "FPS",
    instructions:
      "Transfer the order total via FPS, then upload your receipt on the Thank you page.",
    enabled: true,
    sortOrder: 0,
  },
  {
    name: "PayMe",
    type: "PayMe",
    instructions:
      "Pay with PayMe, then upload your payment confirmation on the Thank you page.",
    enabled: true,
    sortOrder: 1,
  },
];

/**
 * Load shop settings + payment methods, seeding defaults on first visit.
 */
export async function getShopSettingsBundle(shop) {
  let settings = await prisma.shopSettings.findUnique({ where: { shop } });
  if (!settings) {
    settings = await prisma.shopSettings.create({
      data: {
        shop,
        receiptUploadEnabled: true,
        storefrontEnabled: true,
        showPaymentMethods: true,
      },
    });
  }

  let paymentMethods = await prisma.paymentMethod.findMany({
    where: { shop },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });

  if (paymentMethods.length === 0) {
    await prisma.paymentMethod.createMany({
      data: DEFAULT_PAYMENT_METHODS.map((method) => ({ ...method, shop })),
    });
    paymentMethods = await prisma.paymentMethod.findMany({
      where: { shop },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
  }

  return { settings, paymentMethods };
}

/**
 * Public payload for thank-you / theme surfaces.
 */
export function toPublicSettingsPayload({ settings, paymentMethods }) {
  const enabledMethods = (paymentMethods || [])
    .filter((method) => method.enabled)
    .map((method) => ({
      id: method.id,
      name: method.name,
      type: method.type,
      instructions: method.instructions,
    }));

  return {
    receiptUploadEnabled: Boolean(settings?.receiptUploadEnabled),
    storefrontEnabled: Boolean(settings?.storefrontEnabled),
    showPaymentMethods: Boolean(settings?.showPaymentMethods),
    paymentMethods: enabledMethods,
  };
}

/**
 * Persist master toggles.
 */
export async function updateShopSettings(shop, input) {
  return prisma.shopSettings.upsert({
    where: { shop },
    create: {
      shop,
      receiptUploadEnabled: Boolean(input.receiptUploadEnabled),
      storefrontEnabled: Boolean(input.storefrontEnabled),
      showPaymentMethods: Boolean(input.showPaymentMethods),
    },
    update: {
      receiptUploadEnabled: Boolean(input.receiptUploadEnabled),
      storefrontEnabled: Boolean(input.storefrontEnabled),
      showPaymentMethods: Boolean(input.showPaymentMethods),
    },
  });
}

export async function createPaymentMethod(shop, input) {
  const maxSort = await prisma.paymentMethod.aggregate({
    where: { shop },
    _max: { sortOrder: true },
  });

  return prisma.paymentMethod.create({
    data: {
      shop,
      name: String(input.name || "").trim() || "Untitled",
      type: normalizeType(input.type),
      instructions: String(input.instructions || ""),
      enabled: input.enabled !== false && input.enabled !== "false",
      sortOrder: (maxSort._max.sortOrder ?? -1) + 1,
    },
  });
}

export async function updatePaymentMethod(shop, id, input) {
  const existing = await prisma.paymentMethod.findFirst({
    where: { id, shop },
  });
  if (!existing) return null;

  return prisma.paymentMethod.update({
    where: { id },
    data: {
      name:
        input.name !== undefined
          ? String(input.name).trim() || existing.name
          : undefined,
      type: input.type !== undefined ? normalizeType(input.type) : undefined,
      instructions:
        input.instructions !== undefined
          ? String(input.instructions)
          : undefined,
      enabled:
        input.enabled !== undefined
          ? input.enabled === true ||
            input.enabled === "true" ||
            input.enabled === "on"
          : undefined,
      sortOrder:
        input.sortOrder !== undefined
          ? Number(input.sortOrder) || existing.sortOrder
          : undefined,
    },
  });
}

export async function deletePaymentMethod(shop, id) {
  const existing = await prisma.paymentMethod.findFirst({
    where: { id, shop },
  });
  if (!existing) return null;
  await prisma.paymentMethod.delete({ where: { id } });
  return existing;
}

/**
 * Mirror settings onto app-data metafields so theme app extensions can read
 * them via `app.metafields.receipt.*` and `available_if`.
 */
export async function syncSettingsMetafields(admin, bundle) {
  if (!admin) return { ok: false, reason: "no_admin" };

  const installationResponse = await admin.graphql(
    `#graphql
      query ReceiptAppInstallation {
        currentAppInstallation {
          id
        }
      }`,
  );
  const installationJson = await installationResponse.json();
  const ownerId = installationJson?.data?.currentAppInstallation?.id;
  if (!ownerId) {
    return { ok: false, reason: "no_installation" };
  }

  const publicPayload = toPublicSettingsPayload(bundle);
  const storefrontOn =
    publicPayload.storefrontEnabled && publicPayload.receiptUploadEnabled;

  const metafieldsResponse = await admin.graphql(
    `#graphql
      mutation ReceiptSettingsMetafields($metafields: [MetafieldsSetInput!]!) {
        metafieldsSet(metafields: $metafields) {
          metafields {
            id
            namespace
            key
          }
          userErrors {
            field
            message
            code
          }
        }
      }`,
    {
      variables: {
        metafields: [
          {
            ownerId,
            namespace: "$app:receipt",
            key: "storefront_enabled",
            type: "boolean",
            value: storefrontOn ? "true" : "false",
          },
          {
            ownerId,
            namespace: "$app:receipt",
            key: "settings",
            type: "json",
            value: JSON.stringify(publicPayload),
          },
        ],
      },
    },
  );

  const metafieldsJson = await metafieldsResponse.json();
  const userErrors = metafieldsJson?.data?.metafieldsSet?.userErrors || [];
  if (userErrors.length > 0) {
    console.error("settings metafield sync errors", userErrors);
    return { ok: false, reason: "user_errors", userErrors };
  }

  return { ok: true };
}

function normalizeType(type) {
  const value = String(type || "Other");
  return PAYMENT_METHOD_TYPES.includes(value) ? value : "Other";
}
