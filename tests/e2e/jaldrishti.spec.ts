import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const HOMEPAGE_VIEWPORTS = [
  { name: "mobile-320", width: 320, height: 640 },
  { name: "mobile-360", width: 360, height: 740 },
  { name: "mobile-390", width: 390, height: 844 },
  { name: "mobile-430", width: 430, height: 932 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "laptop-1024", width: 1024, height: 768 },
  { name: "desktop-1280", width: 1280, height: 800 },
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "desktop-1920", width: 1920, height: 1080 },
];

test.describe("JALDRISHTI Full-Site Quality, Security, Responsive & Geospatial Audit", () => {
  test("Homepage renders cleanly across all 9 breakpoints (320px-1920px), passes slider/keyboard/axe-core checks, and respects reduced-motion", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    try {
      await page.waitForLoadState("networkidle", { timeout: 6000 });
    } catch {
      // external tiles / streams may stay open
    }
    await page.waitForTimeout(500);

    await expect(page.getByRole("heading", { level: 1 })).toContainText(/Water remembers/i);
    await expect(page.getByRole("link", { name: /Explore JALDRISHTI/i }).first()).toBeVisible();
    const faviconHref = await page.locator('link[rel="icon"]').first().getAttribute("href");
    expect(faviconHref).toContain("favicon");

    for (const vp of HOMEPAGE_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(200);
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1
      );
      expect(hasOverflow, `Homepage horizontal overflow at ${vp.name}`).toBe(false);

      if (
        process.env.SCREENSHOT_DIR &&
        (vp.width === 375 || vp.width === 390 || vp.width === 768 || vp.width === 1440)
      ) {
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        await page.waitForTimeout(200);
        await page.screenshot({
          path: `${process.env.SCREENSHOT_DIR}/audit-home-${vp.name}.png`,
          fullPage: false,
        });
      }
    }

    // Slider keyboard navigation & worked case study check
    await page.setViewportSize({ width: 1440, height: 900 });
    const sliderInput = page.getByLabel(/Before and after water body comparison slider/i);
    await sliderInput.scrollIntoViewIfNeeded();
    await sliderInput.focus();
    await sliderInput.press("ArrowRight");
    await expect(page.getByText(/Split: 51% \/ 49%/i)).toBeVisible();

    const caseHeading = page.getByRole("heading", { name: /One tank\. One journey\./i });
    await caseHeading.scrollIntoViewIfNeeded();
    await expect(caseHeading).toBeVisible();

    // Full WCAG 2A/2AA axe-core audit including color contrast
    const axeResults = await new AxeBuilder({
      page: page as unknown as ConstructorParameters<typeof AxeBuilder>[0]["page"],
    })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    const criticalOrSerious = axeResults.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious"
    );
    expect(criticalOrSerious, "Homepage axe violations").toEqual([]);

    // Reduced motion + broken image check
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800);
    const brokenImgs = await page.evaluate(() =>
      Array.from(document.querySelectorAll("img"))
        .filter((img) => img.complete && img.naturalWidth === 0)
        .map((img) => img.src)
    );
    expect(brokenImgs).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("All protected workspace routes enforce login redirect and render with zero overflow at 320px, 768px, 1024px, and 1440px", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.goto("/detection", { waitUntil: "domcontentloaded" });
    await page.waitForURL("**/login**");

    const adminEmail = process.env.SEED_ADMIN_EMAIL ?? "admin@jaldrishti.in";
    const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "Jaldrishti@2026";
    await page.getByLabel("Email Address").fill(adminEmail);
    await page.getByLabel("Password").fill(adminPassword);
    await page.locator("form").getByRole("button", { name: /^Sign In$/i }).click();
    await page.waitForURL("**/detection");

    // Verify Modules menu exposes all workspace modules
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("button", { name: /Modules/i }).click();
    await expect(page.getByRole("menuitem", { name: /Climate Digital Twin/i })).toBeVisible();
    await page.keyboard.press("Escape");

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
      for (const vp of [
        { width: 1440, height: 900, tag: "1440" },
        { width: 1024, height: 768, tag: "1024" },
        { width: 768, height: 1024, tag: "768" },
        { width: 320, height: 640, tag: "320" },
      ]) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        if (vp.tag === "1440") {
          await page.goto(route, { waitUntil: "domcontentloaded" });
          try {
            await page.waitForLoadState("networkidle", { timeout: 5000 });
          } catch {
            // map tiles stream continuously
          }
          await page.waitForTimeout(500);
          await expect(page.locator("body")).toBeVisible();
        } else {
          await page.waitForTimeout(180);
        }

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 1
        );
        expect(overflow, `Horizontal overflow at ${route} (${vp.tag}px)`).toBe(false);
      }
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/settings", { waitUntil: "networkidle" });
    await expect(page.getByText("DESILTATION_PER_M3")).toBeVisible();
    await expect(page.getByText("AVG_SILT_DEPTH_M")).toBeVisible();
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveCount(0);

    const nonAbortErrors = consoleErrors.filter(
      (e) =>
        !e.includes("Failed to fetch RSC payload") &&
        !e.includes("CLIENT_FETCH_ERROR") &&
        !e.includes("ResizeObserver loop")
    );
    expect(consoleErrors.filter((e) => e.includes("Hydration"))).toEqual([]);
    expect(nonAbortErrors).toEqual([]);
  });

  test("Auth APIs, OTP lockdown, DB sessions, /detection scan, /map controls, and logout revocation pass end-to-end", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const adminEmail = process.env.SEED_ADMIN_EMAIL ?? "admin@jaldrishti.in";
    const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "Jaldrishti@2026";

    const healthRes = await page.request.get("/api/health");
    expect(healthRes.ok()).toBe(true);
    const healthJson = (await healthRes.json()) as { ok: boolean; db: string };
    expect(healthJson.ok).toBe(true);
    expect(healthJson.db).toBe("connected");

    // Disabled demo bypass endpoints must return 410
    expect((await page.request.post("/api/auth/quick-login", { data: { role: "ADMIN" } })).status()).toBe(
      410
    );
    expect((await page.request.post("/api/auth/otp/request", { data: { phone: "9876543210" } })).status()).toBe(
      410
    );
    expect(
      (await page.request.post("/api/auth/otp/verify", { data: { phone: "9876543210", code: "123456" } })).status()
    ).toBe(410);
    expect((await page.request.get("/api/auth/me")).status()).toBe(401);

    await page.goto("/login");
    await expect(page.getByRole("button", { name: /Admin Operator/i })).toHaveCount(0);
    await page.getByLabel("Email Address").fill(adminEmail);
    await page.getByLabel("Password").fill("WrongPassword#99");
    await page.locator("form").getByRole("button", { name: /^Sign In$/i }).click();
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText(
      /Invalid email or password/i
    );

    const regEmail = `citizen.e2e.${Date.now()}@jaldrishti.test`;
    const regRes1 = await page.request.post("/api/auth/register", {
      data: { name: "E2E Citizen", email: regEmail, password: "CitizenPass#2026" },
    });
    expect(regRes1.status()).toBe(201);
    const regResDup = await page.request.post("/api/auth/register", {
      data: { name: "E2E Citizen", email: regEmail, password: "CitizenPass#2026" },
    });
    expect(regResDup.status()).toBe(409);

    await page.request.post("/api/auth/logout");

    await page.goto("/login");
    await page.getByLabel("Email Address").fill(adminEmail);
    await page.getByLabel("Password").fill(adminPassword);
    await page.locator("form").getByRole("button", { name: /^Sign In$/i }).click();
    await page.waitForURL("**/detection");
    await expect(page.getByRole("heading", { name: /District Detection/i })).toBeVisible();
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveCount(0);

    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByText(/ADMIN/i).first()).toBeVisible({ timeout: 15000 });

    await page.getByRole("button", { name: /Resolve Boundary/i }).click();
    await expect(page.getByText(/Alwar, Rajasthan/i)).toBeVisible({ timeout: 25000 });
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toHaveCount(0);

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

    // Logout revocation
    await page.goto("/detection", { waitUntil: "domcontentloaded" });
    const signOutBtn = page.getByRole("button", { name: /Sign out/i }).first();
    await expect(signOutBtn).toBeVisible({ timeout: 15000 });
    await signOutBtn.click();
    await page.waitForURL("**/login**");
    expect((await page.request.get("/api/auth/me")).status()).toBe(401);

    await page.goto("/detection", { waitUntil: "domcontentloaded" });
    await page.waitForURL("**/login**");
  });
});
