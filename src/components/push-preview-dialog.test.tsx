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
import { toast } from "sonner";

import { api } from "@/lib/api";
import type { PublishReportItem, PushPreview } from "@/lib/types";

import { PushPreviewDialog } from "./push-preview-dialog";

const change = (language: string, field: string) => ({
  diffs: [{ field, newValue: `new ${field}`, oldValue: null, source: "listing" as const }],
  fields: [field],
  language,
});

const PREVIEW: PushPreview = {
  ageRating: { configured: false },
  assets: { added: 0, count: 0, removed: 0 },
  categories: null,
  isIos: true,
  listings: {
    changes: [change("en-US", "title"), change("pl", "title")],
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

function stubApi(
  report: PublishReportItem[],
  { errors = [], preview = PREVIEW }: { errors?: string[]; preview?: PushPreview } = {},
) {
  const publish = spyOn(api.publishing, "publish").mockResolvedValue({
    assets: { published: 0 },
    listings: { published: 0 },
    report,
    versionLocalizations: { errors, published: 0 },
  });
  const publishListings = spyOn(api.listings, "publish").mockResolvedValue({
    published: 2,
  });
  spies.push(
    publish,
    publishListings,
    spyOn(api.publishing, "pushPreview").mockResolvedValue(preview),
  );
  return { publish, publishListings };
}

function open(isIos: boolean, onComplete = () => {}, onOpenChange = () => {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const dialog = (isOpen: boolean) => (
    <QueryClientProvider client={client}>
      <PushPreviewDialog
        appId="app-1"
        isIos={isIos}
        onComplete={onComplete}
        onOpenChange={onOpenChange}
        open={isOpen}
      />
    </QueryClientProvider>
  );
  const { rerender } = render(dialog(true));
  return { setOpen: (isOpen: boolean) => rerender(dialog(isOpen)) };
}

const pushAllButton = () => screen.getByRole("button", { name: /push all/i });

/** What the backend answers after somebody saved a German text. */
function saveGermanText() {
  spies.push(
    spyOn(api.publishing, "pushPreview").mockResolvedValue({
      ...PREVIEW,
      categories: { primaryCategory: "TRAVEL", secondaryCategory: null },
      listings: {
        changes: [
          ...PREVIEW.listings.changes,
          {
            diffs: [
              { field: "title", newValue: "Reisen", oldValue: "Trips", source: "listing" },
            ],
            fields: ["title"],
            language: "de-DE",
          },
        ],
        count: 3,
      },
    }),
  );
}

async function openAndPush(isIos: boolean, onComplete = () => {}) {
  open(isIos, onComplete);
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
    const { publish } = stubApi([
      { kind: "listing", ref: "en-US", status: "published" },
      { kind: "localization", ref: "pl", status: "published" },
    ]);

    await openAndPush(true);

    expect(await screen.findByRole("button", { name: /done/i })).toBeTruthy();
    expect(publish.mock.calls).toEqual([["app-1", { skipLeftovers: true }]]);
    expectNothingFailed();
  });

  test("sends nothing that was saved after the dialog was opened, before it was read", async () => {
    const { publish } = stubApi([]);
    const publishCategories = spyOn(api.listings, "publishCategories").mockResolvedValue({});
    spies.push(publishCategories);
    open(true);
    await screen.findByText("pl");
    saveGermanText();

    fireEvent.click(pushAllButton());

    expect(
      await screen.findByText(
        "There are new changes: de-DE. Read them, then try again.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("de-DE")).toBeInTheDocument();
    expect(publish).not.toHaveBeenCalled();
    expect(publishCategories).not.toHaveBeenCalled();

    await new Promise((resolve) => setTimeout(resolve, 1050));
    fireEvent.click(pushAllButton());
    await screen.findByRole("button", { name: /done/i });
    expect(publish).toHaveBeenCalledTimes(1);
    expect(publishCategories).toHaveBeenCalledTimes(1);
    expectNothingFailed();
  });

  test("a list that changed while the dialog was closed needs no message", async () => {
    const info = spyOn(toast, "info");
    spies.push(info);
    stubApi([]);
    const { setOpen } = open(true);
    await screen.findByText("pl");
    setOpen(false);
    saveGermanText();
    setOpen(true);

    expect(await screen.findByText("de-DE")).toBeInTheDocument();
    expect(info).not.toHaveBeenCalled();
  });

  test("shows the texts of both editors", async () => {
    const change = { newValue: "New text", oldValue: "Old text" };
    stubApi([], {
      preview: {
        ...PREVIEW,
        listings: {
          changes: [
            {
              diffs: [{ ...change, field: "title", source: "listing" }],
              fields: ["title"],
              language: "en-US",
            },
            {
              diffs: [{ ...change, field: "whatsNew", source: "version" }],
              fields: ["whatsNew"],
              language: "pl",
            },
          ],
          count: 2,
        },
      },
    });
    open(true);
    fireEvent.click(await screen.findByRole("button", { name: "Show details" }));

    expect(screen.getAllByText("1 field")).toHaveLength(2);
    expect(screen.getAllByText("Old").length + screen.getAllByText("New").length).toBe(4);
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
      { errors: ["pl: title/subtitle: taken"] },
    );

    await openAndPush(true);

    expect(await refusals()).toBe(
      "en-US: name: taken\nfr-FR: not published\npl: title/subtitle: taken",
    );
  });

  test("shows a refused version editor text that the report leaves out", async () => {
    stubApi([], { errors: ["de-DE: this version cannot be edited"] });

    await openAndPush(true);

    expect(await refusals()).toBe("de-DE: this version cannot be edited");
  });

  test("shows that the publish itself failed", async () => {
    const { publish } = stubApi([]);
    publish.mockRejectedValue(new Error("Failed to fetch"));

    await openAndPush(true);

    expect(await refusals()).toBe("Failed to fetch");
  });

  test("says that older texts are left to the Publish page", async () => {
    const [english, polish] = PREVIEW.listings.changes;
    stubApi([], {
      preview: {
        ...PREVIEW,
        listings: { changes: [{ ...english, isLeftover: true }, polish], count: 2 },
      },
    });
    open(true);

    expect(await screen.findByText(/older texts are still waiting for en-US/i)).toBeInTheDocument();
    expect(screen.queryByText("en-US")).toBeNull();
    expect(screen.getByText("pl")).toBeInTheDocument();
  });

  test("shows a new text without the older one of the same language", async () => {
    const changes = [
      change("en-US", "title"),
      { ...change("en-US", "fullDesc"), isLeftover: true },
    ];
    stubApi([], { preview: { ...PREVIEW, listings: { changes, count: 2 } } });
    open(true);

    fireEvent.click(await screen.findByRole("button", { name: /show details/i }));

    expect(await screen.findByText("new title")).toBeInTheDocument();
    expect(screen.queryByText("new fullDesc")).toBeNull();
  });

  test("sends nothing through a server that would send the older texts too", async () => {
    const changes = PREVIEW.listings.changes.map(({ fields, language }) => ({ fields, language }));
    const { publish } = stubApi([], {
      preview: { ...PREVIEW, listings: { changes, count: 2 } },
    });

    await openAndPush(true);

    expect(await refusals()).toMatch(/server is being updated/i);
    expect(publish).not.toHaveBeenCalled();
  });

  test("does not call the store up to date when the changes did not load", async () => {
    stubApi([]);
    const load = spyOn(api.publishing, "pushPreview").mockRejectedValue(new Error("HTTP 500"));
    spies.push(load);
    open(true);

    const retry = await screen.findByRole("button", { name: /try again/i });
    expect(screen.queryByText(/up to date/i)).toBeNull();
    load.mockResolvedValue(PREVIEW);
    fireEvent.click(retry);

    expect(await screen.findByText("pl")).toBeInTheDocument();
  });

  test("does not call the store up to date from an earlier answer", async () => {
    stubApi([], {
      preview: { ...PREVIEW, listings: { changes: [], count: 0 } },
    });
    const { setOpen } = open(true);
    await screen.findByText(/up to date/i);
    setOpen(false);

    spies.push(
      spyOn(api.publishing, "pushPreview").mockRejectedValue(new Error("offline")),
    );
    setOpen(true);

    expect(await screen.findByRole("button", { name: /try again/i })).toBeInTheDocument();
    expect(screen.queryByText(/up to date/i)).toBeNull();
  });

  test("does not call the store up to date while older texts wait", async () => {
    const changes = PREVIEW.listings.changes.map((c) => ({ ...c, isLeftover: true }));
    stubApi([], { preview: { ...PREVIEW, listings: { changes, count: 2 } } });
    let isOpen = true;
    open(true, undefined, () => {
      isOpen = false;
    });

    const link = await screen.findByRole("link", { name: /publish page/i });
    expect(screen.queryByText(/up to date/i)).toBeNull();
    expect(screen.getByRole("button", { name: /push all/i })).toBeDisabled();
    expect(link).toHaveAttribute("href", "/apps/app-1/publish");
    fireEvent.click(link);
    expect(isOpen).toBe(false);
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
    stubApi([], { errors: ["pl: taken"] });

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
    const { publish, publishListings } = stubApi([]);

    await openAndPush(false);

    expect(await screen.findByRole("button", { name: /done/i })).toBeTruthy();
    expect(publishListings).toHaveBeenCalledWith("app-1");
    expect(publish).not.toHaveBeenCalled();
    expectNothingFailed();
  });
});
