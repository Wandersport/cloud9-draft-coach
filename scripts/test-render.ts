import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { compileFunction } from 'node:vm'
import { build, stop } from 'esbuild'

type Coaching = typeof import('../src/coaching.tsx')

// Capture the real entry point's initial render without a browser or a client DOM.
export async function renderWorkspace() {
  const project = fileURLToPath(new URL('../', import.meta.url))
  const root = { html: '' }
  const output = { exports: {} as Coaching }
  try {
    const result = await build({
      stdin: {
        contents: `import './src/main.tsx'; export * from './src/coaching.tsx'`,
        resolveDir: project,
      },
      bundle: true,
      write: false,
      platform: 'node',
      packages: 'external',
      jsx: 'automatic',
      loader: { '.css': 'empty' },
      plugins: [{
        name: 'capture-react-root',
        setup(plugin) {
          plugin.onResolve({ filter: /^react-dom\/client$/ }, () => ({ path: 'root', namespace: 'test' }))
          plugin.onLoad({ filter: /^root$/, namespace: 'test' }, () => ({ resolveDir: project, contents: `
            import { renderToStaticMarkup } from 'react-dom/server';
            export const createRoot = target => ({ render(element) { target.html = renderToStaticMarkup(element); } });
          ` }))
        },
      }],
    })
    compileFunction(result.outputFiles[0].text, ['require', 'module', 'document'])(
      createRequire(import.meta.url), output, { getElementById: (id: string) => id === 'root' ? root : null },
    )
    return { html: root.html, ...output.exports }
  } finally {
    await stop()
  }
}

export type HtmlElement = {
  tag: string
  attrs: Record<string, string>
  children: (HtmlElement | string)[]
}

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decode = (value: string) => value.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (original, entity: string) => {
  if (entity.startsWith('#x')) return String.fromCodePoint(parseInt(entity.slice(2), 16))
  if (entity.startsWith('#')) return String.fromCodePoint(Number(entity.slice(1)))
  return entities[entity] ?? original
})
const voidElements = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'])

// Read explicitly nested generated markup, including React SVG and HTML entities.
export function readHtml(html: string): HtmlElement {
  const root: HtmlElement = { tag: '#document', attrs: {}, children: [] }
  const stack = [root]
  const tokens = /<!--[^]*?-->|<!doctype[^>]*>|<\/?[a-z][\w:-]*(?:"[^"]*"|'[^']*'|[^'"<>])*>|[^<]+|</gi
  for (const [token] of html.matchAll(tokens)) {
    const parent = stack.at(-1)!
    if (token.startsWith('<!')) continue
    if (token.startsWith('</')) {
      const closing = token.slice(2, -1).trim().toLowerCase()
      if (parent.tag !== closing) throw new Error(`Unexpected closing tag ${closing} inside ${parent.tag}`)
      stack.pop()
      continue
    }
    const open = /^<([\w:-]+)([\s\S]*)>$/.exec(token)
    if (!open) {
      parent.children.push(decode(token))
      continue
    }
    const [, name, attributes] = open
    const tag = name.toLowerCase()
    const attrs = Object.fromEntries([...attributes.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)]
      .map(([, key, quoted, single, bare]) => [key.toLowerCase(), decode(quoted ?? single ?? bare ?? '')]))
    const element = { tag, attrs, children: [] }
    parent.children.push(element)
    if (!voidElements.has(tag) && !token.endsWith('/>')) stack.push(element)
  }
  if (stack.length !== 1) throw new Error(`Unclosed element ${stack.at(-1)!.tag}`)
  return root
}

export function elements(root: HtmlElement, predicate: (element: HtmlElement) => boolean): HtmlElement[] {
  return root.children.flatMap(child => typeof child === 'string' ? [] : [
    ...(predicate(child) ? [child] : []), ...elements(child, predicate),
  ])
}

export function content(root: HtmlElement): string {
  return root.children.map(child => typeof child === 'string' ? child : content(child)).join('').replace(/\s+/g, ' ').trim()
}

export function labelText(root: HtmlElement): string {
  return root.children.map(child => {
    if (typeof child === 'string') return child
    if (child.attrs['aria-hidden'] === 'true' || ['input', 'select', 'textarea'].includes(child.tag)) return ''
    return labelText(child)
  }).join('').replace(/\s+/g, ' ').trim()
}
