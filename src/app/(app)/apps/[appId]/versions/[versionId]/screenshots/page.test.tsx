import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";

import { TooltipProvider } from "@/components/ui/tooltip";

mock.module("next/navigation", () => ({
  useParams: () => ({ appId: "ios-1", versionId: "ver-1" }),
  usePathname: () => "/apps/ios-1/versions/ver-1/screenshots",
  useRouter: () => ({ push: () => {}, replace: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

const { default: ScreenshotsPage } = await import("./page");

const DUO = "APP_IPHONE_DUO";
const LIST = "/api/apps/ios-1/publishing/versions/ver-1/screenshots";

const shot = (id: string, language = "de-DE") => ({
  deviceType: "iPhone Duo",
  displayType: DUO,
  externalId: id,
  height: 2034,
  language,
  screenshotSetId: `duo-set-${language}`,
  url: "",
  width: 1398,
});

type Answer = Response | Promise<Response>;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json" },
    status,
  });

let answers: Record<string, () => Answer> = {};
let requests: string[] = [];
let copyBody: unknown;
let client: QueryClient;
let originalFetch: typeof fetch;
const errorToast = spyOn(toast, "error");
const infoToast = spyOn(toast, "info");
const successToast = spyOn(toast, "success");

beforeEach(() => {
  requests = [];
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  answers = {
    "GET /api/apps/ios-1": () =>
      json({
        app: { id: "ios-1", name: "Trips", platform: "ios", rawData: {}, store: {} },
      }),
    "GET /api/apps/ios-1/publishing/versions/ver-1": () =>
      json({
        localizations: [{ language: "de-DE" }, { language: "pl" }],
        state: "PREPARE_FOR_SUBMISSION",
        versionString: "1.0",
      }),
  };
  originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const key = `${init?.method ?? "GET"} ${url.pathname}`;
    requests.push(key);
    if (url.pathname.endsWith("/copy")) copyBody = JSON.parse(String(init?.body));
    const answer = answers[key];
    return answer ? answer() : json({});
  }) as typeof fetch;
});

afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
  for (const spy of [errorToast, infoToast, successToast]) spy.mockClear();
});

async function openDuo() {
  render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <ScreenshotsPage />
      </TooltipProvider>
    </QueryClientProvider>,
  );
  await userEvent.click(await screen.findByRole("tab", { name: "iPhone Duo" }));
}

describe("iPhone Duo screenshots", () => {
  test("shows the shared set and one editor per display", async () => {
    answers[`GET ${LIST}`] = () => json({ screenshots: [shot("a")] });
    await openDuo();
    expect(screen.getByText("1 of 10 Screenshots")).toBeTruthy();
    expect(screen.getByText(/iPhone Duo \(outer\) graphics/)).toBeTruthy();
    expect(screen.getByText(/iPhone Duo \(inner\) graphics/)).toBeTruthy();
  });

  test("offers no upload and no Delete All while the list is unknown", async () => {
    answers[`GET ${LIST}`] = () =>
      json({
        screenshots: [shot("a")],
        unavailableDisplayTypes: [DUO],
        unavailableReasons: { [DUO]: "Not offered for this account" },
      });
    await openDuo();
    expect(screen.getByText("Number of screenshots unknown")).toBeTruthy();
    expect(screen.getByText("Not offered for this account")).toBeTruthy();
    expect(screen.queryAllByRole("button", { name: "Delete All" }).length).toBe(0);
    const isDisabled = (name: string) =>
      screen.getByRole("button", { name }).hasAttribute("disabled");
    expect(isDisabled("Choose File")).toBe(true);
    expect(isDisabled("Upload Panorama")).toBe(true);
    expect(isDisabled("Try again")).toBe(false);
  });

  test("does not call a failed list an empty one", async () => {
    answers[`GET ${LIST}`] = () => json({ code: "STORE_API_ERROR" }, 502);
    await openDuo();
    expect(screen.getByText("Number of screenshots unknown")).toBeTruthy();

    // Slow enough for the page to show its loading state in between.
    answers[`GET ${LIST}`] = () =>
      new Promise((done) => {
        setTimeout(() => done(json({ screenshots: [shot("a")] })), 50);
      });
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("1 of 10 Screenshots")).toBeTruthy();
    const tab = screen.getByRole("tab", { name: "iPhone Duo" });
    expect(tab.getAttribute("aria-selected")).toBe("true");
  });

  test("names a refused Delete All and reads the list again", async () => {
    answers[`GET ${LIST}`] = () => json({ screenshots: [shot("a"), shot("b")] });
    answers["DELETE /api/apps/ios-1/publishing/screenshot-sets/duo-set-de-DE"] =
      () => json({ code: "X", data: { info: "Apple said no" } }, 500);
    await openDuo();
    const before = requests.filter((r) => r === `GET ${LIST}`).length;
    await userEvent.click(screen.getByRole("button", { name: "Delete All" }));
    await waitFor(() => expect(errorToast).toHaveBeenCalledTimes(1));
    expect(String(errorToast.mock.calls[0][0])).toContain("Apple said no");
    await waitFor(() =>
      expect(requests.filter((r) => r === `GET ${LIST}`).length).toBe(before + 1),
    );
  });

  test.each([
    [
      { copied: 0, results: [{ error: "Apple said no" }] },
      "error",
      "Failed to copy from pl: Apple said no",
    ],
    [
      { copied: 7, results: [{ error: "Apple said no" }] },
      "error",
      "Copied 7 screenshot(s) from pl. Not copied: Apple said no",
    ],
    [{ copied: 0, results: [{}] }, "info", "No screenshots were copied from pl"],
    [{ copied: 2, results: [{}] }, "success", "Copied 2 screenshot(s) from pl"],
  ] as const)("reports the copy result %j as %s", async (answer, kind, text) => {
    answers[`GET ${LIST}`] = () => json({ screenshots: [shot("a", "pl")] });
    answers["POST /api/apps/ios-1/publishing/screenshots/copy"] = () => json(answer);
    await openDuo();
    await userEvent.click(screen.getByRole("button", { name: "Copy from Language" }));
    await userEvent.click(await screen.findByRole("button", { name: "pl" }));
    const spies = { error: errorToast, info: infoToast, success: successToast };
    await waitFor(() => expect(spies[kind]).toHaveBeenCalledTimes(1));
    expect(String(spies[kind].mock.calls[0][0])).toStartWith(text);
    const all = Object.values(spies).reduce((n, s) => n + s.mock.calls.length, 0);
    expect(all).toBe(1);
    expect(copyBody).toMatchObject({ displayType: DUO, sourceLanguage: "pl" });
  });

  test("uploads one file at a time, in the picked order", async () => {
    answers[`GET ${LIST}`] = () => json({ screenshots: [] });
    const upload = "POST /api/apps/ios-1/publishing/screenshots/upload";
    const release: (() => void)[] = [];
    answers[upload] = () =>
      new Promise((done) => {
        release.push(() => done(json({ screenshotId: "x", uploaded: true })));
      });
    await openDuo();
    await userEvent.click(screen.getByRole("button", { name: "Choose File" }));
    const input = document.querySelector("input[type=file][multiple]");
    await userEvent.upload(input as HTMLInputElement, [
      new File(["1"], "one.png", { type: "image/png" }),
      new File(["2"], "two.png", { type: "image/png" }),
    ]);
    for (let i = 0; i < 2; i++) {
      const image = document.querySelector("[role=dialog] img") as HTMLElement;
      Object.defineProperties(image, {
        naturalHeight: { configurable: true, value: 2034 },
        naturalWidth: { configurable: true, value: 1398 },
      });
      fireEvent.load(image);
      await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    }
    const sent = () => requests.filter((r) => r === upload).length;
    await waitFor(() => expect(sent()).toBe(1));
    await new Promise((done) => setTimeout(done, 50));
    expect(sent()).toBe(1);
    const warns = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(warns()).toBe(true);

    // The queue goes on when the page is left and opened again.
    cleanup();
    await openDuo();
    expect(screen.getByRole("button", { name: "Uploading (2)..." })).toBeTruthy();
    release[0]();
    await waitFor(() => expect(sent()).toBe(2));
    release[1]();
    await waitFor(() => expect(warns()).toBe(false));
  });
});
