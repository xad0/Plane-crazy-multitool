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

  test("auto-arranges tiles to the measured phone workspace size", async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.addInitScript(() => localStorage.setItem("pc-multitool.web.v2", JSON.stringify({
      tiles: ["gear", "piston", "dyno"],
      layout: "c(r(0,4),3)",
    })));
    await page.goto("/");
    const tileRects = () => page.locator(".tile.placed").evaluateAll(tiles => tiles.map(tile => {
      const { x, y, width } = tile.getBoundingClientRect();
      return { x: Math.round(x), y: Math.round(y), width };
    }));

    await expect(page.locator(".app")).toHaveClass(/landscape/);
    await expect(page.getByRole("button", { name: "Auto arrange" })).toBeHidden();
    await expect.poll(async () => new Set((await tileRects()).map(rect => rect.x)).size).toBe(2);
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await expect(page.getByRole("button", { name: "Auto arrange" })).toBeVisible();
    await page.getByRole("button", { name: "Auto arrange" }).click();
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await expect.poll(async () => new Set((await tileRects()).map(rect => rect.x)).size).toBe(3);

    const tile = page.locator(".tile.placed").first();
    await expect.poll(async () => Number((await tileRects())[0]?.width)).toBeGreaterThan(200);
    const details = await tile.evaluate(element => {
      const style = getComputedStyle(element.querySelector(".tile-body")!);
      const controls = [...element.querySelectorAll<HTMLElement>(".tile-controls button")];
      const seam = document.querySelector<HTMLElement>(".seam.across")!;
      const grip = getComputedStyle(seam, "::before");
      return {
        padding: parseFloat(style.paddingLeft),
        controlHeights: controls.map(control => control.getBoundingClientRect().height),
        seamTouchWidth: seam.getBoundingClientRect().width + Math.abs(parseFloat(grip.left)) + Math.abs(parseFloat(grip.right)),
      };
    });
    expect(details.padding).toBeLessThanOrEqual(6);
    expect(details.controlHeights.every(height => height >= 35.5), JSON.stringify(details)).toBe(true);
    expect(details.seamTouchWidth).toBeGreaterThanOrEqual(48);

    const seam = await page.locator(".seam.across").first().boundingBox();
    const initialWidths = (await tileRects()).map(rect => rect.width);
    const touchStart = { x: seam!.x - 16, y: seam!.y + seam!.height / 2 };
    await page.evaluate(({ x, y }) => {
      const target = document.elementFromPoint(x, y);
      if (!target?.classList.contains("seam")) throw new Error("Expanded resize touch area did not target the seam");
      target.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, pointerId: 7, pointerType: "touch", button: 0, buttons: 1, clientX: x, clientY: y }));
    }, touchStart);
    await page.evaluate(({ x, y }) => window.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 7, pointerType: "touch", button: -1, buttons: 1, clientX: x + 24, clientY: y })), touchStart);
    await page.evaluate(({ x, y }) => window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 7, pointerType: "touch", button: 0, buttons: 0, clientX: x + 24, clientY: y })), touchStart);
    await expect.poll(async () => (await tileRects())[0]?.width).toBeGreaterThan(initialWidths[0] + 10);

    await page.setViewportSize({ width: 480, height: 320 });
    await expect.poll(async () => new Set((await tileRects()).map(rect => rect.x)).size).toBe(1);
    await page.setViewportSize({ width: 844, height: 390 });
    await expect.poll(async () => new Set((await tileRects()).map(rect => rect.x)).size).toBe(3);
  });

  test("keeps Home controls and navigation usable on a tight long phone", async ({ page }) => {
    const portraitPhones = [{ width: 320, height: 780 }, { width: 407, height: 904 }];
    await page.setViewportSize(portraitPhones[0]);
    await page.goto("/");
    for (const viewport of portraitPhones) {
      await page.setViewportSize(viewport);
      await expect(page.locator(".app")).toHaveClass(/phone.*portrait|portrait.*phone/);
      await expect(page.locator(".deck")).toBeVisible();
      await expect(page.locator(".bottom-nav:not(.vertical)")).toBeVisible();
      await page.locator(".deck").evaluate(element => Promise.all(element.getAnimations().map(animation => animation.finished)));
      const bounds = await page.evaluate(() => {
        const deck = document.querySelector(".deck")!.getBoundingClientRect();
        const body = document.querySelector(".deck-body")!.getBoundingClientRect();
        const nav = document.querySelector(".bottom-nav:not(.vertical)")!.getBoundingClientRect();
        return { deckRight: deck.right, bodyBottom: body.bottom, navTop: nav.top, viewportWidth: innerWidth };
      });
      expect(bounds.deckRight).toBeLessThanOrEqual(bounds.viewportWidth + 1);
      expect(bounds.bodyBottom, JSON.stringify(bounds)).toBeLessThanOrEqual(bounds.navTop + 1);
      await expectNoHorizontalOverflow(page, viewport.width);
    }
  });

  test("keeps the shape and text size when the keyboard opens in landscape", async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto("/");
    const size = () => page.locator(".app").evaluate(element => getComputedStyle(element).fontSize);
    const before = await size();
    await page.getByRole("textbox", { name: "Cylinders" }).focus();
    await page.setViewportSize({ width: 844, height: 200 });
    await expect(page.locator(".app")).toHaveClass(/landscape/);
    expect(await size()).toBe(before);
    await page.setViewportSize({ width: 422, height: 700 });
    await expect.poll(size).not.toBe(before);
  });

  test("keeps Search in the landscape rail so the screen keeps its height", async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 360 });
    await page.goto("/");
    const search = page.locator(".bottom-nav.vertical").getByRole("button", { name: "Search", exact: true });
    await expect(search).toBeVisible();
    await expect(page.locator(".landscape-tools")).toHaveCount(0);
    const top = await page.locator(".tile.placed").first().evaluate(element => element.getBoundingClientRect().top);
    expect(top).toBeLessThan(20);
    await search.click();
    await expect(page.getByRole("textbox", { name: "Quick search" })).toBeVisible();
    const rail = await page.locator(".bottom-nav.vertical").evaluate(element => ({ scrollHeight: element.scrollHeight, clientHeight: element.clientHeight }));
    expect(rail.scrollHeight).toBeLessThanOrEqual(rail.clientHeight + 1);
  });

  test("folded 3D view is one comfortable button, not an empty box", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/");
    const fold = page.getByRole("button", { name: "Show 3D view" });
    await expect(fold).toBeVisible();
    const box = await fold.evaluate(element => ({ button: element.getBoundingClientRect().height, pane: element.parentElement!.getBoundingClientRect().height }));
    expect(box.button).toBeGreaterThanOrEqual(44);
    expect(box.pane).toBeLessThanOrEqual(box.button + 2);
  });

  test("switches are full-width rows with a finger-sized target", async ({ page }) => {
    for (const viewport of [{ width: 360, height: 780 }, { width: 780, height: 360 }]) {
      await page.setViewportSize(viewport);
      await page.goto("/");
      await page.getByRole("button", { name: viewport.width < viewport.height ? "Choose which tools Home shows" : "Edit", exact: true }).click();
      const toggles = page.locator(".picker-grid .toggle");
      await expect(toggles.first()).toBeVisible();
      const sizes = await toggles.evaluateAll(list => list.map(el => { const r = el.getBoundingClientRect(); return { w: r.width, h: r.height }; }));
      expect(sizes.every(size => size.h >= 47.5), JSON.stringify(sizes)).toBe(true);
      expect(Math.min(...sizes.map(size => size.w))).toBeGreaterThan(viewport.width / 2 - 60);
      await expectNoHorizontalOverflow(page, viewport.width);
    }
  });

  test("holding plus keeps stepping and a tap steps once", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto("/");
    const cylinders = page.getByRole("textbox", { name: "Cylinders" });
    const start = Number(await cylinders.inputValue());
    await page.getByRole("button", { name: "Increase Cylinders" }).click();
    await expect(cylinders).toHaveValue(String(start + 1));
    const plus = page.getByRole("button", { name: "Increase Cylinders" });
    const box = (await plus.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(1000);
    await page.mouse.up();
    expect(Number(await cylinders.inputValue())).toBeGreaterThan(start + 4);
    const after = await cylinders.inputValue();
    await page.waitForTimeout(300);
    await expect(cylinders).toHaveValue(after);
  });

  test("portrait does not repeat the screen name under the top bar", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto("/");
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    const box = await page.locator(".page-title.title-dup").first().boundingBox();
    expect(box!.height).toBeLessThanOrEqual(2);
    await page.setViewportSize({ width: 780, height: 360 });
    await expect.poll(async () => (await page.locator(".page-title.title-dup").first().boundingBox())!.height).toBeGreaterThan(10);
  });

  test("big screens get roomier tiles and the tablet picture keeps a sensible height", async ({ page }) => {
    const widths = async () => page.locator(".tile.placed").evaluateAll(tiles => tiles.map(tile => Math.round(tile.getBoundingClientRect().width)));
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await expect(page.locator(".tile.placed").first()).toBeVisible();
    const wide = await widths();
    expect(Math.min(...wide), JSON.stringify(wide)).toBeGreaterThanOrEqual(330);
    await page.setViewportSize({ width: 800, height: 1280 });
    await page.goto("/");
    await page.getByRole("tab", { name: "Gear train" }).click();
    const picture = await page.locator(".pane.drawing").first().evaluate(element => element.getBoundingClientRect().height);
    expect(picture).toBeLessThanOrEqual(800);
    expect(picture).toBeGreaterThan(300);
    await expectNoHorizontalOverflow(page, 800);
  });

  test("Lite performance folds pictures and drops effects; Full brings them back", async ({ page }) => {
    await page.setViewportSize({ width: 780, height: 360 });
    await page.goto("/");
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("button", { name: "lite", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-lite", "1");
    await expect(page.locator("html")).toHaveAttribute("data-motion", "off");
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await expect(page.getByRole("button", { name: "Show 3D view" }).first()).toBeVisible();
    await expect(page.locator(".picture-canvas")).toHaveCount(0);
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("button", { name: "full", exact: true }).click();
    await expect(page.locator("html")).not.toHaveAttribute("data-lite", "1");
    await expect(page.locator("html")).toHaveAttribute("data-motion", "on");
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await expect(page.getByRole("button", { name: "Show 3D view" })).toHaveCount(0);
  });

  test("shows the release version as the last item in Settings", async ({ page }) => {
    await page.setViewportSize({ width: 393, height: 873 });
    await page.goto("/");
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    const version = page.locator(".settings-version");
    await expect(version).toHaveText("2.5.5");
    expect(await version.evaluate(element => element.nextElementSibling === null)).toBe(true);
  });

  test("lets Settings hide and restore Quick search", async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto("/");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Quick search" })).toBeVisible();
    await page.getByRole("button", { name: "Close search" }).click();
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    const toggle = page.getByRole("switch", { name: "Show quick search bar" });
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await toggle.click();
    await expect(page.getByRole("button", { name: "Search", exact: true })).toBeHidden();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("pc-multitool.web.v2") ?? "{}").settings.quickSearch)).toBe(false);
    await page.setViewportSize({ width: 393, height: 873 });
    await expect(page.getByRole("button", { name: "Search", exact: true })).toBeHidden();
    await toggle.click();
    await expect(page.getByRole("button", { name: "Search", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Quick search" })).toBeVisible();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("pc-multitool.web.v2") ?? "{}").settings.quickSearch)).toBe(true);
  });

  test("opens the full search field from a compact button in both phone orientations", async ({ page }) => {
    await page.setViewportSize({ width: 393, height: 873 });
    await page.goto("/");
    for (const viewport of [{ width: 393, height: 873 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(viewport);
      const search = page.getByRole("button", { name: "Search", exact: true });
      const field = page.getByRole("textbox", { name: "Quick search" });
      await expect(search).toBeVisible();
      const bounds = await search.boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.y).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(viewport.width);
      expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(viewport.height);
      if (viewport.width > viewport.height) {
        const header = page.locator(".tile-head").first();
        await expect(header).toBeVisible();
        expect((await header.boundingBox())!.height).toBeLessThanOrEqual(30);
      }
      await expect(field).toBeHidden();
      await search.click();
      await expect(field).toBeFocused();
      await expect(search).toHaveAttribute("aria-expanded", "true");
      await page.getByRole("button", { name: "Close search" }).click();
      await expect(field).toBeHidden();
      await expectNoHorizontalOverflow(page, viewport.width);
    }
  });

  test("organizes settings into keyboard-navigable phone tabs", async ({ page }) => {
    await page.setViewportSize({ width: 280, height: 653 });
    await page.goto("/");
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    const tabs = page.getByRole("tablist", { name: "Settings sections" });
    const general = tabs.getByRole("tab", { name: "General" });
    await expect(general).toHaveAttribute("aria-selected", "true");
    await expect.poll(() => tabs.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true);
    await expect(tabs.getByRole("tab", { name: "Appearance" })).toBeVisible();
    await general.press("ArrowRight");
    await expect(tabs.getByRole("tab", { name: "Appearance" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText("THEME", { exact: true })).toBeVisible();
    await tabs.getByRole("tab", { name: "Motion" }).click();
    await expect(page.getByRole("switch", { name: "Animations and transitions" })).toBeVisible();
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
