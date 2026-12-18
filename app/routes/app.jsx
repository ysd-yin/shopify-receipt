import { Outlet, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";

import { authenticate } from "../shopify.server";
import {
  getShopSettingsBundle,
  syncSettingsMetafields,
} from "../models/settings.server";

export const loader = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);

  // Seed Prisma defaults + app metafields so theme available_if works
  // even before the merchant opens Settings.
  try {
    const bundle = await getShopSettingsBundle(session.shop);
    await syncSettingsMetafields(admin, bundle);
  } catch (error) {
    console.error("settings seed/sync failed", error);
  }

  // eslint-disable-next-line no-undef
  return { apiKey: process.env.SHOPIFY_API_KEY || "" };
};

export default function App() {
  const { apiKey } = useLoaderData();

  return (
    <AppProvider apiKey={apiKey}>
      <s-app-nav>
        <s-link href="/app">Home</s-link>
        <s-link href="/app/receipt-verifications">Receipt verifications</s-link>
        <s-link href="/app/settings">Settings</s-link>
      </s-app-nav>
      <Outlet />
    </AppProvider>
  );
}

// Shopify needs React Router to catch some thrown responses, so that their headers are included in the response.
export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};
