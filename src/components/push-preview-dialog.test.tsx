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

function stubApi(report: PublishReportItem[], errors: string[] = []) {
  const publishAllLocalizations = spyOn(
    api.publishing,
    "publishAllLocalizations",
  ).mockResolvedValue({ errors, published: 0 });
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
    publishAllLocalizations,
    publishListings,
    spyOn(api.publishing, "pushPreview").mockResolvedValue(PREVIEW),
  );
  return { publish, publishAllLocalizations, publishListings };
}

async function openAndPush(isIos: boolean, onComplete = () => {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <PushPreviewDialog
        appId="app-1"
        isIos={isIos}
        onComplete={onComplete}
        onOpenChange={() => {}}
        open
      />
    </QueryClientProvider>,
  );
  // The button is there, but disabled, until the preview has loaded.
  await screen.findByText("pl");
  fireEvent.click(screen.getByRole("button", { name: /push all/i }));
}

/** Done also appears after a refusal, so a good push needs this check too. */
function expectNothingFailed() {
  expect(document.querySelectorAll(".text-red-400").length).toBe(0);
}

/** The red text, one line per reason. */
async function refusals(): Promise<string | null> {
  await screen.findByRole("button", { name: /done/i });
  return document.querySelector("p.text-red-400")?.textContent ?? null;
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
    const { publish, publishAllLocalizations } = stubApi([
      { kind: "listing", ref: "en-US", status: "published" },
      { kind: "localization", ref: "pl", status: "published" },
    ]);

    await openAndPush(true);

    expect(await screen.findByRole("button", { name: /done/i })).toBeTruthy();
    expect(publish).toHaveBeenCalledWith("app-1");
    // The listing texts go last: a version draft carries a copy of them.
    expect(publishAllLocalizations.mock.invocationCallOrder[0]).toBeLessThan(
      publish.mock.invocationCallOrder[0],
    );
    expectNothingFailed();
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

  test("names every refused language once, one per line", async () => {
    stubApi(
      [
        { error: "name: taken", kind: "listing", ref: "en-US", status: "failed" },
        { kind: "listing", ref: "fr-FR", status: "failed" },
        {
          error: "pl: title/subtitle: taken",
          kind: "localization",
          ref: "pl",
          status: "failed",
        },
      ],
      ["pl: title/subtitle: taken"],
    );

    await openAndPush(true);

    expect(await refusals()).toBe(
      "pl: title/subtitle: taken\nen-US: name: taken\nfr-FR: not published",
    );
  });

  test("shows a refused version editor text that the report leaves out", async () => {
    stubApi([], ["de-DE: this version cannot be edited"]);

    await openAndPush(true);

    expect(await refusals()).toBe("de-DE: this version cannot be edited");
  });

  test("keeps the refusals of the first call when the second one fails", async () => {
    const { publish } = stubApi([], ["pl: title/subtitle: taken"]);
    publish.mockRejectedValue(new Error("Failed to fetch"));

    await openAndPush(true);

    expect(await refusals()).toBe("pl: title/subtitle: taken\nFailed to fetch");
  });

  test("scrolls to the reason, which can be far above the button", async () => {
    const scrolled: Element[] = [];
    const scrollIntoView = spyOn(
      Element.prototype,
      "scrollIntoView",
    ).mockImplementation(function (this: Element) {
      scrolled.push(this);
    });
    spies.push(scrollIntoView);
    stubApi([], ["pl: taken"]);

    await openAndPush(true);

    expect(await refusals()).toBe("pl: taken");
    expect(scrolled.map((element) => element.textContent)).toEqual(["pl: taken"]);
  });

  test.each(["Done", "Close"])("%s refreshes the page behind it", async (name) => {
    stubApi([]);
    let completed = 0;

    await openAndPush(true, () => {
      completed += 1;
    });
    await screen.findByRole("button", { name: /done/i });
    fireEvent.click(screen.getByRole("button", { name }));

    expect(completed).toBe(1);
  });

  test("keeps publishing Google Play listings the way it did", async () => {
    const { publish, publishAllLocalizations, publishListings } = stubApi([]);

    await openAndPush(false);

    expect(await screen.findByRole("button", { name: /done/i })).toBeTruthy();
    expect(publishListings).toHaveBeenCalledWith("app-1");
    expect(publish).not.toHaveBeenCalled();
    expect(publishAllLocalizations).not.toHaveBeenCalled();
    expectNothingFailed();
  });
});
