import MarkdownIt, { type Token } from 'markdown-it';
import footnote from 'markdown-it-footnote';
import taskLists from 'markdown-it-task-lists';
import hljs from 'highlight.js/lib/common';
import type { SourceBlock } from '../diff/blockDiff';
import type { ListRange } from '../edit/rendered';
import type { Heading } from '../protocol';
import { createCachedHighlighter } from './highlightCache';
import { Slugger, headingText } from './headings';
import { neutralizeReservedAttributes, stampRawHtmlBlock } from './rawHtml';
import { resolveRawHtmlResources } from './rawHtmlResources';

export interface RenderOptions {
  /** Render ```mermaid fences as diagram placeholders. */
  mermaid: boolean;
  /**
   * Rewrites a relative resource path (e.g. image src) to a URL the webview can load.
   * Return undefined to keep the original value.
   */
  resolveResource?: (path: string) => string | undefined;
  /**
   * Render in-progress task items (`- [/] step`) as unchecked items flagged `data-task="active"`.
   * `false` leaves the marker as plain text, as on GitHub. Default: true.
   */
  activeTasks?: boolean;
}

export interface RenderResult {
  html: string;
  headings: Heading[];
  hasMermaid: boolean;
  /** Sorted, unique 0-based source lines that start a rendered block (`data-line`). */
  blockLines: number[];
  /** Top-level blocks (the elements with `data-line-end`) in document order, with their source text. */
  topBlocks: SourceBlock[];
  /**
   * Sorted 0-based start lines of the task list items rendered with a checkbox (the `data-line` of
   * `li.task-list-item`), in-progress items included. The host only toggles these lines.
   */
  taskLines: number[];
  /**
   * Every rendered list with at least two items, as the `data-line` of each item and the
   * `data-item-end` of the last: the host only reorders items of exactly such a list.
   */
  lists: ListRange[];
}

interface RenderEnv {
  options: RenderOptions;
  headings: Heading[];
  hasMermaid: boolean;
  blockLines: Set<number>;
  topBlocks: SourceBlock[];
  taskLines: number[];
  lists: ListRange[];
}

const FRONT_MATTER = /^---[ \t]*\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/;
const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const BLOCK_LEAVES = new Set(['fence', 'code_block', 'hr', 'html_block']);
const ALERT = /^\[!(note|tip|important|warning|caution)\][ \t]*/i;
const LINE_BREAK = /\r?\n/;
/** Characters that mark a task list item as in progress: `- [/] step`, `- [~] step`, `- [-] step`. */
export const ACTIVE_TASK_MARKERS = ['/', '~', '-'] as const;
const ACTIVE_TASK = /^\[[/~-]\] /;

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function getEnv(env: unknown): RenderEnv {
  return env as RenderEnv;
}

export function createMarkdownRenderer(l10n = { t: (message: string) => message }): (source: string, options: RenderOptions) => RenderResult {
  const md = MarkdownIt({ html: true, linkify: true, typographer: false });
  md.use(footnote);
  md.use(taskLists, { enabled: false, label: true });

  // In-progress task items (`- [/] step`, also `[~]` / `[-]`): an agent working through a plan marks
  // the steps it is on. Rewritten to `[ ] ` so the task-list plugin renders a normal unchecked
  // checkbox; the item is flagged with `data-task="active"` (the plugin overwrites `class`).
  md.core.ruler.before('github-task-lists', 'rm_task_active', (state) => {
    if (getEnv(state.env).options?.activeTasks === false) return;
    const tokens = state.tokens;
    for (let i = 2; i < tokens.length; i++) {
      const inline = tokens[i];
      if (inline.type !== 'inline' || tokens[i - 1].type !== 'paragraph_open' || tokens[i - 2].type !== 'list_item_open') continue;
      const first = inline.children?.[0];
      if (!ACTIVE_TASK.test(inline.content) || first?.type !== 'text' || !ACTIVE_TASK.test(first.content)) continue;
      inline.content = '[ ]' + inline.content.slice(3);
      first.content = '[ ]' + first.content.slice(3);
      tokens[i - 2].attrSet('data-task', 'active');
    }
  });

  // Source map: annotate every opening block token with its starting source line. Top-level
  // blocks also get their end line (exclusive) so the preview can edit them as raw source; their
  // ranges are disjoint, unlike nested blocks (list items, blockquote paragraphs).
  md.core.ruler.push('rm_source_map', (state) => {
    const env = getEnv(state.env);
    let lines: string[] | undefined;
    // Items of the lists being walked, innermost last (lists nest, items of a list do not interleave).
    const openLists: number[][] = [];
    const lastItemEnd: number[] = [];
    for (const token of state.tokens) {
      if (token.type === 'bullet_list_open' || token.type === 'ordered_list_open') {
        openLists.push([]);
        lastItemEnd.push(-1);
      } else if (token.type === 'bullet_list_close' || token.type === 'ordered_list_close') {
        const starts = openLists.pop();
        const end = lastItemEnd.pop();
        if (starts && starts.length > 1 && end !== undefined) env.lists.push({ starts, end });
      }
      if (!token.map || !token.block) continue;
      if (token.nesting === 1 || BLOCK_LEAVES.has(token.type)) {
        const line = token.map[0];
        token.attrSet('data-line', String(line));
        if (token.level === 0) {
          token.attrSet('data-line-end', String(token.map[1]));
          lines ??= state.src.split(LINE_BREAK);
          // Source text for diffing against another version (see `diff/blockDiff.ts`).
          const text = lines.slice(line, token.map[1]).join('\n').trimEnd();
          env.topBlocks?.push({ line, end: token.map[1], kind: token.type, text });
        }
        // List items get their own end line (not `data-line-end`, which marks editable top-level
        // blocks) so the preview can reorder them; it includes nested lists and trailing blanks.
        else if (token.type === 'list_item_open') {
          token.attrSet('data-item-end', String(token.map[1]));
          if (String(token.attrGet('class')).includes('task-list-item')) env.taskLines.push(line);
          // Same values as the attributes, so the host can tell a rendered list from a forged one.
          const items = openLists[openLists.length - 1];
          if (items) {
            items.push(line);
            lastItemEnd[lastItemEnd.length - 1] = token.map[1];
          }
        }
        env.blockLines?.add(line);
      }
    }
  });

  // Heading ids + outline.
  md.core.ruler.push('rm_headings', (state) => {
    const env = getEnv(state.env);
    const slugger = new Slugger();
    const tokens = state.tokens;
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (token.type !== 'heading_open') continue;
      const inline = tokens[i + 1];
      const text = inline && inline.type === 'inline' ? headingText(inline) : '';
      const slug = slugger.slug(text);
      token.attrSet('id', slug);
      // Only top-level headings participate in the outline (not those inside blockquotes/lists).
      if (token.level === 0) {
        env.headings?.push({ level: Number(token.tag.slice(1)), text, slug, line: token.map ? token.map[0] : 0 });
      }
    }
  });

  // GitHub alerts: > [!NOTE] / [!TIP] / [!IMPORTANT] / [!WARNING] / [!CAUTION]
  const alertTitles: Record<string, string> = {
    note: l10n.t('Note'),
    tip: l10n.t('Tip'),
    important: l10n.t('Important'),
    warning: l10n.t('Warning'),
    caution: l10n.t('Caution'),
  };
  md.core.ruler.push('rm_alerts', (state) => {
    const tokens = state.tokens;
    for (let i = 0; i < tokens.length - 2; i++) {
      if (tokens[i].type !== 'blockquote_open' || tokens[i + 1].type !== 'paragraph_open') continue;
      const inline = tokens[i + 2];
      const first = inline.children?.[0];
      const m = first?.type === 'text' ? ALERT.exec(first.content) : null;
      if (!m || !first || !inline.children) continue;
      const kind = m[1].toLowerCase();
      tokens[i].attrJoin('class', `rm-alert rm-alert-${kind}`);
      first.content = first.content.slice(m[0].length);
      if (!first.content) {
        inline.children.shift();
        const next = inline.children[0];
        if (next && (next.type === 'softbreak' || next.type === 'hardbreak')) inline.children.shift();
      }
      const title = new state.Token('html_inline', '', 0);
      title.content = `<span class="rm-alert-title">${escapeHtml(alertTitles[kind])}</span>`;
      inline.children.unshift(title);
    }
  });

  md.renderer.rules.fence = (tokens, idx, _options, rawEnv) => {
    const env = getEnv(rawEnv);
    const token = tokens[idx];
    const info = token.info ? md.utils.unescapeAll(token.info).trim() : '';
    const lang = info.split(/\s+/)[0] ?? '';
    const lines = lineAttrs(token);

    if (lang.toLowerCase() === 'mermaid' && env.options?.mermaid) {
      env.hasMermaid = true;
      return `<div class="rm-mermaid"${lines}><pre class="mermaid">${escapeHtml(token.content)}</pre></div>\n`;
    }

    const language = lang && hljs.getLanguage(lang) ? lang : '';
    const body = language ? safeHighlight(token.content, language) : escapeHtml(token.content);
    const langAttr = lang ? ` data-lang="${escapeHtml(lang)}"` : '';
    const cls = language ? ` class="hljs language-${escapeHtml(language)}"` : ' class="hljs"';
    return `<pre class="rm-code"${lines}${langAttr}><code${cls}>${body}</code></pre>\n`;
  };

  md.renderer.rules.code_block = (tokens, idx) => {
    const token = tokens[idx];
    return `<pre class="rm-code"${lineAttrs(token)}><code class="hljs">${escapeHtml(token.content)}</code></pre>\n`;
  };

  // Raw HTML from the document must not carry the attributes the renderer and webview trust (see rawHtml.ts).
  // The renderer's own markup (line attributes, task checkboxes, alerts, ...) does not use these rules.
  const defaultHtmlBlock = md.renderer.rules.html_block ?? ((tokens, idx) => tokens[idx].content);
  // A block's first tag is stamped with its line attributes AFTER neutralizing (never before: the renderer's own
  // attributes must not pass through the filter), so track changes can find the element.
  // Media URLs (`<img src>`, `srcset`, `poster`) are resolved like Markdown image sources BEFORE neutralizing: in a
  // tag the resolver's regex misreads, the inserted `"` + URL path can become attribute names (`/` separates them),
  // so the filter must see the final text.
  md.renderer.rules.html_block = (tokens, idx, options, rawEnv, self) =>
    stampRawHtmlBlock(
      neutralizeReservedAttributes(rawHtmlResources(defaultHtmlBlock(tokens, idx, options, rawEnv, self), rawEnv)),
      lineAttrs(tokens[idx]),
    );
  const defaultHtmlInline = md.renderer.rules.html_inline ?? ((tokens, idx) => tokens[idx].content);
  md.renderer.rules.html_inline = (tokens, idx, options, rawEnv, self) =>
    neutralizeReservedAttributes(rawHtmlResources(defaultHtmlInline(tokens, idx, options, rawEnv, self), rawEnv));

  const defaultImage = md.renderer.rules.image;
  md.renderer.rules.image = (tokens, idx, options, rawEnv, self) => {
    const env = getEnv(rawEnv);
    rewriteAttr(tokens[idx], 'src', env.options?.resolveResource);
    return defaultImage(tokens, idx, options, rawEnv, self);
  };

  // Keep the original href in data-href so the webview can resolve relative links via the extension.
  const defaultLinkOpen = md.renderer.rules.link_open ?? ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));
  md.renderer.rules.link_open = (tokens, idx, options, rawEnv, self) => {
    const href = tokens[idx].attrGet('href');
    if (href !== null) tokens[idx].attrSet('data-href', String(href));
    return defaultLinkOpen(tokens, idx, options, rawEnv, self);
  };

  return (source: string, options: RenderOptions): RenderResult => {
    const env: RenderEnv = { options, headings: [], hasMermaid: false, blockLines: new Set(), topBlocks: [], taskLines: [], lists: [] };
    let prefix = '';
    const fm = FRONT_MATTER.exec(source);
    if (fm) {
      // Replace front matter with blank lines so source line numbers stay aligned.
      const lineCount = fm[0].split(/\r?\n/).length - 1;
      source = '\n'.repeat(lineCount) + source.slice(fm[0].length);
      // Without a trailing newline the closing `---` line is not counted by lineCount.
      const end = /\n$/.test(fm[0]) ? lineCount : lineCount + 1;
      prefix = `<details class="rm-frontmatter" data-line="0" data-line-end="${end}"><summary>${escapeHtml(l10n.t('Front matter'))}</summary><pre class="rm-code"><code class="hljs language-yaml">${safeHighlight(fm[1], 'yaml')}</code></pre></details>\n`;
      env.blockLines.add(0);
      env.topBlocks.push({ line: 0, end, kind: 'front_matter', text: fm[1] });
    }
    const html = prefix + md.render(source, env as unknown as Record<string, unknown>);
    return {
      html,
      headings: env.headings,
      hasMermaid: env.hasMermaid,
      blockLines: [...env.blockLines].sort((a, b) => a - b),
      // Front matter is pushed after the body blocks; keep document order.
      topBlocks: env.topBlocks.sort((a, b) => a.line - b.line),
      taskLines: env.taskLines.sort((a, b) => a - b),
      lists: env.lists,
    };
  };
}

/** ` data-line="…"` (and ` data-line-end="…"` for top-level blocks) for manually rendered tokens. */
function lineAttrs(token: Token): string {
  const line = token.attrGet('data-line');
  const end = token.attrGet('data-line-end');
  return (line !== null ? ` data-line="${line}"` : '') + (end !== null ? ` data-line-end="${end}"` : '');
}

// Only fences with an explicit, known language are highlighted (no auto-detection), so the output is
// a function of language + code alone: that is the cache key.
const highlightCached = createCachedHighlighter((code, language) => hljs.highlight(code, { language, ignoreIllegals: true }).value);

function safeHighlight(code: string, language: string): string {
  try {
    return highlightCached(code, language);
  } catch {
    return escapeHtml(code);
  }
}

/** The webview URL of a relative resource path, or undefined to keep `url` (absolute, fragment, unresolvable). */
function resolveUrl(url: string, resolve: RenderOptions['resolveResource']): string | undefined {
  if (!resolve || !url || url.startsWith('#') || url.startsWith('//') || HAS_SCHEME.test(url)) return undefined;
  return resolve(url) || undefined;
}

function rewriteAttr(token: Token, attr: string, resolve: RenderOptions['resolveResource']): void {
  const value = token.attrGet(attr);
  if (value === null) return;
  const resolved = resolveUrl(String(value), resolve);
  if (resolved) token.attrSet(attr, resolved);
}

function rawHtmlResources(html: string, rawEnv: unknown): string {
  const resolve = getEnv(rawEnv).options?.resolveResource;
  return resolve ? resolveRawHtmlResources(html, (url) => resolveUrl(url, resolve)) : html;
}
