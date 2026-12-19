import * as assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { shellHtml } from './preview';

// Run the browser entry point in a fresh window for each language. Several settings labels
// are initialized at import time, before the preview receives its first config message.
describe('preview localization', () => {
  for (const [locale, title, fillWidth, bars] of [
    ['en', 'Reading settings', 'Fill screen width', 'Bars only'],
    ['de', 'Leseeinstellungen', 'Volle Bildschirmbreite', 'Nur Balken'],
    ['es', 'Ajustes de lectura', 'Usar todo el ancho de la pantalla', 'Solo barras'],
    ['fr-ca', 'Paramètres de lecture', 'Utiliser toute la largeur de l’écran', 'Barres seulement'],
    ['vi', 'Cài đặt đọc', 'Dùng hết chiều rộng màn hình', 'Chỉ hiện vạch'],
    ['ja', '閲覧設定', '画面幅いっぱいに表示', 'バーのみ'],
    ['zh-cn', '阅读设置', '使用全部可用宽度', '仅显示侧边标记'],
  ]) {
    it(`shows ${locale} controls and keeps their setting values`, () => {
      const dom = new JSDOM(shellHtml(), { runScripts: 'outside-only', pretendToBeVisual: true });
      const { document } = dom.window;
      try {
        document.documentElement.lang = locale;
        if (locale !== 'en') {
          document.body.dataset.l10n = readFileSync(`l10n/bundle.l10n.${locale}.json`, 'utf8');
        }
        dom.window.acquireVsCodeApi = () => ({ getState() {}, setState() {}, postMessage() {} });
        dom.window.matchMedia = () => ({ matches: true }) as MediaQueryList;
        dom.window.ResizeObserver = class { observe() {} };
        dom.window.eval(readFileSync('dist/media/main.js', 'utf8'));

        assert.equal(document.querySelector('.rm-settings-title')?.textContent, title);
        assert.ok(document.querySelector('#rm-settings-panel-layout')?.textContent?.includes(fillWidth));
        assert.equal(document.querySelector('option[value="gutter"]')?.textContent, bars);
      } finally {
        dom.window.close();
      }
    });
  }
});
