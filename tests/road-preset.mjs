import assert from 'node:assert/strict';

// The caller supplies a fresh Chrome page with the home menu ready.
export async function presetDrive(page) {
  const timeout = 90_000;
  const name = 'Summer cap';
  const panel = page.locator('#ptlab-dialog[open]');
  const home = page.locator('.main-buttons-container .lab-home-button');
  const tools = page.locator('.lab-tools-menu > summary');
  const button = (name, root = page) => root.getByRole('button', { name, exact: true });
  const click = locator => locator.click({ timeout });
  const wait = (fn, arg) => page.waitForFunction(fn, arg, { timeout, polling: 150 });
  const settings = () => page.evaluate(() => window.PolyTrackLab.getSettings());
  const apply = async label => {
    await click(button(label, panel));
    await panel.waitFor({ state: 'hidden', timeout });
  };
  const drive = async (label, capped) => {
    await tools.filter({ hasText: label }).waitFor({ timeout });
    await wait(() => {
      const lab = window.PolyTrackLab;
      return document.body.dataset.labScene === 'game' && lab.canRestartCurrentRun() &&
        !lab.physicsRestarting && !lab.getPracticePacket().paused &&
        lab.getPracticeState().frame === 0 && document.querySelector('#ui').innerText.includes('Summer 1');
    });
    await page.keyboard.down('ArrowUp');
    try {
      const sample = await wait(limited => {
        const frame = window.PolyTrackLab.getPracticeState().frame;
        const speed = Number(document.querySelector('#ui .speedometer-ui .container > span')?.textContent);
        return frame >= 800 && (limited ? speed >= 39 && speed <= 40 : speed > 45) && { frame, speed };
      }, capped);
      console.log('Summer 1', label, await sample.jsonValue());
    } finally {
      await page.keyboard.up('ArrowUp');
    }
  };

  await click(home);
  await click(panel.locator('.ptlab-preset').filter({ hasText: 'Arcade' }));
  await apply('Apply physics');
  const arcade = await settings();
  assert.deepEqual([arcade.acceleration, arcade.grip, arcade.braking, arcade.maxSpeed], [1.5, 1.5, 1.5, 0]);
  await click(button('Play'));
  await click(button('Official tracks'));
  await click(page.getByRole('button', { name: /^Summer 1 / }));
  await click(page.locator('.track-info-ui .side-panel > .button.play'));
  await drive('Arcade', false);

  await click(tools);
  await click(button('Physics Lab', page.locator('.lab-tools-menu')));
  await click(button('Advanced tuning', panel));
  await panel.locator('.ptlab-range-mode').selectOption('advanced', { timeout });
  const acceleration = panel.locator('#ptlab-number-acceleration');
  assert.equal(await acceleration.getAttribute('max'), '50');
  await acceleration.fill('12', { timeout });
  await panel.locator('#ptlab-number-maxSpeed').fill('40', { timeout });
  await click(button('Saved setups', panel));
  await panel.locator('#ptlab-setup-name').fill(name, { timeout });
  await click(button('Save draft as setup', panel));
  await panel.locator('.ptlab-status').filter({ hasText: name + '” saved' }).waitFor({ timeout });
  assert.match(await panel.locator('.ptlab-active-badge').innerText(), /Arcade/);
  assert.equal(await panel.locator('.ptlab-change-summary').innerText(), '2 pending changes');
  assert.deepEqual(await settings(), arcade);

  const custom = { ...arcade, acceleration: 12, maxSpeed: 40 };
  const origin = await page.evaluate(() => performance.timeOrigin);
  await apply('Apply & restart run');
  await drive(name, true);
  assert.equal(await page.evaluate(() => performance.timeOrigin), origin, 'Unexpected full page restart');
  assert.deepEqual(await settings(), custom);
  await page.reload({ waitUntil: 'domcontentloaded', timeout });
  await click(home);
  await panel.locator('.ptlab-active-badge').filter({ hasText: name }).waitFor({ timeout });
  assert.deepEqual(await settings(), custom);
  assert.deepEqual(await page.evaluate(n => window.PolyTrackLab.getSavedSetups().find(s => s.name === n)?.values, name), custom);
  assert.equal(await panel.locator('.ptlab-range-mode').inputValue(), 'advanced');
  await click(panel.locator('.ptlab-close'));
  console.log('PASS Arcade, Advanced custom setup, same-track restart, throttle, cap and reload');
}
