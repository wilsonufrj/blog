import DOMPurify from 'dompurify'
import { marked } from 'marked'

const typographyStyles = ['color', 'font-family', 'font-size', 'text-align']
DOMPurify.addHook('uponSanitizeAttribute', (_node, attribute) => {
  if (attribute.attrName !== 'style') return
  const style = document.createElement('span').style
  style.cssText = attribute.attrValue
  attribute.attrValue = typographyStyles
    .map((name) => [name, style.getPropertyValue(name)] as const)
    .filter(([name, value]) => value && (name === 'color' ? !/^var\(/i.test(value) : !/[()]/.test(value)))
    .map(([name, value]) => `${name}: ${value}`)
    .join('; ')
  attribute.keepAttr = Boolean(attribute.attrValue)
})

export function renderMarkdown(markdown: string) {
  return DOMPurify.sanitize(marked.parse(markdown, { async: false }), {
    ALLOWED_TAGS: ['a', 'b', 'blockquote', 'br', 'code', 'del', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i', 'img', 'li', 'ol', 'p', 'pre', 's', 'span', 'strong', 'table', 'tbody', 'td', 'th', 'thead', 'tr', 'u', 'ul'],
    ALLOWED_ATTR: ['alt', 'href', 'src', 'start', 'style', 'title'],
    ALLOW_DATA_ATTR: false,
  })
}

export function htmlToMarkdown(html: string) {
  const documentBody = new DOMParser().parseFromString(html, 'text/html').body
  return [...documentBody.children].filter((element) => element.outerHTML !== '<p></p>').map((element) => {
    const textOnly = element.children.length === 0
    const text = (element.textContent || '').replace(/[\\`*_[\]{}()<>#~!>|&-]/g, '\\$&')
    if (!element.hasAttribute('style') && textOnly && text.trim() && !/^\s*\d+\.\s/.test(text)) {
      if (element.tagName === 'P') return text
      if (/^H[1-6]$/.test(element.tagName)) return `${'#'.repeat(Number(element.tagName[1]))} ${text}`
    }
    if (element.tagName === 'PRE' && element.querySelector('code')) {
      const code = element.textContent || ''
      const length = Math.max(3, ...[...code.matchAll(/`+/g)].map((run) => run[0].length + 1))
      const fence = '`'.repeat(length)
      return `${fence}\n${code}\n${fence}`
    }
    return element.outerHTML
  }).join('\n\n')
}
