import { expect, test } from "@playwright/test";
import { registerAndVerifyHost } from "./helpers/auth";

// A fresh host with one event and two listed websites (the free plan limit).
let hostId = "";
let hostCookie = "";
const eventSlug = "diagnostic";
const eventTitle = "Diagnostic Widget";
// The widget is loaded from a public https origin, as on a real website. Requests to it are
// forwarded to the local test server from the test runner, so the browser's local-network
// protection does not block a public page from loading a localhost script.
const appOrigin = "https://meet.naiimbsili.com";
const localOrigin = "http://localhost:3000";

function sitePage(widgetAttrs: string, extraBody = "") {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Site</title></head><body>
    <h1>Website</h1>${extraBody}
    <script src="${appOrigin}/embed/booking.js" data-host="${hostId}" data-event="${eventSlug}" ${widgetAttrs} defer></script>
  </body></html>`;
}

test.describe.serial("Website booking widget", () => {
  test.beforeAll(async ({ browser, request }) => {
    const page = await browser.newPage();
    const host = await registerAndVerifyHost(page, request, "Widget Host");
    hostId = host.userId;
    hostCookie = host.cookie;
    const created = await page.request.post("/api/schedule/event-types", {
      data: { title: eventTitle, slug: eventSlug, durationMinutes: 30, bufferBeforeMin: 0, bufferAfterMin: 0 },
    });
    expect(created.ok()).toBeTruthy();
    for (const website of ["naiimbsili.com", "https://any-client-site.example/"]) {
      const res = await page.request.post("/api/widget/sites", { data: { website } });
      expect(res.status()).toBe(201);
    }
    await page.close();
  });

  test.beforeEach(async ({ page }) => {
    await page.route(`${appOrigin}/**`, async (route) => {
      const url = route.request().url().replace(appOrigin, localOrigin);
      // Keep the browser's Referer, and add the Sec-Fetch-* headers a real browser sends for an
      // iframe document (Chromium adds them after request interception, so they are missing here).
      const req = route.request();
      const headers = await req.allHeaders();
      if (req.isNavigationRequest() && req.frame() !== page.mainFrame()) {
        headers["sec-fetch-dest"] = "iframe";
        headers["sec-fetch-site"] = "cross-site";
      }
      const response = await route.fetch({ url, headers });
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
    await expect(booking.locator("h1")).toContainText(eventTitle);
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
    await expect(page.frameLocator("#slot iframe").locator("h1")).toContainText(eventTitle);
  });

  test("any https website can show the widget, plain http websites cannot", async ({ page, request }) => {
    const response = await request.get(`/book/${hostId}/${eventSlug}`);
    expect(response.headers()["content-security-policy"]).toBe("frame-ancestors 'self' https: http://localhost:* http://127.0.0.1:*");

    await page.route("https://any-client-site.example/", (route) =>
      route.fulfill({ contentType: "text/html", body: sitePage(`data-mode="inline" data-lang="en"`) }),
    );
    await page.goto("https://any-client-site.example/");
    await expect(page.frameLocator("iframe").locator("h1")).toContainText(eventTitle);

    await page.route("http://plain-http-site.example/", (route) =>
      route.fulfill({ contentType: "text/html", body: sitePage(`data-mode="inline"`) }),
    );
    await page.goto("http://plain-http-site.example/");
    await expect(page.locator("iframe")).toHaveCount(1);
    await page.waitForTimeout(1500);
    const frame = page.frames().find((f) => f.url().includes("/book/"));
    const hasBookingContent = frame ? await frame.locator("h1").count().catch(() => 0) : 0;
    expect(hasBookingContent).toBe(0);
  });

  test("widget follows the website language live, including Arabic right to left", async ({ page }) => {
    await page.route("https://naiimbsili.com/lang", (route) =>
      route.fulfill({ contentType: "text/html", body: sitePage(`data-label-ar="احجز استشارة"`) }),
    );
    await page.goto("https://naiimbsili.com/lang");
    await expect(page.getByRole("button", { name: "Réserver un appel" })).toBeVisible();

    await page.evaluate(() => { document.documentElement.lang = "ar"; });
    const arButton = page.getByRole("button", { name: "احجز استشارة" });
    await expect(arButton).toBeVisible();
    await arButton.click();

    const booking = page.frameLocator("iframe");
    await expect(booking.getByText("المضيف", { exact: true })).toBeVisible();
    await expect(booking.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("button", { name: "إغلاق" })).toBeVisible();

    // The site switches to English while the dialog is open: the booking page follows.
    await page.evaluate(() => { document.documentElement.lang = "en"; });
    await expect(booking.getByText("Meeting Host", { exact: true })).toBeVisible();
    await expect(booking.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.getByRole("dialog", { name: "Book a call" })).toBeVisible();
  });

  test("a forced language ignores the website language", async ({ page }) => {
    await page.route("https://naiimbsili.com/forced", (route) =>
      route.fulfill({ contentType: "text/html", body: sitePage(`data-lang="en"`) }),
    );
    await page.goto("https://naiimbsili.com/forced");
    await page.evaluate(() => { document.documentElement.lang = "ar"; });
    await page.waitForTimeout(300);
    await expect(page.getByRole("button", { name: "Book a call" })).toBeVisible();
  });

  test("an https website that is not on the host's list gets a link instead of the form", async ({ page }) => {
    await page.route("https://not-listed.example/", (route) =>
      route.fulfill({ contentType: "text/html", body: sitePage(`data-mode="inline" data-lang="fr"`) }),
    );
    await page.goto("https://not-listed.example/");
    const frame = page.frameLocator("iframe");
    await expect(frame.locator("#embed-not-allowed")).toBeVisible();
    await expect(frame.getByRole("link", { name: "Ouvrir la page de réservation" })).toHaveAttribute("target", "_blank");
    await expect(frame.locator("h1")).not.toContainText(eventTitle);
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

  test("hosts customize the widget in the dashboard, preview it and copy the code", async ({ page, request }) => {
    await registerAndVerifyHost(page, request, "Widget Builder Host");
    const created = await page.request.post("/api/schedule/event-types", {
      data: { title: "Diagnostic", slug: "diagnostic", durationMinutes: 30, bufferBeforeMin: 0, bufferAfterMin: 0 },
    });
    expect(created.ok()).toBeTruthy();

    await page.goto("/dashboard/widget");
    await expect(page.getByRole("heading", { name: /Website widget|Widget site web/ })).toBeVisible();
    const code = page.locator("#widget-code");
    // Wait until the form is interactive: choosing the event updates the code.
    await expect(async () => {
      await page.selectOption("#widget-event", "diagnostic");
      await expect(code).toContainText('data-event="diagnostic"', { timeout: 1000 });
    }).toPass();
    await page.selectOption("#widget-language", "ar");
    await page.selectOption("#widget-position", "bottom-left");
    await page.getByRole("textbox", { name: /\(AR\)/ }).fill("احجز التشخيص");
    await expect(code).toContainText('data-lang="ar"');
    await expect(code).toContainText('data-position="bottom-left"');
    await expect(code).toContainText('data-label-ar="احجز التشخيص"');

    const preview = page.frameLocator("iframe[title*='widget' i], iframe[title*='Aperçu' i]");
    await expect(preview.getByRole("button", { name: "احجز التشخيص" })).toBeVisible();
  });

  test("hosts list their websites: add, edit, remove, free plan limit of 2", async ({ page, request }) => {
    await registerAndVerifyHost(page, request, "Widget Sites Host");
    await page.goto("/dashboard/widget");
    const usage = page.locator("#widget-sites-usage");
    await expect(usage).toContainText("0 / 2");

    const input = page.locator("#widget-site-input");
    // Wait until the page is interactive: typing enables the Add button.
    await expect(async () => {
      await input.fill("https://www.first-site.example/contact");
      await expect(page.locator("#widget-site-add")).toBeEnabled({ timeout: 1000 });
    }).toPass();
    await page.click("#widget-site-add");
    await expect(usage).toContainText("1 / 2");
    await expect(page.locator('[data-site="https://www.first-site.example"]')).toContainText(/Not detected yet|Pas encore détecté/);

    // Same website again (without www) is refused; bad input too.
    await input.fill("first-site.example");
    await page.click("#widget-site-add");
    await expect(page.locator("#widget-sites-error")).toContainText(/already|déjà/);
    await input.fill("http://plain.example");
    await page.click("#widget-site-add");
    await expect(page.locator("#widget-sites-error")).toContainText(/https/);

    await input.fill("second-site.example");
    await page.click("#widget-site-add");
    await expect(usage).toContainText("2 / 2");
    await expect(page.locator("#widget-upgrade")).toBeVisible();
    await expect(page.locator("#widget-site-input")).toHaveCount(0);

    // The API refuses a third website on the free plan.
    const third = await page.request.post("/api/widget/sites", { data: { website: "third.example" } });
    expect(third.status()).toBe(402);

    // Edit, then remove.
    await page.getByRole("button", { name: /Edit https:\/\/second-site.example|Modifier https:\/\/second-site.example/ }).click();
    await page.getByRole("textbox", { name: /^(Website|Site web)$/ }).fill("renamed-site.example");
    await page.getByRole("button", { name: /Save|Enregistrer/ }).click();
    await expect(page.locator('[data-site="https://renamed-site.example"]')).toBeVisible();

    await page.getByRole("button", { name: /Remove https:\/\/renamed-site.example|Retirer https:\/\/renamed-site.example/ }).click();
    await page.getByRole("button", { name: /^(Remove|Retirer)$/ }).click();
    await expect(usage).toContainText("1 / 2");
    await expect(page.locator("#widget-site-input")).toBeVisible();

    // Another host cannot touch these websites.
    const list = await page.request.get("/api/widget/sites");
    const { sites } = await list.json();
    const other = await request.delete(`/api/widget/sites/${sites[0].id}`);
    expect(other.status()).toBe(401);
  });

  test("the owner sees which listed website really installed the widget, and refused ones", async ({ request }) => {
    const res = await request.get("/api/widget/sites", { headers: { Cookie: hostCookie } });
    expect(res.ok()).toBeTruthy();
    const data = await res.json();
    const listed = data.sites.find((site: { origin: string }) => site.origin === "https://naiimbsili.com");
    expect(listed.lastSeenAt).not.toBeNull();
    const unused = data.sites.find((site: { origin: string }) => site.origin === "https://any-client-site.example");
    expect(unused).toBeTruthy();
    expect(data.blocked.map((item: { origin: string }) => item.origin)).toContain("https://not-listed.example");
  });
});
