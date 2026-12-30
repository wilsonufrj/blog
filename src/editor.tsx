import { Editor, Node, mergeAttributes } from '@tiptap/core'
import Blockquote from '@tiptap/extension-blockquote'
import Bold from '@tiptap/extension-bold'
import CodeBlock from '@tiptap/extension-code-block'
import Document from '@tiptap/extension-document'
import Italic from '@tiptap/extension-italic'
import Link from '@tiptap/extension-link'
import { BulletList, ListItem, OrderedList } from '@tiptap/extension-list'
import Paragraph from '@tiptap/extension-paragraph'
import Text from '@tiptap/extension-text'
import TextAlign from '@tiptap/extension-text-align'
import { TextStyleKit } from '@tiptap/extension-text-style'
import Underline from '@tiptap/extension-underline'
import { Dropcursor, Gapcursor, Placeholder, UndoRedo } from '@tiptap/extensions'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Icon } from './icons'
import { htmlToMarkdown, renderMarkdown } from './markdown'
import { api, blogName, emptyPost, errorMessage } from './model'
import type { Post, PostFields } from './model'

const Heading = Node.create({
  name: 'heading',
  group: 'block',
  content: 'inline*',
  defining: true,
  addAttributes: () => ({ level: { default: 2, rendered: false } }),
  parseHTML: () => [1, 2, 3, 4, 5, 6].map((level) => ({ tag: `h${level}`, attrs: { level } })),
  renderHTML: ({ node, HTMLAttributes }) => [`h${node.attrs.level}`, HTMLAttributes, 0],
})

const Image = Node.create({
  name: 'image',
  group: 'block',
  draggable: true,
  addAttributes: () => ({ src: {}, alt: { default: '' }, title: { default: null } }),
  parseHTML: () => [{ tag: 'img[src]' }],
  renderHTML: ({ HTMLAttributes }) => ['img', mergeAttributes(HTMLAttributes)],
})

const extensions = [
  Document, Paragraph, Text, Heading, Image, Bold, Italic, Underline, Blockquote, CodeBlock, BulletList, OrderedList,
  ListItem, UndoRedo, Dropcursor, Gapcursor, TextStyleKit, TextAlign.configure({ types: ['heading', 'paragraph'] }),
  Link.configure({ openOnClick: false, defaultProtocol: 'https', HTMLAttributes: { target: null, rel: null } }),
  Placeholder.configure({ placeholder: 'Comece a escrever aqui…' }),
]

type Draft = { fields: PostFields; html: string }
type Media = 'link' | 'imagem'

function loadDraft(key: string): Draft | undefined {
  try {
    const data = localStorage.getItem(key)
    return data ? JSON.parse(data) as Draft : undefined
  } catch {
    return undefined
  }
}

function readAsBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'))
    reader.readAsDataURL(file)
  })
}

async function upload(file: File) {
  if (file.size > 5 * 1024 * 1024 || !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
    throw new Error('Escolha uma imagem PNG, JPG, WebP ou GIF com até 5 MB.')
  }
  const data = await readAsBase64(file)
  const result = await api<{ url: string }>('/api/uploads', { method: 'POST', data: { type: file.type, data } })
  return result.url
}

function ToolButton({ title, active, children, action }: {
  title: string; active?: boolean; children: ReactNode; action: () => void
}) {
  return <button type="button" className="tool-button" title={title} aria-label={title} aria-pressed={active}
    onMouseDown={(event) => event.preventDefault()} onClick={action}>{children}</button>
}

function Toolbar({ editor, onMedia }: { editor: Editor; onMedia: (kind: Media) => void }) {
  const style = editor.getAttributes('textStyle')
  const heading = editor.isActive('heading') ? `h${editor.getAttributes('heading').level}` : 'p'
  const sizes = [12, 14, 16, 18, 20, 24, 28, 32, 40]
  return <div className="toolbar" role="group" aria-label="Formatação">
    <div className="tool-group">
      <select aria-label="Estilo do parágrafo" value={heading} onChange={(event) => {
        const value = event.target.value
        if (value === 'p') editor.chain().focus().setParagraph().run()
        else editor.chain().focus().setNode('heading', { level: Number(value.slice(1)) }).run()
      }}>
        <option value="p">Parágrafo</option>
        {[1, 2, 3, 4, 5, 6].map((level) => <option key={level} value={`h${level}`}>Título {level}</option>)}
      </select>
      <select aria-label="Fonte" value={style.fontFamily || ''} onChange={(event) => {
        const value = event.target.value
        if (value) editor.chain().focus().setFontFamily(value).run()
        else editor.chain().focus().unsetFontFamily().run()
      }}>
        <option value="">Fonte</option>
        <option value="Georgia">Georgia</option>
        <option value="Arial">Arial</option>
        <option value="Prompt">Prompt</option>
        <option value="Times New Roman">Times New Roman</option>
        <option value="Courier New">Courier New</option>
      </select>
      <select aria-label="Tamanho da fonte" value={style.fontSize || ''} onChange={(event) => {
        const value = event.target.value
        if (value) editor.chain().focus().setFontSize(value).run()
        else editor.chain().focus().unsetFontSize().run()
      }}>
        <option value="">Tamanho</option>
        {sizes.map((size) => <option key={size} value={`${size}px`}>{size} px</option>)}
      </select>
      <label className="color-tool" title="Cor do texto">
        <span aria-hidden="true">A</span>
        <input aria-label="Cor do texto" type="color" defaultValue="#2345cb"
          onInput={(event) => editor.chain().setColor(event.currentTarget.value).run()} />
      </label>
      <select aria-label="Alinhamento" value={editor.getAttributes(heading === 'p' ? 'paragraph' : 'heading').textAlign || ''}
        onChange={(event) => {
          const value = event.target.value
          if (value) editor.chain().focus().setTextAlign(value).run()
          else editor.chain().focus().unsetTextAlign().run()
        }}>
        <option value="">Alinhar</option>
        <option value="left">Esquerda</option>
        <option value="center">Centro</option>
        <option value="right">Direita</option>
        <option value="justify">Justificado</option>
      </select>
    </div>
    <div className="tool-group">
      <ToolButton title="Negrito" active={editor.isActive('bold')} action={() => editor.chain().focus().toggleBold().run()}><b>B</b></ToolButton>
      <ToolButton title="Itálico" active={editor.isActive('italic')} action={() => editor.chain().focus().toggleItalic().run()}><i>I</i></ToolButton>
      <ToolButton title="Sublinhado" active={editor.isActive('underline')} action={() => editor.chain().focus().toggleUnderline().run()}><u>U</u></ToolButton>
      <ToolButton title="Lista com marcadores" active={editor.isActive('bulletList')} action={() => editor.chain().focus().toggleBulletList().run()}><Icon name="list" /></ToolButton>
      <ToolButton title="Lista numerada" active={editor.isActive('orderedList')} action={() => editor.chain().focus().toggleOrderedList().run()}><Icon name="numberedList" /></ToolButton>
      <ToolButton title="Citação" active={editor.isActive('blockquote')} action={() => editor.chain().focus().toggleBlockquote().run()}><Icon name="quote" /></ToolButton>
      <ToolButton title="Bloco de código" active={editor.isActive('codeBlock')} action={() => editor.chain().focus().toggleCodeBlock().run()}><Icon name="code" /></ToolButton>
    </div>
    <div className="tool-group">
      <ToolButton title="Adicionar link" active={editor.isActive('link')} action={() => onMedia('link')}><Icon name="link" /></ToolButton>
      <ToolButton title="Adicionar imagem" action={() => onMedia('imagem')}><Icon name="image" /></ToolButton>
      <ToolButton title="Desfazer" action={() => editor.chain().focus().undo().run()}><Icon name="undo" /></ToolButton>
      <ToolButton title="Refazer" action={() => editor.chain().focus().redo().run()}><Icon name="redo" /></ToolButton>
    </div>
  </div>
}

function MediaDialog({ kind, initialUrl, onClose, onInsert, onRemove }: {
  kind: Media
  initialUrl: string
  onClose: () => void
  onInsert: (url: string, description: string) => void
  onRemove: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [url, setUrl] = useState(initialUrl)
  const [description, setDescription] = useState('')
  const [file, setFile] = useState<File>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const image = kind === 'imagem'
  useEffect(() => { dialog.current?.showModal() }, [])

  function close() {
    dialog.current?.close()
    onClose()
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setPending(true)
    setError('')
    try {
      const source = file ? await upload(file) : url.trim()
      const valid = image ? /^https?:\/\/[^\s]+$/i.test(source) || source.startsWith('/uploads/')
        : /^(https?:\/\/|mailto:)[^\s]+$/i.test(source) || /^\/(?!\/)[^\s]*$/.test(source)
      if (!valid) throw new Error('Insira um endereço válido.')
      close()
      onInsert(source, description.trim())
    } catch (cause) {
      setError(errorMessage(cause))
      setPending(false)
    }
  }

  return <dialog ref={dialog} onCancel={(event) => {
    event.preventDefault()
    if (!pending) close()
  }} className="media-dialog">
    <form onSubmit={submit}>
      <h2>{image ? 'Adicionar imagem' : initialUrl ? 'Editar link' : 'Adicionar link'}</h2>
      <label>Endereço <input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://…" inputMode="url" disabled={Boolean(file)} autoFocus /></label>
      {image && <label>Ou envie um arquivo <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(event) => setFile(event.target.files?.[0])} /></label>}
      <label>{image ? 'Descrição da imagem' : 'Texto do link, se não houver seleção'}
        <input value={description} onChange={(event) => setDescription(event.target.value)} />
      </label>
      {error && <p className="feedback error" role="alert">{error}</p>}
      <div className="dialog-actions">
        {initialUrl && <button type="button" className="button button-outline" onClick={() => { close(); onRemove() }}>Remover link</button>}
        <button type="button" className="button button-outline" disabled={pending} onClick={close}>Cancelar</button>
        <button className="button button-primary" disabled={pending}>{pending ? 'Enviando…' : 'Inserir'}</button>
      </div>
    </form>
  </dialog>
}

function EditorForm({ post }: { post?: Post }) {
  const draftKey = `margem:draft:${post?.slug || 'new'}`
  const [draft] = useState(() => loadDraft(draftKey))
  const [fields, setFields] = useState<PostFields>(() => {
    const { title, subtitle, intro, category, cover = '' } = draft?.fields || post || emptyPost
    return { title, subtitle, intro, category, cover }
  })
  const [html, setHtml] = useState(() => draft?.html || (post ? renderMarkdown(post.markdown) : ''))
  const [editor, setEditor] = useState<Editor>()
  const editorHost = useRef<HTMLDivElement>(null)
  const initialHtml = useRef(html)
  const [tab, setTab] = useState<'write' | 'preview'>('write')
  const [media, setMedia] = useState<Media>()
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [coverPending, setCoverPending] = useState(false)
  const [, refresh] = useState(0)

  useEffect(() => {
    const instance = new Editor({
      element: editorHost.current!,
      extensions,
      content: initialHtml.current,
      editorProps: { attributes: { class: 'prose editor-content', 'aria-label': 'Conteúdo da postagem', role: 'textbox', 'aria-multiline': 'true' } },
      onUpdate: ({ editor: instance }) => setHtml(instance.getHTML()),
      onTransaction: () => refresh((count) => count + 1),
    })
    setEditor(instance)
    return () => instance.destroy()
  }, [])

  function update<K extends keyof PostFields>(field: K, value: PostFields[K]) {
    setFields((current) => ({ ...current, [field]: value }))
  }

  function saveDraft() {
    setError('')
    try {
      localStorage.setItem(draftKey, JSON.stringify({ fields, html }))
      setStatus('Rascunho salvo neste navegador.')
    } catch {
      setError('Não foi possível salvar o rascunho neste navegador.')
    }
  }

  function exportMarkdown() {
    const date = post?.date || new Date().toISOString()
    const metadata = Object.entries({ ...fields, date }).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join('\n')
    const blob = new Blob([`---\n${metadata}\n---\n\n${htmlToMarkdown(html)}\n`], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${post?.slug || fields.title.trim().replace(/[^\p{L}\d]+/gu, '-').toLowerCase() || 'postagem'}.md`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function publish(event: FormEvent) {
    event.preventDefault()
    setError('')
    setStatus('')
    const markdown = htmlToMarkdown(html)
    if (editor?.isEmpty || !markdown.trim()) {
      setError('Escreva o conteúdo da postagem antes de publicar.')
      setTab('write')
      return
    }
    setSubmitting(true)
    try {
      const published = await api<Post>(post ? `/api/admin/posts/${post.slug}` : '/api/admin/posts', {
        method: post ? 'PUT' : 'POST', data: { ...fields, markdown },
      })
      try { localStorage.removeItem(draftKey) } catch { /* Browser storage can be unavailable. */ }
      window.location.assign(`/publicacoes/${published.slug}`)
    } catch (cause) {
      setError(errorMessage(cause))
      setSubmitting(false)
    }
  }

  async function addCover(file: File) {
    setError('')
    setCoverPending(true)
    try {
      update('cover', await upload(file))
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setCoverPending(false)
    }
  }

  function insertMedia(url: string, description: string) {
    if (!editor) return
    if (media === 'imagem') {
      editor.chain().focus().setTextSelection(editor.state.selection.to)
        .insertContent({ type: 'image', attrs: { src: url, alt: description } }).run()
    } else if (editor.state.selection.empty && !editor.isActive('link')) {
      editor.chain().focus().insertContent({ type: 'text', text: description || url, marks: [{ type: 'link', attrs: { href: url } }] }).run()
    } else {
      editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
    }
  }

  return <>
    <form onSubmit={publish} className="editor-form">
      <div className="form-head">
        <div>
          <p className="eyebrow"><span className="eyebrow-dot" /> Área de criação</p>
          <h1>{post ? 'Editar postagem' : 'Nova postagem'}</h1>
        </div>
        <div className="form-actions">
          <button type="button" className="button button-outline" onClick={saveDraft}>Salvar rascunho</button>
          <button className="button button-primary" disabled={submitting || coverPending}>{submitting ? 'Salvando…' : post ? 'Salvar alterações' : 'Publicar'} <Icon name="arrowUpRight" size={17} /></button>
        </div>
      </div>
      {error && <p className="feedback error" role="alert">{error}</p>}
      {status && <p className="feedback success" role="status">{status}</p>}
      <div className="editor-fields panel">
        <label>Título <input required maxLength={130} value={fields.title} onChange={(event) => update('title', event.target.value)} placeholder="Título da postagem" /></label>
        <label>Subtítulo <input required maxLength={180} value={fields.subtitle} onChange={(event) => update('subtitle', event.target.value)} placeholder="Uma frase que complemente o título" /></label>
        <label className="wide-field">Introdução <textarea required maxLength={420} value={fields.intro} onChange={(event) => update('intro', event.target.value)} placeholder="Um breve resumo para a lista de publicações" rows={2} /></label>
        <label>Categoria
          <select value={fields.category} onChange={(event) => update('category', event.target.value as PostFields['category'])}>
            <option value="artigo">Artigo</option><option value="experimento">Experimento</option>
          </select>
        </label>
        <div className="cover-field">
          <label>Imagem de capa <input value={fields.cover || ''} maxLength={2000} onChange={(event) => update('cover', event.target.value)} placeholder="https://…" /></label>
          <label className="button button-outline file-button">
            <Icon name="upload" size={16} /><span>{coverPending ? 'Enviando…' : 'Enviar imagem'}</span>
            <input type="file" aria-label="Enviar imagem de capa" disabled={coverPending} accept="image/png,image/jpeg,image/webp,image/gif" onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) void addCover(file)
            }} />
          </label>
        </div>
      </div>
      <section className="editor-panel panel" aria-label="Conteúdo">
        <div className="editor-tabs">
          <div className="filters" role="group" aria-label="Modo do editor">
            <button type="button" onClick={() => setTab('write')} className={tab === 'write' ? 'selected' : ''} aria-pressed={tab === 'write'}>Escrever</button>
            <button type="button" onClick={() => setTab('preview')} className={tab === 'preview' ? 'selected' : ''} aria-pressed={tab === 'preview'}>Prévia</button>
          </div>
          <button type="button" className="text-link" onClick={exportMarkdown}><Icon name="download" size={17} /> Baixar .md</button>
        </div>
        <div hidden={tab !== 'write'}>
          {editor && <Toolbar editor={editor} onMedia={setMedia} />}
          <div ref={editorHost} />
        </div>
        {tab === 'preview' && <div className="editor-preview">
          <h2>{fields.title || 'Título da postagem'}</h2>
          {fields.subtitle && <p className="article-subtitle">{fields.subtitle}</p>}
          {fields.intro && <p className="article-intro">{fields.intro}</p>}
          {fields.cover && /^(https?:\/\/|\/(?:uploads|images)\/)/i.test(fields.cover) && <img className="article-cover" src={fields.cover} alt="" />}
          <div className="prose" dangerouslySetInnerHTML={{ __html: renderMarkdown(htmlToMarkdown(html)) }} />
        </div>}
      </section>
    </form>
    {editor && media && <MediaDialog key={media} kind={media}
      initialUrl={media === 'link' ? editor.getAttributes('link').href || '' : ''}
      onClose={() => setMedia(undefined)} onInsert={insertMedia}
      onRemove={() => editor.chain().focus().extendMarkRange('link').unsetLink().run()} />}
  </>
}

export function EditorPage({ slug }: { slug?: string }) {
  const [post, setPost] = useState<Post>()
  const [error, setError] = useState('')

  useEffect(() => {
    document.title = `${slug ? 'Editar' : 'Nova'} postagem · ${blogName}`
    if (!slug) return
    let active = true
    api<Post>(`/api/admin/posts/${encodeURIComponent(slug)}`)
      .then((existing) => { if (active) setPost(existing) })
      .catch((cause) => { if (active) setError(errorMessage(cause)) })
    return () => { active = false }
  }, [slug])

  return <main className="shell editor-page">
    {error ? <p className="feedback error" role="alert">{error}</p> : slug && !post ?
      <p className="feedback" role="status">Carregando postagem…</p> : <EditorForm post={post} />}
  </main>
}
