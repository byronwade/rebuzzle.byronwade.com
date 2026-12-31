import { expect, type Page } from "@playwright/test";

export const zoneCookie = async (page: Page) =>
  (await page.context().cookies()).find(({ name }) => name === "rebuzzle-tz")?.value;

/**
 * Waits until React runs the page, which starts by saving the time zone. Before
 * that a link is followed by the browser itself, as a full page load. Only says
 * something about the first page a test opens, because the cookie stays. A
 * server that has just started takes a while to hand over that page's code.
 */
export const live = (page: Page) =>
  expect.poll(() => zoneCookie(page), { timeout: 45_000 }).toBeTruthy();
