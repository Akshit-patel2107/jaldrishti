import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const VIEWPORTS = [
  { name: "mobile", width: 390, height: 844 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "laptop", width: 1366, height: 768 },
  { name: "desktop", width: 1440, height: 900 },
];

test.describe("JALDRISHTI UI, Accessibility & Functional E2E", () => {
  test("Homepage loads cleanly with zero console errors, zero horizontal overflow, and passes axe-core across breakpoints", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("response", (res) => {
      if (res.status() >= 400) {
        console.log("[E2E HTTP >=400]", res.status(), res.url());
      }
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/", { waitUntil: "domcontentloaded" });
      try {
        await page.waitForLoadState("networkidle", { timeout: 6000 });
      } catch {
        // Map/stream requests may stay open; fall through cleanly
      }
      await page.waitForTimeout(800);

      await expect(page.getByRole("heading", { level: 1 })).toContainText(/Water remembers/i);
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
        .disableRules(["color-contrast"])
        .analyze();
      const criticalOrSerious = axeResults.violations.filter(
        (v) => v.impact === "critical" || v.impact === "serious"
      );
      expect(criticalOrSerious, `Axe violations at ${vp.name}`).toEqual([]);
    }

    expect(consoleErrors).toEqual([]);
  });

  test("Map Explorer, Pipeline, Settings, Detection & Validate render cleanly without red error banners or overflow", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("response", (res) => {
      if (res.status() >= 400) {
        console.log("[E2E HTTP >=400]", res.status(), res.url());
      }
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    for (const route of [
      "/map",
      "/pipeline",
      "/settings",
      "/detection",
      "/validate",
      "/complaints",
      "/lost",
      "/cascade",
      "/lifecycle",
      "/digital-twin",
      "/impact",
      "/csr",
      "/portal",
      "/assistant",
      "/login",
    ]) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(route, { waitUntil: "domcontentloaded" });
      try {
        await page.waitForLoadState("networkidle", { timeout: 4500 });
      } catch {
        // Tile streams may remain open on /map
      }
      await page.waitForTimeout(500);
      await expect(page.locator("body")).toBeVisible();

      const hasHorizontalOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1
      );
      expect(hasHorizontalOverflow, `Desktop horizontal overflow at ${route}`).toBe(false);

      if (process.env.SCREENSHOT_DIR && (route === "/map" || route === "/settings" || route === "/pipeline")) {
        const slug = route.replace("/", "");
        await page.screenshot({
          path: `${process.env.SCREENSHOT_DIR}/${slug}-desktop.png`,
          fullPage: false,
        });
      }

      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(350);
      const mobileOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1
      );
      expect(mobileOverflow, `Mobile horizontal overflow at ${route}`).toBe(false);
    }

    // Settings should show SOR rates & assumptions without any red error alert
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/settings", { waitUntil: "networkidle" });
    await expect(page.getByText("DESILTATION_PER_M3")).toBeVisible();
    await expect(page.getByText("AVG_SILT_DEPTH_M")).toBeVisible();
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveCount(0);

    // Also verify /citizen alias portal renders cleanly without console errors or red alerts
    await page.goto("/citizen", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800);
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveCount(0);

    expect(consoleErrors.filter((e) => e.includes("Hydration"))).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("Operator can sign in via Credentials & Quick Access, resolve boundary on /detection, and verify /map 3D/2D modes", async ({
    page,
  }) => {
    const adminEmail = process.env.SEED_ADMIN_EMAIL ?? "admin@jaldrishti.in";
    const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "Jaldrishti@2026";

    const healthRes = await page.request.get("/api/health");
    test.skip(!healthRes.ok(), "Database not reachable in this environment");

    // 1. Test Email/Password Sign In
    await page.goto("/login");
    await page.getByLabel("Email Address").fill(adminEmail);
    await page.getByLabel("Password").fill(adminPassword);
    await page.getByRole("button", { name: /^Sign In$/i }).click();

    await page.waitForURL("**/detection");
    await expect(page.getByRole("heading", { name: /District Detection/i })).toBeVisible();
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveCount(0);

    // 2. Verify Quick Access Sign In works on http://localhost:3000 cleanly
    await page.goto("/login");
    await page.getByRole("button", { name: /Admin Operator/i }).click();
    await page.waitForURL("**/detection");
    await expect(page.getByText(/ADMIN/i).first()).toBeVisible();

    // 3. Verify RESOLVE BOUNDARY works cleanly with persisted session cookie
    await page.getByRole("button", { name: /Resolve Boundary/i }).click();
    await expect(page.getByText(/Alwar, Rajasthan/i)).toBeVisible({ timeout: 25000 });
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveCount(0);

    // 4. Verify /map 3D/2D Intelligence controls & Historical comparison
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/map", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    await expect(page.getByRole("button", { name: "3D Terrain" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Intelligence" })).toBeVisible();
    await expect(page.getByText(/© Google Maps Platform/i)).toBeVisible();

    await page.getByRole("button", { name: "3D Terrain" }).click();
    await expect(page.getByLabel("Terrain Vertical Exaggeration")).toBeVisible();

    // 5. Ensure /map water-body thumbnails never use hardcoded stock photos and render real satellite tiles or neutral NO IMAGERY
    await expect(page.locator('img[src*="/media/restored-tank.jpg"]')).toHaveCount(0);
    await expect(page.locator('img[src*="/media/stepwell-baoli.jpg"]')).toHaveCount(0);
    await expect(page.getByText(/NO IMAGERY/i).first()).toBeVisible({ timeout: 20000 });

    if (process.env.SCREENSHOT_DIR) {
      await page.screenshot({
        path: `${process.env.SCREENSHOT_DIR}/map-madurai-3d-terrain.png`,
        fullPage: false,
      });
    }
  });
});
