const { chromium } = require("playwright");

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  let failures = 0;

  await page.goto("http://localhost:8000");
  await page.getByLabel("Username").fill("user");
  await page.getByLabel("Password").fill("password");
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForSelector('[data-testid="card-card-1"]');

  for (let i = 0; i < 30; i++) {
    const card = page.getByTestId("card-card-1");
    const target = page.getByTestId("column-col-review");

    const cardBox = await card.boundingBox();
    const targetBox = await target.boundingBox();

    if (!cardBox || !targetBox) {
      failures++;
      continue;
    }

    await page.mouse.move(cardBox.x + cardBox.width / 2, cardBox.y + 12);
    await page.mouse.down();
    await page.mouse.move(targetBox.x + 15, targetBox.y + 18, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(120);

    const inReview = await target.getByTestId("card-card-1").count();
    if (!inReview) {
      failures++;
    }

    const backTarget = page.getByTestId("column-col-backlog");
    const movedCard = page.getByTestId("card-card-1");
    const movedBox = await movedCard.boundingBox();
    const backBox = await backTarget.boundingBox();

    if (!movedBox || !backBox) {
      failures++;
      continue;
    }

    await page.mouse.move(movedBox.x + movedBox.width / 2, movedBox.y + 12);
    await page.mouse.down();
    await page.mouse.move(backBox.x + 16, backBox.y + 18, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(120);
  }

  console.log(`drag_failures=${failures}`);
  await browser.close();
})();
