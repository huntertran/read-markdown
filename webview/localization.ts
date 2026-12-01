import * as l10n from '@vscode/l10n';

// The extension host supplies the bundle for the selected preview language.
const bundle = document.body.dataset.l10n;
if (bundle) l10n.config({ contents: bundle });
