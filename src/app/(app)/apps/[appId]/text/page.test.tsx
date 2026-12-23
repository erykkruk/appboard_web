import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";

let search = "";

mock.module("next/navigation", () => ({
  useParams: () => ({ appId: "app-1" }),
  usePathname: () => "/apps/app-1/text",
  useRouter: () => ({ push: () => {}, replace: () => {} }),
  useSearchParams: () => new URLSearchParams(search),
}));

const { default: TextPage } = await import("./page");

type Row = Record<string, string | boolean | null>;

let rows: Row[];
let puts: { body: Row; path: string }[];
/** Set to keep a save waiting. */
let putAnswer: Promise<void> | null;
let originalFetch: typeof fetch;

const json = (body: unknown) => new Response(JSON.stringify(body));
const texts = (language: string, title: string) => ({
  keywords: "travel,trip",
  language,
  shortDesc: "Plan trips",
  title,
});

beforeEach(() => {
  search = "";
  puts = [];
  putAnswer = null;
  rows = ["en-US", "pl"].flatMap((language) => [
    { ...texts(language, `Trips ${language}`), id: `r-${language}`, source: "remote" },
    { ...texts(language, `Trips ${language}`), id: `d-${language}`, isDirty: true, source: "draft" },
  ]);
  originalFetch = globalThis.fetch;
  globalThis.fetch = (async (path: string, init?: RequestInit) => {
    if (init?.method === "PUT") {
      const body = JSON.parse(String(init.body));
      puts.push({ body, path });
      await putAnswer;
      const language = path.split("/").pop();
      if (!rows.some((row) => row.source === "draft" && row.language === language)) {
        rows.push({ id: `d-${language}`, isDirty: true, language: String(language), source: "draft" });
      }
      rows = rows.map((row) =>
        row.source === "draft" && row.language === language ? { ...row, ...body } : row,
      );
      // The server drops a new language when its last text is cleared.
      if (Object.values(body).includes("")) {
        rows = rows.filter(
          (row) =>
            row.title ||
            row.shortDesc ||
            rows.some((r) => r.source === "remote" && r.language === row.language),
        );
      }
      return json({ listing: body });
    }
    if (path === "/api/apps/app-1") {
      return json({ app: { id: "app-1", name: "Trips", platform: "ios", store: null } });
    }
    return json({ listings: rows });
  }) as typeof fetch;
});

afterEach(() => {
  toast.dismiss();
  cleanup();
  globalThis.fetch = originalFetch;
});

// The time the app keeps an answer: see providers.tsx.
const newClient = () =>
  new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } });

function renderPage(client = newClient()) {
  render(
    <QueryClientProvider client={client}>
      <TextPage />
    </QueryClientProvider>,
  );
  return { client, user: userEvent.setup() };
}

const saved = () => waitFor(() => expect(puts.length).toBeGreaterThan(0), { timeout: 3000 });

describe("text editor", () => {
  test("opens the language of the link", async () => {
    search = "language=pl";
    renderPage();
    expect(await screen.findByLabelText("Name")).toHaveValue("Trips pl");
  });

  test("a language the app does not have opens the default one", async () => {
    search = "language=xx";
    renderPage();
    expect(await screen.findByLabelText("Name")).toHaveValue("Trips en-US");
  });

  test("stays in its language when an assistant adds one before it", async () => {
    const { client } = renderPage();
    await screen.findByLabelText("Name");
    rows.push({ ...texts("da", "Rejser"), id: "d-da", isDirty: true, source: "draft" });
    await client.invalidateQueries();
    expect(await screen.findByRole("button", { name: /^da/ })).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveValue("Trips en-US");
  });

  test("a new language stays open when its last text is cleared", async () => {
    const { user } = renderPage();
    await user.type(await screen.findByPlaceholderText("add: de-DE"), "sv{Enter}");
    await waitFor(() =>
      expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe(""),
    );
    puts = [];
    await user.type(screen.getByLabelText("Name"), "Resor");
    await saved();
    await user.clear(screen.getByLabelText("Name"));
    await waitFor(
      () => expect(screen.queryAllByRole("button", { name: /^sv/ }).length).toBe(0),
      { timeout: 3000 },
    );

    puts = [];
    await user.type(screen.getByLabelText("Name"), "Smart resa");
    await saved();
    expect(puts).toEqual([
      { body: { title: "Smart resa" }, path: "/api/apps/app-1/listings/sv" },
    ]);
  }, 10_000);

  test("saves only what was typed, so a newer draft of another field stays", async () => {
    const { user } = renderPage();
    const keywords = await screen.findByLabelText("Keyword field");
    rows[1].shortDesc = "Written by an assistant meanwhile";
    await user.type(keywords, ",hotel");
    await saved();

    expect(puts).toEqual([
      {
        body: { keywords: "travel,trip,hotel" },
        path: "/api/apps/app-1/listings/en-US",
      },
    ]);
    expect(rows[1].shortDesc).toBe("Written by an assistant meanwhile");
  });

  test("a text that is typed back is saved as well, and one can be emptied", async () => {
    const { user } = renderPage();
    const subtitle = await screen.findByLabelText("Subtitle");
    await user.clear(subtitle);
    await saved();
    puts = [];
    await user.type(subtitle, "Plan trips");
    await saved();
    expect(puts.at(-1)?.body).toEqual({ shortDesc: "Plan trips" });
    expect(rows[1].shortDesc).toBe("Plan trips");
  });

  test("a text whose slow save failed goes out with the next one", async () => {
    let fail = () => {};
    putAnswer = new Promise((_, reject) => {
      fail = () => reject(new Error("The connection broke"));
    });
    const { user } = renderPage();
    await user.type(await screen.findByLabelText("Name"), "!");
    await saved();
    await user.type(screen.getByLabelText("Subtitle"), " now");
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(puts).toHaveLength(1);
    putAnswer = null;
    fail();
    await waitFor(() => expect(puts).toHaveLength(2));
    expect(puts[1].body).toEqual({ shortDesc: "Plan trips now", title: "Trips en-US!" });
  });

  test("leaving at once saves the last words", async () => {
    const { user } = renderPage();
    await user.type(await screen.findByLabelText("Subtitle"), " now");
    cleanup();
    await saved();
    expect(puts.map((p) => p.body)).toEqual([{ shortDesc: "Plan trips now" }]);
  });

  test("leaving without a change saves nothing", async () => {
    renderPage();
    await screen.findByLabelText("Subtitle");
    cleanup();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(puts).toEqual([]);
  });

  test("coming back shows the draft of now, not the one from before", async () => {
    const { client } = renderPage();
    await screen.findByLabelText("Subtitle");
    cleanup();
    rows[1].shortDesc = "Thrown out on Publish";
    renderPage(client);
    expect(await screen.findByLabelText("Subtitle")).toHaveValue("Thrown out on Publish");
  });
});
