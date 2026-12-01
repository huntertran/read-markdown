// Entry point of the webview bundle (dist/media/main.js). The wiring lives in app.ts, which tests load.
import './localization';
import * as l10n from '@vscode/l10n';
import { startPreview } from './app';

document.documentElement.style.setProperty('--rm-working-label', JSON.stringify(l10n.t('working')));
startPreview();
