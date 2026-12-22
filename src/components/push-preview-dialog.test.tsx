import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  spyOn,
  test,
} from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import { api } from "@/lib/api";
import type { PublishReportItem, PushPreview } from "@/lib/types";

import { PushPreviewDialog } from "./push-preview-dialog";

const PREVIEW: PushPreview = {
  ageRating: { configured: false },
  assets: { added: 0, count: 0, removed: 0 },
  categories: null,
  isIos: true,
  listings: {
    changes: [
      { fields: ["title"], language: "en-US" },
      { fields: ["title"], language: "pl" },
    ],
    count: 2,
  },
  privacy: { configured: false },
  purchases: {
    groupCount: 0,
    localizationCount: 0,
    priceCount: 0,
    purchaseCount: 0,
  },
  version: null,
};

const spies: { mockRestore: () => void }[] = [];

function stubApi(report: PublishReportItem[]) {
  const publish = spyOn(api.publishing, "publish").mockResolvedValue({
    assets: { published: 0 },
    listings: { published: 0 },
    report,
  });
  const publishListings = spyOn(api.listings, "publish").mockResolvedValue({
    published: 2,
  });
  spies.push(
    publish,
    publishListings,
    spyOn(api.publishing, "pushPreview").mockResolvedValue(PREVIEW),
  );
  return { publish, publishListings };
}

async function openAndPush(isIos: boolean) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <PushPreviewDialog
        appId="app-1"
        isIos={isIos}
        onComplete={() => {}}
        onOpenChange={() => {}}
        open
      />
    </QueryClientProvider>,
  );
  // The button is there, but disabled, until the preview has loaded.
  await screen.findByText("pl");
  fireEvent.click(screen.getByRole("button", { name: /push all/i }));
}

describe("PushPreviewDialog", () => {
  beforeEach(() => {
    spies.length = 0;
  });

  afterEach(() => {
    cleanup();
    for (const spy of spies) spy.mockRestore();
  });

  test("sends every App Store draft, also the ones made outside the version editor", async () => {
    const { publish } = stubApi([
      { kind: "listing", ref: "en-US", status: "published" },
      { kind: "localization", ref: "pl", status: "published" },
    ]);

    await openAndPush(true);

    expect(await screen.findByRole("button", { name: /done/i })).toBeTruthy();
    expect(publish).toHaveBeenCalledWith("app-1");
  });

  test("shows what App Store Connect refused instead of success", async () => {
    stubApi([
      { kind: "listing", ref: "pl", status: "published" },
      {
        error: "name: The name you entered is already being used",
        kind: "listing",
        ref: "en-US",
        status: "failed",
      },
    ]);

    await openAndPush(true);

    expect(
      await screen.findByText(
        "en-US: name: The name you entered is already being used",
      ),
    ).toBeInTheDocument();
  });

  test("keeps publishing Google Play listings the way it did", async () => {
    const { publish, publishListings } = stubApi([]);

    await openAndPush(false);

    expect(await screen.findByRole("button", { name: /done/i })).toBeTruthy();
    expect(publishListings).toHaveBeenCalledWith("app-1");
    expect(publish).not.toHaveBeenCalled();
  });
});
