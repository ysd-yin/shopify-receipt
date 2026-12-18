import "@shopify/ui-extensions/preact";
import { render } from "preact";
import { useEffect, useState } from "preact/hooks";

/**
 * Thank you page block — primary receipt upload surface.
 * DropZone is supported on purchase.thank-you.block.render.
 * Upload posts to the app backend (stub); thank-you targets cannot write metafields.
 * Hidden when Admin Settings master toggle `receiptUploadEnabled` is off.
 */
export default async () => {
  render(<ReceiptUploadExtension surface="thank-you" />, document.body);
};

function ReceiptUploadExtension({ surface }) {
  const [settings, setSettings] = useState(null);
  const [settingsError, setSettingsError] = useState(false);
  const [status, setStatus] = useState("idle");
  const [message, setMessage] = useState("");

  const order = shopify?.order;
  const orderName = order?.name ?? "";
  const orderId = order?.id ?? "";

  useEffect(() => {
    let cancelled = false;

    async function loadSettings() {
      try {
        const response = await fetch("/api/receipt-settings", {
          headers: {
            Authorization: `Bearer ${await shopify.sessionToken.get()}`,
          },
        });
        if (!response.ok) {
          throw new Error(`settings ${response.status}`);
        }
        const data = await response.json();
        if (!cancelled) setSettings(data);
      } catch (error) {
        console.error(error);
        if (!cancelled) {
          // Fail open for upload UI if settings API is unreachable, but mark error.
          setSettingsError(true);
          setSettings({
            receiptUploadEnabled: true,
            showPaymentMethods: true,
            paymentMethods: [],
          });
        }
      }
    }

    loadSettings();
    return () => {
      cancelled = true;
    };
  }, []);

  async function onInput(event) {
    const files = Array.from(event.currentTarget?.files ?? []);
    if (files.length === 0) return;

    const file = files[0];
    setStatus("uploading");
    setMessage(`Uploading ${file.name}…`);

    try {
      const form = new FormData();
      form.append("file", file);
      form.append("orderId", orderId);
      form.append("orderName", orderName);
      form.append("surface", surface);

      const response = await fetch("/api/receipt-upload", {
        method: "POST",
        body: form,
        headers: {
          Authorization: `Bearer ${await shopify.sessionToken.get()}`,
        },
      });

      if (!response.ok) {
        throw new Error(`Upload failed (${response.status})`);
      }

      setStatus("done");
      setMessage(
        "Receipt submitted for merchant review. (Scaffold: metadata only.)",
      );
    } catch (error) {
      console.error(error);
      setStatus("error");
      setMessage(
        "Could not upload yet — wire app URL / CORS in the next pass, or retry.",
      );
    }
  }

  if (!settings) {
    return (
      <s-section>
        <s-paragraph>Loading receipt upload…</s-paragraph>
      </s-section>
    );
  }

  if (!settings.receiptUploadEnabled) {
    return null;
  }

  const methods =
    settings.showPaymentMethods && Array.isArray(settings.paymentMethods)
      ? settings.paymentMethods
      : [];

  return (
    <s-section>
      <s-heading>Upload payment receipt</s-heading>
      <s-paragraph>
        Paid via FPS / PayMe? Upload your receipt image or PDF so the store can
        verify payment for order {orderName || "—"}.
      </s-paragraph>
      {methods.length > 0 ? (
        <s-stack direction="block" gap="small">
          <s-heading>Accepted payment methods</s-heading>
          {methods.map((method) => (
            <s-box key={method.id || method.name}>
              <s-text>
                <strong>
                  {method.name} ({method.type})
                </strong>
              </s-text>
              {method.instructions ? (
                <s-paragraph>{method.instructions}</s-paragraph>
              ) : null}
            </s-box>
          ))}
        </s-stack>
      ) : null}
      {settingsError ? (
        <s-banner tone="warning">
          Could not refresh store settings; showing upload anyway.
        </s-banner>
      ) : null}
      <s-drop-zone
        label="Payment receipt"
        accept="image/*,.pdf,application/pdf"
        multiple={false}
        onInput={onInput}
      ></s-drop-zone>
      {message ? (
        <s-banner
          tone={
            status === "error"
              ? "critical"
              : status === "done"
                ? "success"
                : "info"
          }
        >
          {message}
        </s-banner>
      ) : null}
    </s-section>
  );
}
