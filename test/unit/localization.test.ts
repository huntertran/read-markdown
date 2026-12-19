import * as assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { previewLanguageFor } from '../../src/config/values';
import { PREVIEW_LOCALES } from '../../src/protocol';

function messages(path: string): Record<string, string> {
  return JSON.parse(readFileSync(path, 'utf8')) as Record<string, string>;
}

describe('preview language', () => {
  it('matches regional display languages and falls back to English for unsupported locales', () => {
    for (const locale of PREVIEW_LOCALES) assert.equal(previewLanguageFor(locale), locale);
    for (const [locale, expected] of Object.entries({
      fr: 'fr-ca', 'fr-CA': 'fr-ca', 'fr-FR': 'fr-ca', 'es-MX': 'es', 'de-AT': 'de',
      'ja-JP': 'ja', 'vi-VN': 'vi', 'zh-Hans-CN': 'zh-cn', 'zh-TW': 'en', 'pt-BR': 'en', '': 'en',
    })) assert.equal(previewLanguageFor(locale), expected, locale);
  });

  const english = messages('package.nls.json');
  // Runtime keys are the English messages themselves. All locales must cover the same set.
  const keys = Object.keys(messages('l10n/bundle.l10n.zh-cn.json')).sort();
  for (const locale of PREVIEW_LOCALES) {
    if (locale === 'en') continue;
    it(`preserves the manifest keys, settings links and runtime placeholders in ${locale}`, () => {
      const manifest = messages(`package.nls.${locale}.json`);
      const bundle = messages(`l10n/bundle.l10n.${locale}.json`);
      assert.deepEqual(Object.keys(manifest).sort(), Object.keys(english).sort());
      assert.deepEqual(Object.keys(bundle).sort(), keys);
      const links = (s: string) => s.match(/#readMarkdown\.[\w.]+#/g)?.sort();
      const placeholders = (s: string) => s.match(/\{\d+\}/g)?.sort();
      for (const [key, value] of Object.entries(manifest)) {
        assert.ok(value.trim(), key);
        assert.deepEqual(links(value), links(english[key]), key);
      }
      for (const [key, value] of Object.entries(bundle)) {
        assert.ok(value.trim(), key);
        assert.deepEqual(placeholders(value), placeholders(key), key);
      }
    });
  }

  it('ships Canadian French for the VS Code fr language pack', () => {
    for (const stem of ['package.nls', 'l10n/bundle.l10n']) {
      assert.deepEqual(messages(`${stem}.fr.json`), messages(`${stem}.fr-ca.json`));
    }
  });
});
