import { useEffect, useState } from "react";
import { useFetcher, useLoaderData, useRouteError } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import {
  PAYMENT_METHOD_TYPES,
  createPaymentMethod,
  deletePaymentMethod,
  getShopSettingsBundle,
  syncSettingsMetafields,
  updatePaymentMethod,
  updateShopSettings,
} from "../models/settings.server";

export const loader = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);
  const bundle = await getShopSettingsBundle(session.shop);
  await syncSettingsMetafields(admin, bundle);
  return {
    shop: session.shop,
    settings: bundle.settings,
    paymentMethods: bundle.paymentMethods,
    paymentMethodTypes: PAYMENT_METHOD_TYPES,
  };
};

export const action = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);
  const form = await request.formData();
  const intent = String(form.get("intent") || "");

  try {
    if (intent === "save_toggles") {
      await updateShopSettings(session.shop, {
        receiptUploadEnabled: form.get("receiptUploadEnabled") === "on",
        storefrontEnabled: form.get("storefrontEnabled") === "on",
        showPaymentMethods: form.get("showPaymentMethods") === "on",
      });
    } else if (intent === "create_method") {
      await createPaymentMethod(session.shop, {
        name: form.get("name"),
        type: form.get("type"),
        instructions: form.get("instructions"),
        enabled: form.get("enabled") === "on",
      });
    } else if (intent === "update_method") {
      const id = String(form.get("id") || "");
      const updated = await updatePaymentMethod(session.shop, id, {
        name: form.get("name"),
        type: form.get("type"),
        instructions: form.get("instructions"),
        enabled: form.get("enabled") === "on",
      });
      if (!updated) {
        return { ok: false, error: "Payment method not found." };
      }
    } else if (intent === "toggle_method") {
      const id = String(form.get("id") || "");
      const enabled = form.get("enabled") === "true";
      const updated = await updatePaymentMethod(session.shop, id, { enabled });
      if (!updated) {
        return { ok: false, error: "Payment method not found." };
      }
    } else if (intent === "delete_method") {
      const id = String(form.get("id") || "");
      const deleted = await deletePaymentMethod(session.shop, id);
      if (!deleted) {
        return { ok: false, error: "Payment method not found." };
      }
    } else {
      return { ok: false, error: "Unknown action." };
    }

    const bundle = await getShopSettingsBundle(session.shop);
    const sync = await syncSettingsMetafields(admin, bundle);
    return {
      ok: true,
      intent,
      metafieldSyncOk: sync.ok,
      settings: bundle.settings,
      paymentMethods: bundle.paymentMethods,
    };
  } catch (error) {
    console.error(error);
    return { ok: false, error: "Could not save settings." };
  }
};

export default function SettingsPage() {
  const initial = useLoaderData();
  const fetcher = useFetcher();
  const shopify = useAppBridge();
  const [editingId, setEditingId] = useState(null);

  const settings = fetcher.data?.settings || initial.settings;
  const paymentMethods =
    fetcher.data?.paymentMethods || initial.paymentMethods;
  const isSubmitting = ["loading", "submitting"].includes(fetcher.state);

  useEffect(() => {
    if (!fetcher.data) return;
    if (fetcher.data.ok) {
      shopify.toast.show("Settings saved");
      setEditingId(null);
    } else if (fetcher.data.error) {
      shopify.toast.show(fetcher.data.error, { isError: true });
    }
  }, [fetcher.data, shopify]);

  return (
    <s-page heading="Settings">
      <s-section heading="Feature toggles">
        <s-paragraph>
          Master switches for receipt upload and storefront surfaces. Theme app
          embeds/blocks also need to be turned on in Online Store → Themes →
          Customize. Thank you upload respects these toggles even if the
          checkout block stays installed.
        </s-paragraph>
        <fetcher.Form method="post">
          <input type="hidden" name="intent" value="save_toggles" />
          <s-stack direction="block" gap="base">
            <label>
              <input
                type="checkbox"
                name="receiptUploadEnabled"
                defaultChecked={settings.receiptUploadEnabled}
                key={`receipt-${settings.receiptUploadEnabled}-${settings.updatedAt}`}
              />{" "}
              Receipt upload enabled (Thank you + API)
            </label>
            <label>
              <input
                type="checkbox"
                name="storefrontEnabled"
                defaultChecked={settings.storefrontEnabled}
                key={`storefront-${settings.storefrontEnabled}-${settings.updatedAt}`}
              />{" "}
              Storefront / theme surfaces enabled
            </label>
            <label>
              <input
                type="checkbox"
                name="showPaymentMethods"
                defaultChecked={settings.showPaymentMethods}
                key={`methods-${settings.showPaymentMethods}-${settings.updatedAt}`}
              />{" "}
              Show payment method instructions to customers
            </label>
            <s-button type="submit" {...(isSubmitting ? { loading: true } : {})}>
              Save toggles
            </s-button>
          </s-stack>
        </fetcher.Form>
      </s-section>

      <s-section heading="Payment methods">
        <s-paragraph>
          Configure FPS / PayMe-style manual methods (name, type, instructions,
          on/off). This is not a Payments App — customers still pay offline and
          upload a receipt for merchant review.
        </s-paragraph>

        {paymentMethods.length === 0 ? (
          <s-paragraph>No payment methods yet.</s-paragraph>
        ) : (
          <s-stack direction="block" gap="base">
            {paymentMethods.map((method) => (
              <s-box
                key={method.id}
                padding="base"
                borderWidth="base"
                borderRadius="base"
                background="subdued"
              >
                {editingId === method.id ? (
                  <fetcher.Form method="post">
                    <input type="hidden" name="intent" value="update_method" />
                    <input type="hidden" name="id" value={method.id} />
                    <s-stack direction="block" gap="base">
                      <label>
                        Name
                        <br />
                        <input
                          name="name"
                          defaultValue={method.name}
                          required
                          style={{ width: "100%" }}
                        />
                      </label>
                      <label>
                        Type
                        <br />
                        <select name="type" defaultValue={method.type}>
                          {initial.paymentMethodTypes.map((type) => (
                            <option key={type} value={type}>
                              {type}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Instructions
                        <br />
                        <textarea
                          name="instructions"
                          defaultValue={method.instructions}
                          rows={3}
                          style={{ width: "100%" }}
                        />
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          name="enabled"
                          defaultChecked={method.enabled}
                        />{" "}
                        Enabled
                      </label>
                      <s-stack direction="inline" gap="base">
                        <s-button type="submit">Save method</s-button>
                        <s-button
                          type="button"
                          variant="tertiary"
                          onClick={() => setEditingId(null)}
                        >
                          Cancel
                        </s-button>
                      </s-stack>
                    </s-stack>
                  </fetcher.Form>
                ) : (
                  <s-stack direction="block" gap="small">
                    <s-heading>
                      {method.name}{" "}
                      <s-text>
                        ({method.type}) — {method.enabled ? "On" : "Off"}
                      </s-text>
                    </s-heading>
                    <s-paragraph>
                      {method.instructions || "No instructions yet."}
                    </s-paragraph>
                    <s-stack direction="inline" gap="base">
                      <fetcher.Form method="post">
                        <input type="hidden" name="intent" value="toggle_method" />
                        <input type="hidden" name="id" value={method.id} />
                        <input
                          type="hidden"
                          name="enabled"
                          value={method.enabled ? "false" : "true"}
                        />
                        <s-button type="submit" variant="secondary">
                          {method.enabled ? "Disable" : "Enable"}
                        </s-button>
                      </fetcher.Form>
                      <s-button
                        type="button"
                        variant="tertiary"
                        onClick={() => setEditingId(method.id)}
                      >
                        Edit
                      </s-button>
                      <fetcher.Form method="post">
                        <input type="hidden" name="intent" value="delete_method" />
                        <input type="hidden" name="id" value={method.id} />
                        <s-button type="submit" tone="critical" variant="tertiary">
                          Delete
                        </s-button>
                      </fetcher.Form>
                    </s-stack>
                  </s-stack>
                )}
              </s-box>
            ))}
          </s-stack>
        )}
      </s-section>

      <s-section heading="Add payment method">
        <fetcher.Form method="post">
          <input type="hidden" name="intent" value="create_method" />
          <s-stack direction="block" gap="base">
            <label>
              Name
              <br />
              <input name="name" placeholder="e.g. FPS" required style={{ width: "100%" }} />
            </label>
            <label>
              Type
              <br />
              <select name="type" defaultValue="FPS">
                {initial.paymentMethodTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Instructions
              <br />
              <textarea
                name="instructions"
                rows={3}
                placeholder="Account number, QR tip, what customers should upload…"
                style={{ width: "100%" }}
              />
            </label>
            <label>
              <input type="checkbox" name="enabled" defaultChecked /> Enabled
            </label>
            <s-button type="submit" {...(isSubmitting ? { loading: true } : {})}>
              Add method
            </s-button>
          </s-stack>
        </fetcher.Form>
      </s-section>

      <s-section slot="aside" heading="Theme enable steps">
        <s-unordered-list>
          <s-list-item>
            Online Store → Themes → Customize → App embeds → enable{" "}
            <strong>Receipt payment info</strong>
          </s-list-item>
          <s-list-item>
            Or add the <strong>Payment instructions</strong> app block to a
            product / cart / page section
          </s-list-item>
          <s-list-item>
            Checkout → Thank you: keep the existing Receipt upload block
          </s-list-item>
          <s-list-item>
            Turn off master toggles here to hide surfaces even if theme/checkout
            blocks stay installed
          </s-list-item>
        </s-unordered-list>
      </s-section>

      <s-section slot="aside" heading="Shop">
        <s-paragraph>
          <code>{initial.shop}</code>
        </s-paragraph>
        <s-paragraph>
          Settings persist in Prisma (SQLite) and sync to app metafields{" "}
          <code>$app:receipt</code> for the theme extension.
        </s-paragraph>
      </s-section>
    </s-page>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};
