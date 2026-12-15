import { expect, test } from "@playwright/test";

const seedHostId = "host_default_01";
const eventSlug = "30min";
// The widget is loaded from a public https origin, as on a real website. Requests to it are
// forwarded to the local test server from the test runner, so the browser's local-network
// protection does not block a public page from loading a localhost script.
const appOrigin = "https://meet.naiimbsili.com";
const localOrigin = "http://localhost:3000";

function sitePage(widgetAttrs: string, extraBody = "") {
  return `<!doctype html><html lang="fr"><head><title>Site</title></head><body>
    <h1>Website</h1>${extraBody}
    <script src="${appOrigin}/embed/booking.js" data-host="${seedHostId}" data-event="${eventSlug}" ${widgetAttrs} defer></script>
  </body></html>`;
}

test.describe("Website booking widget", () => {
  test.beforeEach(async ({ page }) => {
    await page.route(`${appOrigin}/**`, async (route) => {
      const url = route.request().url().replace(appOrigin, localOrigin);
      const response = await route.fetch({ url });
      await route.fulfill({ response });
    });
  });

  test("floating button opens the booking page in an accessible dialog on an allowed website", async ({ page }) => {
    await page.route("https://naiimbsili.com/widget-test", (route) =>
      route.fulfill({ contentType: "text/html", body: sitePage("", `<button data-mhaf-booking-open id="own-cta">Prendre RDV</button>`) }),
    );
    await page.goto("https://naiimbsili.com/widget-test");

    const launcher = page.getByRole("button", { name: "Réserver un appel" });
    await expect(launcher).toBeVisible();
    await launcher.click();

    const dialog = page.getByRole("dialog", { name: "Réserver un appel" });
    await expect(dialog).toBeVisible();
    await expect(page.getByRole("button", { name: "Fermer" })).toBeFocused();

    const booking = page.frameLocator("iframe[title='Réserver un appel']");
    await expect(booking.locator("h1")).toContainText("30 Min Architecture Sync");
    // The app's own header is hidden inside the widget.
    await expect(booking.locator("header")).toBeHidden();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(launcher).toBeFocused();

    // The site's own buttons can open the same dialog.
    await page.click("#own-cta");
    await expect(dialog).toBeVisible();
  });

  test("inline mode renders the booking page inside the given element", async ({ page }) => {
    await page.route("https://www.naiimbsili.com/contact", (route) =>
      route.fulfill({ contentType: "text/html", body: sitePage(`data-mode="inline" data-target="#slot" data-lang="en"`, `<div id="slot"></div>`) }),
    );
    await page.goto("https://www.naiimbsili.com/contact");
    const frame = page.locator("#slot iframe");
    await expect(frame).toHaveAttribute("title", "Book a call");
    await expect(page.frameLocator("#slot iframe").locator("h1")).toContainText("30 Min Architecture Sync");
  });

  test("websites that are not allowed cannot frame the booking page", async ({ page, request }) => {
    const response = await request.get(`/book/${seedHostId}/${eventSlug}`);
    expect(response.headers()["content-security-policy"]).toContain("frame-ancestors 'self' https://naiimbsili.com https://www.naiimbsili.com");

    await page.route("https://not-allowed.example/", (route) =>
      route.fulfill({ contentType: "text/html", body: sitePage(`data-mode="inline"`) }),
    );
    await page.goto("https://not-allowed.example/");
    await expect(page.locator("iframe")).toHaveCount(1);
    await page.waitForTimeout(1500);
    const frame = page.frames().find((f) => f.url().includes("/book/"));
    const hasBookingContent = frame ? await frame.locator("h1").count().catch(() => 0) : 0;
    expect(hasBookingContent).toBe(0);
  });

  test("invalid slugs never create a widget", async ({ page }) => {
    await page.route("https://naiimbsili.com/bad", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: `<!doctype html><html><body><script src="${appOrigin}/embed/booking.js" data-host="../api" data-event="x" defer></script></body></html>`,
      }),
    );
    await page.goto("https://naiimbsili.com/bad");
    await page.waitForTimeout(500);
    await expect(page.locator("[data-mhaf-booking-widget]")).toHaveCount(0);
  });
});
