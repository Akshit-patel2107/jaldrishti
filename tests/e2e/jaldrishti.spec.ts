import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const VIEWPORTS = [
  { name: "mobile-375", width: 375, height: 812 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "desktop-1440", width: 1440, height: 900 },
];

test.describe("JALDRISHTI Brand, Auth & Geospatial E2E", () => {
  test("Homepage renders brand lockup, documentary story, zero overflow, and passes axe-core across breakpoints", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("response", (res) => {
      if (res.status() >= 400 && !res.url().includes("/api/auth/me")) {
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
        // Streaming tiles fall through cleanly
      }
      await page.waitForTimeout(800);

      await expect(page.getByRole("heading", { level: 1 })).toContainText(/Water remembers/i);
      await expect(page.getByRole("link", { name: /Explore JALDRISHTI/i }).first()).toBeVisible();

      const faviconHref = await page
        .locator('link[rel="icon"]')
        .first()
        .getAttribute("href");
      expect(faviconHref).toContain("favicon");

      const hasHorizontalOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1
      );
      expect(hasHorizontalOverflow, `Horizontal overflow at ${vp.name}`).toBe(false);

      if (process.env.SCREENSHOT_DIR) {
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        await page.waitForTimeout(300);
        await page.screenshot({
          path: `${process.env.SCREENSHOT_DIR}/home-${vp.name}.png`,
          fullPage: false,
        });
      }

      // Verify Before/After slider keyboard navigation works at each breakpoint
      const sliderInput = page.getByLabel(/Before and after water body comparison slider/i);
      await sliderInput.scrollIntoViewIfNeeded();
      await sliderInput.focus();
      await sliderInput.press("ArrowRight");
      await expect(page.getByText(/Split: 51% \/ 49%/i)).toBeVisible();

      if (process.env.SCREENSHOT_DIR && vp.name === "desktop-1440") {
        await page.screenshot({
          path: `${process.env.SCREENSHOT_DIR}/home-slider-1440.png`,
          fullPage: false,
        });
      }

      // Verify Worked Case Study renders
      const caseHeading = page.getByRole("heading", { name: /One tank\. One journey\./i });
      await caseHeading.scrollIntoViewIfNeeded();
      await expect(caseHeading).toBeVisible();

      if (process.env.SCREENSHOT_DIR && vp.name === "desktop-1440") {
        await page.waitForTimeout(400);
        await page.screenshot({
          path: `${process.env.SCREENSHOT_DIR}/home-case-study-1440.png`,
          fullPage: false,
        });
      }

      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));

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

    // Reduced-motion check & zero broken visible images check
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1000);
    const brokenImgs = await page.evaluate(() => {
      return Array.from(document.querySelectorAll("img"))
        .filter((img) => img.complete && img.naturalWidth === 0)
        .map((img) => img.src);
    });
    expect(brokenImgs, "Broken images found on homepage").toEqual([]);

    expect(consoleErrors).toEqual([]);
  });

  test("Protected routes enforce auth redirect and authenticated workspace routes render cleanly", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    // Unauthenticated access to protected route redirects to /login
    await page.goto("/detection", { waitUntil: "domcontentloaded" });
    await page.waitForURL("**/login**");

    // Sign in cleanly using seeded Admin credentials
    const adminEmail = process.env.SEED_ADMIN_EMAIL ?? "admin@jaldrishti.in";
    const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "Jaldrishti@2026";
    await page.getByLabel("Email Address").fill(adminEmail);
    await page.getByLabel("Password").fill(adminPassword);
    await page.locator("form").getByRole("button", { name: /^Sign In$/i }).click();
    await page.waitForURL("**/detection");

    for (const route of [
      "/map",
      "/pipeline",
      "/settings",
      "/detection",
      "/validate",
      "/citizen",
      "/lost",
      "/cascade",
      "/lifecycle",
      "/digital-twin",
      "/impact",
      "/csr",
      "/portal",
      "/assistant",
    ]) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(route, { waitUntil: "domcontentloaded" });
      try {
        await page.waitForLoadState("networkidle", { timeout: 6000 });
      } catch {
        // Tile streams may remain open on /map
      }
      await page.waitForTimeout(800);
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

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/settings", { waitUntil: "networkidle" });
    await expect(page.getByText("DESILTATION_PER_M3")).toBeVisible();
    await expect(page.getByText("AVG_SILT_DEPTH_M")).toBeVisible();
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveCount(0);

    const nonAbortErrors = consoleErrors.filter(
      (e) => !e.includes("Failed to fetch RSC payload") && !e.includes("CLIENT_FETCH_ERROR")
    );
    expect(consoleErrors.filter((e) => e.includes("Hydration"))).toEqual([]);
    expect(nonAbortErrors).toEqual([]);
  });

  test("Auth APIs, DB sessions, reload persistence, /detection boundary scan, /map 3D/2D modes, and logout revocation work end-to-end", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const adminEmail = process.env.SEED_ADMIN_EMAIL ?? "admin@jaldrishti.in";
    const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "Jaldrishti@2026";

    // 1. /api/health confirms DB connected
    const healthRes = await page.request.get("/api/health");
    expect(healthRes.ok()).toBe(true);
    const healthJson = (await healthRes.json()) as { ok: boolean; db: string };
    expect(healthJson.ok).toBe(true);
    expect(healthJson.db).toBe("connected");

    // 2. Demo quick-login endpoint is disabled (410) & /api/auth/me returns 401 unauthenticated
    const quickRes = await page.request.post("/api/auth/quick-login", { data: { role: "ADMIN" } });
    expect(quickRes.status()).toBe(410);
    const meUnauthRes = await page.request.get("/api/auth/me");
    expect(meUnauthRes.status()).toBe(401);

    // 3. Invalid password shows real 401 "Invalid email or password" (no quick-login buttons)
    await page.goto("/login");
    await expect(page.getByRole("button", { name: /Admin Operator/i })).toHaveCount(0);
    await page.getByLabel("Email Address").fill(adminEmail);
    await page.getByLabel("Password").fill("WrongPassword#99");
    await page.locator("form").getByRole("button", { name: /^Sign In$/i }).click();
    await expect(
      page.locator('[role="alert"]:not(#__next-route-announcer__)')
    ).toContainText(/Invalid email or password/i);

    // 4. Register Citizen & duplicate email rejection
    const regEmail = `citizen.e2e.${Date.now()}@jaldrishti.test`;
    const regRes1 = await page.request.post("/api/auth/register", {
      data: { name: "E2E Citizen", email: regEmail, password: "CitizenPass#2026" },
    });
    expect(regRes1.status()).toBe(201);
    const regResDup = await page.request.post("/api/auth/register", {
      data: { name: "E2E Citizen", email: regEmail, password: "CitizenPass#2026" },
    });
    expect(regResDup.status()).toBe(409);

    // Clear citizen cookies before logging in as Admin operator via form
    await page.request.post("/api/auth/logout");

    // 5. Seeded operator sign-in + refresh persistence
    await page.goto("/login");
    await page.getByLabel("Email Address").fill(adminEmail);
    await page.getByLabel("Password").fill(adminPassword);
    await page.locator("form").getByRole("button", { name: /^Sign In$/i }).click();
    await page.waitForURL("**/detection");
    await expect(page.getByRole("heading", { name: /District Detection/i })).toBeVisible();
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveCount(0);

    // Page refresh maintains authenticated session & ADMIN badge
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByText(/ADMIN/i).first()).toBeVisible({ timeout: 15000 });

    // Resolve boundary works cleanly with persisted session cookie
    await page.getByRole("button", { name: /Resolve Boundary/i }).click();
    await expect(page.getByText(/Alwar, Rajasthan/i)).toBeVisible({ timeout: 25000 });
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveCount(0);

    // 6. Verify /map 3D/2D Intelligence controls & thumbnails
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/map", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    await expect(page.getByRole("button", { name: "3D Terrain" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Intelligence" })).toBeVisible();
    await expect(page.getByText(/© Google Maps Platform/i)).toBeVisible();

    await page.getByRole("button", { name: "3D Terrain" }).click();
    await expect(page.getByLabel("Terrain Vertical Exaggeration")).toBeVisible();

    await expect(page.locator('img[src*="/media/restored-tank.jpg"]')).toHaveCount(0);
    await expect(page.locator('img[src*="/media/stepwell-baoli.jpg"]')).toHaveCount(0);
    await expect(page.getByText(/NO IMAGERY/i).first()).toBeVisible({ timeout: 20000 });

    if (process.env.SCREENSHOT_DIR) {
      await page.screenshot({
        path: `${process.env.SCREENSHOT_DIR}/map-madurai-3d-terrain.png`,
        fullPage: false,
      });
    }

    // 7. Clicking Sign Out revokes DB session and blocks protected routes
    await page.goto("/detection", { waitUntil: "domcontentloaded" });
    const signOutBtn = page.getByRole("button", { name: /Sign out/i }).first();
    await expect(signOutBtn).toBeVisible({ timeout: 15000 });
    await signOutBtn.click();
    await page.waitForURL("**/login**");
    const meAfterLogout = await page.request.get("/api/auth/me");
    expect(meAfterLogout.status()).toBe(401);

    await page.goto("/detection", { waitUntil: "domcontentloaded" });
    await page.waitForURL("**/login**");
  });
});
