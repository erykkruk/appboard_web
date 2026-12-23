import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast, Toaster } from "sonner";

import type { PublishingOverview } from "@/lib/types";

mock.module("next/navigation", () => ({
  useParams: () => ({ appId: "app-1" }),
  usePathname: () => "/apps/app-1/publish",
  useRouter: () => ({ push: () => {}, replace: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

const { default: PublishPage } = await import("./page");

type Change = PublishingOverview["listings"]["changes"][number];

const STORE = { shortDesc: "Plan trips with friends", title: "Trips" };

/** The drafts of the fake backend, which compares them with STORE. */
let drafts: Record<string, string>;
let withDiffs: boolean;
let versionChange: Change | null;
let putStatus: number;
/** Set to keep a save waiting. */
let putAnswer: Promise<void> | null;
let overviewStatus: number;
let versions: { id: string; isEditable: boolean }[];
let requests: { body?: unknown; method: string; path: string }[];
let originalFetch: typeof fetch;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

function overview() {
  const diffs = Object.entries(STORE)
    .filter(([field, oldValue]) => drafts[field] !== oldValue)
    .map(([field, oldValue]) => ({
      field,
      newValue: drafts[field],
      oldValue,
      source: "listing" as const,
    }));
  const changes: Change[] = [];
  if (diffs.length > 0) {
    changes.push({
      fields: diffs.map((d) => d.field),
      language: "en-US",
      ...(withDiffs && { diffs }),
    });
  }
  if (versionChange) changes.push(versionChange);
  return {
    assets: { added: 0, count: 0, removed: 0 },
    hasPendingChanges: changes.length > 0,
    listings: { changes, count: changes.length },
    version: {
      id: "v-1",
      isEditable: true,
      state: "PREPARE_FOR_SUBMISSION",
      versionString: "2.4.0",
    },
  };
}

beforeEach(() => {
  drafts = { shortDesc: "Itinerary and packing list", title: "Trips: Plan" };
  withDiffs = true;
  versionChange = null;
  putStatus = 200;
  putAnswer = null;
  overviewStatus = 200;
  versions = [{ id: "v-1", isEditable: true }];
  requests = [];
  originalFetch = globalThis.fetch;
  globalThis.fetch = (async (path: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    requests.push({ body, method, path });
    if (path === "/api/apps/app-1") {
      return json({
        app: {
          id: "app-1",
          name: "Trips",
          platform: "ios",
          store: { connectionMode: "api", type: "app_store" },
        },
      });
    }
    if (path.endsWith("/publishing/overview")) return json(overview(), overviewStatus);
    if (method === "POST" && path.endsWith("/publishing/publish")) {
      drafts = { ...STORE };
      return json({
        listings: { published: 1 },
        report: [{ kind: "listing", ref: "en-US", status: "published" }],
      });
    }
    if (path.endsWith("/publishing/versions")) {
      return json({ versions });
    }
    if (method === "PUT" && path === "/api/apps/app-1/listings/en-US") {
      await putAnswer;
      if (putStatus !== 200) {
        return json({ code: "X", data: { info: "The draft was not saved" } }, putStatus);
      }
      drafts = { ...drafts, ...body };
      return json({ listing: drafts });
    }
    return json({ code: "NOT_FOUND" }, 404);
  }) as typeof fetch;
});

afterEach(() => {
  toast.dismiss();
  cleanup();
  globalThis.fetch = originalFetch;
});

const newClient = () =>
  new QueryClient({
    // The time the app keeps an answer: see providers.tsx.
    defaultOptions: { mutations: { retry: false }, queries: { retry: false, staleTime: 30_000 } },
  });

/** A new text counts as read after a second. */
const timeToRead = () => new Promise((resolve) => setTimeout(resolve, 1050));

function renderPage(client = newClient()) {
  render(
    <QueryClientProvider client={client}>
      <PublishPage />
      <Toaster />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

const keepSubtitle = { name: "Keep the store text: Subtitle, en-US" };

describe("publish page of a connected app", () => {
  test("shows the old and the new text and the way to publish them", async () => {
    renderPage();
    expect(
      await screen.findByText("2 changes in 1 language, not in the store yet."),
    ).toBeInTheDocument();
    const texts = screen.getAllByText("New").map((dt) => dt.nextElementSibling?.textContent);
    expect(texts).toEqual(["Trips: Plan", "Itinerary and packing list"]);
    expect(screen.getByRole("button", { name: "Publish to App Store" })).toBeEnabled();
  });

  test("Keep the store text saves the store's text, and the change is gone", async () => {
    const user = renderPage();
    await user.click(await screen.findByRole("button", keepSubtitle));

    expect(await screen.findByText(/^1 change in 1 language/)).toBeInTheDocument();
    expect(screen.queryByText("Subtitle")).toBeNull();
    expect(screen.getByText("Name")).toBeInTheDocument();
    expect(requests.filter((r) => r.method === "PUT")).toEqual([
      {
        body: { shortDesc: "Plan trips with friends" },
        method: "PUT",
        path: "/api/apps/app-1/listings/en-US",
      },
    ]);
    expect(await screen.findByText("Change removed: Subtitle, en-US")).toBeInTheDocument();
  });

  test("Undo brings the dropped text back", async () => {
    const user = renderPage();
    await user.click(await screen.findByRole("button", keepSubtitle));
    // Not `user`: the toast captures the pointer, which happy-dom cannot do.
    fireEvent.click(await screen.findByRole("button", { name: "Undo" }));

    expect(await screen.findByText(/^2 changes in 1 language/)).toBeInTheDocument();
    expect(drafts.shortDesc).toBe("Itinerary and packing list");
  });

  test("a refused save says why and keeps the change", async () => {
    putStatus = 500;
    const user = renderPage();
    await user.click(await screen.findByRole("button", keepSubtitle));

    expect(await screen.findByText("The draft was not saved")).toBeInTheDocument();
    expect(screen.getByText("Subtitle")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", keepSubtitle).hasAttribute("disabled")).toBe(false));
  });

  test("throwing the last change out leaves nothing to publish", async () => {
    drafts = { ...STORE, shortDesc: "Itinerary and packing list" };
    const user = renderPage();
    await user.click(await screen.findByRole("button", keepSubtitle));

    expect(await screen.findByText("No pending listing changes.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "All changes published" })).toBeDisabled();
    expect(await screen.findByText("Change removed: Subtitle, en-US")).toBeInTheDocument();
  });

  test("a change of the version editor leads there", async () => {
    versionChange = {
      diffs: [
        { field: "keywords", newValue: "reise,plan", oldValue: "reise", source: "version" },
      ],
      fields: ["keywords"],
      language: "de-DE",
    };
    renderPage();
    const link = await screen.findByRole("link", { name: "Open the version editor" });
    expect(link).toHaveAttribute("href", "/apps/app-1/versions/v-1?language=de-DE");
    expect(screen.getByText("3 changes in 2 languages, not in the store yet.")).toBeInTheDocument();
  });

  test("Publish sends the texts on the screen", async () => {
    const user = renderPage();
    await user.click(await screen.findByRole("button", { name: "Publish to App Store" }));

    expect(await screen.findByText("Published to the store")).toBeInTheDocument();
    expect(requests.filter((r) => r.method === "POST").map((r) => r.path)).toEqual([
      "/api/apps/app-1/publishing/publish",
    ]);
  });

  test("a text that nobody has read is shown first, not published", async () => {
    const user = renderPage();
    const button = await screen.findByRole("button", { name: "Publish to App Store" });
    drafts.title = "Written by an assistant meanwhile";
    await user.click(button);

    expect(
      await screen.findByText("There are new changes: en-US. Read them, then try again."),
    ).toBeInTheDocument();
    expect(screen.getByText("Written by an assistant meanwhile")).toBeInTheDocument();
    // The second half of a double click is no answer to the message.
    await user.click(button);
    await waitFor(() => expect(button.hasAttribute("disabled")).toBe(false));
    expect(requests.some((r) => r.method === "POST")).toBe(false);

    await timeToRead();
    await user.click(button);
    expect(await screen.findByText("Published to the store")).toBeInTheDocument();
  });

  test("a text that was thrown out and written again stops the publish", async () => {
    const user = renderPage();
    const thrownOut = drafts.shortDesc;
    await user.click(await screen.findByRole("button", keepSubtitle));
    await waitFor(() => expect(screen.queryAllByText("Subtitle").length).toBe(0));
    drafts.shortDesc = thrownOut;
    await user.click(screen.getByRole("button", { name: "Publish to App Store" }));

    expect(
      await screen.findByText("There are new changes: en-US. Read them, then try again."),
    ).toBeInTheDocument();
    expect(requests.some((r) => r.method === "POST")).toBe(false);
  });

  test("an edit from another page is there after coming back", async () => {
    const client = newClient();
    client.setQueryData(["publishing", "app-1", "overview"], {
      ...overview(),
      hasPendingChanges: false,
      listings: { changes: [], count: 0 },
    });
    renderPage(client);
    expect(await screen.findByText("Subtitle")).toBeInTheDocument();
    expect(screen.queryByText(/^There are new changes/)).toBeNull();
  });

  test("a new text that appears while another one is thrown out is announced", async () => {
    let answer = () => {};
    putAnswer = new Promise((resolve) => {
      answer = () => resolve();
    });
    const user = renderPage();
    await user.click(await screen.findByRole("button", keepSubtitle));
    drafts.title = "Written by an assistant meanwhile";
    answer();

    expect(
      await screen.findByText("There are new changes: en-US. Read them first."),
    ).toBeInTheDocument();
    expect(screen.getByText("Written by an assistant meanwhile")).toBeInTheDocument();
  });

  test("coming back to the page announces what was written meanwhile", async () => {
    // As after half a minute somewhere else.
    renderPage(new QueryClient());
    await screen.findByText("Subtitle");
    expect(screen.queryByText("There are new changes: en-US. Read them first.")).toBeNull();
    drafts.title = "Written by an assistant meanwhile";
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    expect(
      await screen.findByText("There are new changes: en-US. Read them first."),
    ).toBeInTheDocument();
  });

  test("Undo stays when its save fails and when a publish is stopped, and goes with a publish", async () => {
    const user = renderPage();
    await user.click(await screen.findByRole("button", keepSubtitle));
    const undo = await screen.findByRole("button", { name: "Undo" });
    await waitFor(() => expect(screen.queryAllByText("Subtitle").length).toBe(0));

    putStatus = 500;
    fireEvent.click(undo);
    expect(await screen.findByText("The draft was not saved")).toBeInTheDocument();
    expect(undo.closest("[data-sonner-toast]")).toHaveAttribute("data-removed", "false");

    putStatus = 200;
    drafts.title = "Written by an assistant meanwhile";
    const button = screen.getByRole("button", { name: "Publish to App Store" });
    await waitFor(() => expect(button.hasAttribute("disabled")).toBe(false));
    await user.click(button);
    await screen.findByText("There are new changes: en-US. Read them, then try again.");
    expect(undo.closest("[data-sonner-toast]")).toHaveAttribute("data-removed", "false");

    await timeToRead();
    await user.click(button);
    await screen.findByText("Published to the store");
    await waitFor(() => expect(screen.queryAllByText("Undo").length).toBe(0));
  });

  test("a list that was published elsewhere is not published again", async () => {
    const user = renderPage();
    const button = await screen.findByRole("button", { name: "Publish to App Store" });
    drafts = { ...STORE };
    await user.click(button);
    expect(await screen.findByText("There are no changes left.")).toBeInTheDocument();
    expect(requests.some((r) => r.method === "POST")).toBe(false);
  });

  test("nothing is published while a text is being thrown out", async () => {
    let answer = () => {};
    putAnswer = new Promise((resolve) => {
      answer = () => resolve();
    });
    const user = renderPage();
    await user.click(await screen.findByRole("button", keepSubtitle));
    const button = screen.getByRole("button", { name: "Publish to App Store" });
    expect(button).toBeDisabled();
    answer();
    await waitFor(() => expect(button.hasAttribute("disabled")).toBe(false));
  });

  test("a reload that fails keeps the list on the screen", async () => {
    const user = renderPage();
    const button = await screen.findByRole("button", { name: "Publish to App Store" });
    overviewStatus = 500;
    await user.click(button);

    expect(
      await screen.findByText("Could not check for new changes. Try again."),
    ).toBeInTheDocument();
    expect(screen.getByText("Subtitle")).toBeInTheDocument();
    expect(requests.some((r) => r.method === "POST")).toBe(false);
  });

  test("does not call the texts published from the answer of an earlier visit", async () => {
    const texts = drafts;
    drafts = { ...STORE };
    const client = newClient();
    renderPage(client);
    await screen.findByRole("button", { name: "All changes published" });
    cleanup();

    drafts = texts;
    overviewStatus = 500;
    const user = renderPage(client);
    const again = await screen.findByRole("button", { name: "Try again" });
    expect(screen.queryByText("All changes published")).toBeNull();
    overviewStatus = 200;
    await user.click(again);
    expect(await screen.findByText(/^2 changes in 1 language/)).toBeInTheDocument();
  });

  test("a page that could not load can be tried again", async () => {
    overviewStatus = 500;
    const user = renderPage();
    const again = await screen.findByRole("button", { name: "Try again" });
    overviewStatus = 200;
    await user.click(again);
    expect(await screen.findByText(/^2 changes in 1 language/)).toBeInTheDocument();
  });

  test("the version that can still change is the one to edit", async () => {
    versions = [
      { id: "v-old", isEditable: false },
      { id: "v-1", isEditable: true },
    ];
    versionChange = {
      diffs: [{ field: "keywords", newValue: "reise", oldValue: "", source: "version" }],
      fields: ["keywords"],
      language: "de-DE",
    };
    renderPage();
    expect(await screen.findByRole("link", { name: "Open the version editor" })).toHaveAttribute(
      "href",
      "/apps/app-1/versions/v-1?language=de-DE",
    );
  });

  test("a language the app does not have says that it cannot be published", async () => {
    versionChange = {
      diffs: [{ field: "title", newValue: "Voyages", oldValue: null, source: "listing" }],
      fields: ["title"],
      isNewLanguage: true,
      language: "fr-FR",
    };
    renderPage();
    expect(
      await screen.findByText(/does not have this language in App Store Connect yet/),
    ).toBeInTheDocument();
  });

  test("an older backend without the texts: the names of the fields", async () => {
    withDiffs = false;
    renderPage();
    expect(await screen.findByText("shortDesc, title")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Keep the store text/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Publish to App Store" })).toBeEnabled();
  });
});
