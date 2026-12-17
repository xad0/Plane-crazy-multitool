import { expect, test } from "@playwright/test";

const touchViewports = [
  { name: "foldable narrow", width: 280, height: 653 },
  { name: "tiny phone", width: 320, height: 480 },
  { name: "small phone", width: 320, height: 568 },
  { name: "compact phone", width: 360, height: 640 },
  { name: "standard phone", width: 393, height: 873 },
  { name: "large phone", width: 444, height: 930 },
  { name: "small landscape phone", width: 480, height: 320 },
  { name: "standard landscape phone", width: 844, height: 390 },
  { name: "large landscape phone", width: 932, height: 430 },
  { name: "tablet portrait", width: 800, height: 1280 },
  { name: "tablet landscape", width: 1280, height: 800 },
];

const desktopViewports = [
  { name: "laptop", width: 1366, height: 768 },
  { name: "desktop", width: 1920, height: 1080 },
  { name: "ultrawide", width: 3440, height: 1440 },
];

async function expectNoHorizontalOverflow(page: import("@playwright/test").Page, width: number) {
  const dimensions = await page.evaluate(() => ({
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    root: document.querySelector<HTMLElement>("#root")?.scrollWidth ?? 0,
  }));
  expect(dimensions, JSON.stringify(dimensions)).toEqual({ document: width, body: width, root: width });
}

async function expectShellUsesViewportHeight(page: import("@playwright/test").Page, height: number) {
  const shellHeight = await page.locator(".app").evaluate(element => element.getBoundingClientRect().height);
  expect(Math.abs(shellHeight - height)).toBeLessThanOrEqual(1);
}

async function expectPortraitNavAtBottom(page: import("@playwright/test").Page) {
  const nav = page.locator(".bottom-nav:not(.vertical)");
  await expect(nav).toBeVisible();
  const { bottom, height } = await nav.evaluate(element => {
    const rect = element.getBoundingClientRect();
    return { bottom: rect.bottom, height: rect.height };
  });
  expect(height).toBeGreaterThan(0);
  expect(Math.abs(bottom - page.viewportSize()!.height)).toBeLessThanOrEqual(1);
}

test.describe("responsive touch layouts", () => {
  test.use({ hasTouch: true, isMobile: true });

  test("fits every supplied touch viewport without document overflow", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 393, height: 873 });
    await page.goto("/");

    for (const viewport of touchViewports) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await expect.poll(() => page.locator(".app").getAttribute("class")).toContain("phone");
      await expectNoHorizontalOverflow(page, viewport.width);
      await expectShellUsesViewportHeight(page, viewport.height);

      if (viewport.width === 280 || viewport.width === 393 || viewport.width === 844 || viewport.width === 800) {
        await page.screenshot({ path: testInfo.outputPath(`${viewport.name.replaceAll(" ", "-")}.png`) });
      }
    }
  });

  test("keeps portrait navigation at the bottom through viewport resizing", async ({ page }) => {
    await page.setViewportSize({ width: 393, height: 873 });
    await page.goto("/");
    await expectPortraitNavAtBottom(page);

    await page.setViewportSize({ width: 393, height: 480 });
    await expect.poll(() => page.locator(".app").getAttribute("class")).toContain("portrait");
    await expectPortraitNavAtBottom(page);
    await expectNoHorizontalOverflow(page, 393);
    await page.addInitScript(() => Object.defineProperty(window.screen, "height", { configurable: true, get: () => 873 }));
    await page.reload();
    await page.setViewportSize({ width: 393, height: 873 });
    await page.getByRole("textbox", { name: "Cylinders" }).focus();
    await page.setViewportSize({ width: 393, height: 480 });
    await expect(page.locator(".bottom-nav")).toBeHidden();
    await expectNoHorizontalOverflow(page, 393);
    await page.setViewportSize({ width: 393, height: 873 });
    await expectPortraitNavAtBottom(page);

    await page.setViewportSize({ width: 844, height: 390 });
    await expect.poll(() => page.locator(".app").getAttribute("class")).toContain("landscape");
    await expect(page.locator(".bottom-nav.vertical")).toBeVisible();
    await expectNoHorizontalOverflow(page, 844);

    await page.setViewportSize({ width: 393, height: 873 });
    await expect.poll(() => page.locator(".app").getAttribute("class")).toContain("portrait");
    await expectPortraitNavAtBottom(page);
  });

  test("keeps all Crank layouts selected and readable in portrait and landscape", async ({ page }) => {
    for (const viewport of [{ width: 393, height: 873 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(viewport);
      await page.goto("/");
      for (const layout of ["Inline", "V", "Boxer"]) {
        const button = page.getByRole("button", { name: layout, exact: true });
        await expect(button).toBeVisible();
        await button.click();
        await expect(button).toHaveClass(/selected/);
        const colors = await button.evaluate(element => {
          const style = getComputedStyle(element);
          return { background: style.backgroundColor, color: style.color };
        });
        expect(colors.background).not.toBe("rgba(0, 0, 0, 0)");
        expect(colors.color).not.toBe(colors.background);
      }
    }
  });

  test("keeps Settings, Builds, and Tools within narrow and wide layouts", async ({ page }) => {
    for (const viewport of [
      { width: 280, height: 653 },
      { width: 393, height: 873 },
      { width: 844, height: 390 },
      { width: 800, height: 1280 },
      { width: 1366, height: 768 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto("/");
      for (const screen of ["Settings", "Builds"]) {
        await page.getByRole("button", { name: screen, exact: true }).click();
        await expect(page.locator(screen === "Settings" ? ".settings" : ".builds")).toBeVisible();
        await expectNoHorizontalOverflow(page, viewport.width);
      }
      if (viewport.width >= 1366) {
        await page.getByRole("button", { name: "Tools", exact: true }).click();
        await expect(page.locator(".menu-grid")).toBeVisible();
        await expectNoHorizontalOverflow(page, viewport.width);
      }
    }
  });
});

test.describe("responsive desktop layouts", () => {
  test("fits laptop through ultrawide without document overflow", async ({ page }, testInfo) => {
    for (const viewport of desktopViewports) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto("/");
      await expect(page.locator(".app")).not.toHaveClass(/phone/);
      await expectNoHorizontalOverflow(page, viewport.width);
      await expectShellUsesViewportHeight(page, viewport.height);
      if (viewport.width === 1366 || viewport.width === 3440) {
        await page.screenshot({ path: testInfo.outputPath(`${viewport.name}.png`) });
      }
    }
  });
});
