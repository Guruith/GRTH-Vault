// Renders the static PNG icons the manifest points at.
const { chromium } = require("playwright");
const mark = (color = "#2ec27e") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 144"><rect width="144" height="144" rx="22" fill="#15171c"/><rect x="8" y="8" width="128" height="128" rx="18" fill="none" stroke="${color}" stroke-width="6"/><path d="M40 76 L62 98 L106 50" fill="none" stroke="${color}" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const line = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><path d="M4 10.5 L8.5 15 L16 6" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const icons = [
  ["category", line, 28], ["action", line, 20],
  ["plugin", mark(), 256], ["key", mark("#8a8f98"), 72],
];
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const [name, svg, size] of icons) {
    for (const [suffix, s] of [["", size], ["@2x", size * 2]]) {
      await page.setViewportSize({ width: s, height: s });
      await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace("<svg ", `<svg width="${s}" height="${s}" `)}</body></html>`);
      await page.screenshot({ path: `com.grth.habit-counter.sdPlugin/imgs/${name}${suffix}.png`, omitBackground: true });
    }
  }
  await browser.close();
})();
