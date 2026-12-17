import "@shopify/ui-extensions/preact";
import { render } from "preact";
import { useState } from "preact/hooks";

/**
 * Thank you page block — primary receipt upload surface.
 * DropZone is supported on purchase.thank-you.block.render.
 * Upload posts to the app backend (stub); thank-you targets cannot write metafields.
 */
export default async () => {
  render(<ReceiptUploadExtension surface="thank-you" />, document.body);
};

function ReceiptUploadExtension({ surface }) {
  const [status, setStatus] = useState("idle");
  const [message, setMessage] = useState("");

  const order = shopify?.order;
  const orderName = order?.name ?? "";
  const orderId = order?.id ?? "";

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

      // App URL is injected at deploy/dev time; stub uses relative path via shopify extension network.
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

  return (
    <s-section>
      <s-heading>Upload payment receipt</s-heading>
      <s-paragraph>
        Paid via FPS / PayMe? Upload your receipt image or PDF so the store can
        verify payment for order {orderName || "—"}.
      </s-paragraph>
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
