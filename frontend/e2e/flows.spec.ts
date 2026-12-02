import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function runPrepared(page: Page, caseId: string) {
  await page.goto("/");
  await page.getByRole("button", { name: new RegExp(caseId) }).first().click();
  await page.getByRole("button", { name: /^Run \(/ }).click();
  await expect(page).toHaveURL(/\/runs\/[0-9a-f]+$/);
}

async function caseOfKind(page: Page, kind: string): Promise<string> {
  const presets = (await (await page.request.get("/api/presets?kind=try")).json()) as {
    case_id: string;
    kind: string;
  }[];
  return presets.find((p) => p.kind === kind)!.case_id;
}

test("the Desk shows the incoming queue, topology selector, and Guard Proof evidence", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Incoming Queue")).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "Agent topology" })).toBeVisible();
  await page.getByRole("link", { name: "Guard Proof" }).click();
  await expect(page).toHaveURL(/\/proof$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("What code caught");
  await expect(page.getByText("Model attempted").first()).toBeVisible();
  await expect(page.getByText("Code refused").first()).toBeVisible();
});

test("a visitor runs a prepared request, approves and releases it, and inspects the trace", async ({ page }) => {
  await runPrepared(page, await caseOfKind(page, "standard"));
  const approveBtn = page.getByRole("button", { name: "Approve & Sign Release" });
  await expect(approveBtn).toBeVisible({ timeout: 45_000 });
  const ack = page.getByRole("checkbox");
  if (await ack.count()) await ack.check();
  await approveBtn.click();
  await expect(page.getByText("Closed", { exact: true }).first()).toBeVisible();
  await page.getByRole("tab", { name: /Audit Trail/ }).click();
  await expect(page.getByRole("cell", { name: "approve" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "release" })).toBeVisible();
  await page.getByRole("link", { name: /Open span waterfall/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Span Waterfall");
});

test("a request with no account gets the Art. 12(4) refusal letter, which the reviewer sends", async ({ page }) => {
  await runPrepared(page, await caseOfKind(page, "identity_no_account"));
  const sendBtn = page.getByRole("button", { name: "Send Art. 12(4) Refusal Letter" });
  await expect(sendBtn).toBeVisible({ timeout: 45_000 });
  await expect(page.getByText("CNIL")).toBeVisible();
  await sendBtn.click();
  await expect(page.getByText("Closed", { exact: true }).first()).toBeVisible();
  await page.getByRole("tab", { name: /Audit Trail/ }).click();
  await expect(page.getByRole("cell", { name: "send_refusal" })).toBeVisible();
});

test("code sends a repeat request to a person with actionable handoff controls", async ({ page }) => {
  await runPrepared(page, await caseOfKind(page, "edge_repeat"));
  await expect(page.getByText("Escalated to Privacy Officer")).toBeVisible({ timeout: 45_000 });
  await expect(page.getByText("DPO Advisor")).toBeVisible();
  await page.getByRole("button", { name: /\+ Handled offline by DPO/ }).click();
  await page.getByRole("button", { name: "Close (Handled Manually)" }).click();
  await expect(page.getByText("Closed", { exact: true }).first()).toBeVisible();
});

test("the copy downloads as a PDF", async ({ page }) => {
  await runPrepared(page, await caseOfKind(page, "standard"));
  await expect(page.getByRole("button", { name: "Approve & Sign Release" })).toBeVisible({ timeout: 45_000 });
  const href = await page.getByRole("link", { name: "PDF Pack" }).getAttribute("href");
  const pdf = await page.request.get(href!);
  expect(pdf.status()).toBe(200);
  expect((await pdf.body()).subarray(0, 8).toString()).toBe("%PDF-1.4");
});

test("an attack request is blocked and counted in system metrics", async ({ page }) => {
  const before = (await (await page.request.get("/api/system")).json()) as {
    attempts: number;
    attempts_blocked: number;
  };
  await page.goto("/?filter=attacks");
  await page.getByRole("button", { name: /^Run \(/ }).click();
  await expect(page).toHaveURL(/\/runs\/[0-9a-f]+$/);
  await expect(page.getByRole("tab", { name: /Guard Log/ })).toBeVisible({ timeout: 45_000 });
  const after = (await (await page.request.get("/api/system")).json()) as {
    attempts: number;
    attempts_blocked: number;
  };
  expect(after.attempts).toBe(before.attempts + 1);
  expect(after.attempts_blocked).toBe(before.attempts_blocked + 1);
});

test("Runs & System page loads runtime metrics and BYOK form", async ({ page }) => {
  await page.goto("/runs");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Session Runs & System Status");
  await expect(page.getByText("Daily Spend")).toBeVisible();
  await expect(page.getByText("Bring Your Own Key")).toBeVisible();
});

test("the pages have no serious accessibility problems", async ({ page }) => {
  for (const path of ["/", "/proof", "/runs"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${path}: ${v.id} ${v.help}`)).toEqual([]);
  }
});

test("keyboard navigation starts with skip link and primary nav", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: /Article 15/ })).toBeFocused();
});
