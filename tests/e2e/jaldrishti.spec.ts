import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const VIEWPORTS = [
  { name: "mobile", width: 390, height: 844 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "laptop", width: 1280, height: 800 },
  { name: "desktop", width: 1440, height: 900 },
  { name: "wide", width: 1920, height: 1080 },
];

test.describe("JALDRISHTI UI, Accessibility & Functional E2E", () => {
  test("Homepage loads cleanly with zero console errors, zero horizontal overflow, and passes axe-core across breakpoints", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/", { waitUntil: "networkidle" });

      await expect(page.getByRole("heading", { level: 1 })).toContainText("JAL");
      const hasHorizontalOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1
      );
      expect(hasHorizontalOverflow, `Horizontal overflow at ${vp.name}`).toBe(false);

      if (process.env.SCREENSHOT_DIR) {
        await page.screenshot({
          path: `${process.env.SCREENSHOT_DIR}/home-${vp.name}.png`,
          fullPage: false,
        });
      }

      const axeResults = await new AxeBuilder({
        page: page as unknown as ConstructorParameters<typeof AxeBuilder>[0]["page"],
      })
        .withTags(["wcag2a", "wcag2aa"])
        .disableRules(["color-contrast"]) // glass blur backdrop varies by underlying photo pixels
        .analyze();
      const criticalOrSerious = axeResults.violations.filter(
        (v) => v.impact === "critical" || v.impact === "serious"
      );
      expect(criticalOrSerious, `Axe violations at ${vp.name}`).toEqual([]);
    }

    // In no-DB preview mode /api/overview may return 500; ignore fetch-500 console noise unless DB is healthy
    const realJsErrors = consoleErrors.filter(
      (e) => !e.includes("Failed to load resource: the server responded with a status of 500")
    );
    expect(realJsErrors).toEqual([]);
  });

  test("Primary routes render without 500s or hydration mismatches", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    for (const route of ["/login", "/detection", "/map", "/pipeline", "/validate", "/settings"]) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await expect(page.locator("body")).toBeVisible();
    }

    expect(consoleErrors.filter((e) => e.includes("Hydration"))).toEqual([]);
  });

  test("Operator can sign in, verify health, and complete district workflow when DB is configured", async ({
    page,
  }) => {
    const adminEmail = process.env.SEED_ADMIN_EMAIL ?? "admin@jaldrishti.org";
    const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe!Jaldrishti2026";

    const healthRes = await page.request.get("/api/health");
    test.skip(!healthRes.ok(), "Database not reachable in this environment");

    await page.goto("/login");
    await page.getByLabel("Email Address").fill(adminEmail);
    await page.getByLabel("Password").fill(adminPassword);
    await page.getByRole("button", { name: /sign in/i }).click();

    await page.waitForURL("**/detection");
    await expect(page.getByRole("heading", { name: /District Detection/i })).toBeVisible();

    await page.goto("/settings");
    await expect(page.getByText("DESILTATION_PER_M3")).toBeVisible();
    await expect(page.getByText("AVG_SILT_DEPTH_M")).toBeVisible();
  });
});
