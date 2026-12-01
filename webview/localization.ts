import * as l10n from '@vscode/l10n';

// VS Code selects the bundle for its display language on the extension host.
const bundle = document.body.dataset.l10n;
if (bundle) l10n.config({ contents: bundle });
