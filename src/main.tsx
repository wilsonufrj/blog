import { lazy, Suspense, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/prompt/latin-400.css'
import '@fontsource/prompt/latin-500.css'
import '@fontsource/prompt/latin-600.css'
import { Icon } from './icons'
import { renderMarkdown } from './markdown'
import { api, blogName, categories, errorMessage, formatDate } from './model'
import type { Category, Post, PostSummary } from './model'
import './styles.css'

const EditorPage = lazy(() => import('./editor').then(({ EditorPage }) => ({ default: EditorPage })))
type Page = 'home' | 'editor' | 'about' | 'post' | 'login' | 'admin'
type Session = { username: string | null }

function Brand() {
  return <a className="brand" href="/" aria-label={`${blogName}, início`}><span aria-hidden="true" className="brand-icon">✳</span>{blogName}</a>
}

function Header({ page, sessionReady, authenticated }: { page: Page; sessionReady: boolean; authenticated: boolean }) {
  const [leaving, setLeaving] = useState(false)
  const [error, setError] = useState('')

  async function logOut() {
    setLeaving(true)
    setError('')
    try {
      await api('/api/session', { method: 'DELETE' })
      window.location.replace('/')
    } catch (cause) {
      setError(errorMessage(cause))
      setLeaving(false)
    }
  }

  return <header className="site-header">
    <div className="shell header-inner">
      <Brand />
      <nav className="navigation" aria-label="Menu principal">
        <a className={page === 'home' || page === 'post' ? 'active' : ''} href="/#publicacoes" aria-current={page === 'home' ? 'page' : undefined}>Publicações</a>
        <a className={page === 'about' ? 'active' : ''} href="/sobre" aria-current={page === 'about' ? 'page' : undefined}>Sobre</a>
        {authenticated && <a className={page === 'admin' ? 'active' : ''} href="/admin" aria-current={page === 'admin' ? 'page' : undefined}>Gerenciar</a>}
      </nav>
      {sessionReady && <div className="header-actions">
        {authenticated ? <>
          <a className="button button-primary" href="/editor"><Icon name="plus" size={17} /> Nova postagem</a>
          <button type="button" className="button button-outline" onClick={logOut} disabled={leaving}>{leaving ? 'Saindo…' : 'Sair'}</button>
        </> : <a className="button button-primary" href="/login">Entrar</a>}
      </div>}
    </div>
    {error && <p className="shell feedback error" role="alert">{error}</p>}
  </header>
}

function Footer() {
  return <footer className="shell site-footer">
    <Brand />
    <span>Publicações e experimentos pessoais.</span>
    <a href="#topo">Voltar ao topo <Icon name="arrowUpRight" size={15} /></a>
  </footer>
}

function useApi<T>(path: string) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    api<T>(path).then((value) => { if (active) setData(value) })
      .catch((cause) => { if (active) setError(errorMessage(cause)) })
    return () => { active = false }
  }, [path])
  return { data, setData, error }
}

function LoginPage({ destination, sessionError }: { destination: string; sessionError?: string }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { document.title = `Entrar · ${blogName}` }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setPending(true)
    setError('')
    try {
      await api('/api/session', { method: 'POST', data: {
        username: fields.get('username'), password: fields.get('password'),
      } })
      window.location.replace(destination)
    } catch (cause) {
      setError(errorMessage(cause))
      setPending(false)
    }
  }

  return <main className="shell editor-page">
    <section className="editor-access" aria-labelledby="login-title">
      <p className="eyebrow"><span className="eyebrow-dot" /> Área administrativa</p>
      <h1 id="login-title">Entrar</h1>
      <form className="panel access-form" onSubmit={submit}>
        <label>Usuário <input name="username" required maxLength={64} autoComplete="username" autoCapitalize="none" /></label>
        <label>Senha <input name="password" required maxLength={256} type="password" autoComplete="current-password" /></label>
        {(error || sessionError) && <p className="feedback error" role="alert">{error || sessionError}</p>}
        <button className="button button-primary" disabled={pending}>{pending ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </section>
  </main>
}

function AdminPage() {
  const { data: posts, setData: setPosts, error: loadError } = useApi<PostSummary[]>('/api/admin/posts')
  const [deleting, setDeleting] = useState<string>()
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')

  useEffect(() => { document.title = `Gerenciar postagens · ${blogName}` }, [])

  async function deletePost(post: PostSummary) {
    if (!window.confirm(`Excluir a postagem “${post.title}” permanentemente?`)) return
    setError('')
    setStatus('')
    setDeleting(post.slug)
    try {
      await api(`/api/admin/posts/${post.slug}`, { method: 'DELETE' })
      setPosts((current) => current?.filter(({ slug }) => slug !== post.slug))
      try { localStorage.removeItem(`margem:draft:${post.slug}`) } catch { /* Browser storage can be unavailable. */ }
      setStatus('Postagem excluída.')
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setDeleting(undefined)
    }
  }

  return <main className="shell editor-page admin-page">
    <h1>Gerenciar postagens</h1>
    {(loadError || error) && <p className="feedback error" role="alert">{loadError || error}</p>}
    {status && <p className="feedback success" role="status">{status}</p>}
    {!posts && !loadError && <p className="feedback" role="status">Carregando postagens…</p>}
    {posts?.length === 0 && <p className="feedback">Ainda não há postagens.</p>}
    {Boolean(posts?.length) && <ul className="post-list admin-posts">
      {posts?.map((post) => <li className="admin-post" key={post.slug}>
        <div>
          <a className="admin-post-title" href={`/publicacoes/${post.slug}`}>{post.title}</a>
          <PostMeta post={post} />
        </div>
        <div className="form-actions">
          <a className="button button-outline" href={`/editor?post=${encodeURIComponent(post.slug)}`} aria-label={`Editar ${post.title}`}>Editar</a>
          <button type="button" className="button button-outline button-danger" aria-label={`Excluir ${post.title}`} disabled={Boolean(deleting)} onClick={() => void deletePost(post)}>{deleting === post.slug ? 'Excluindo…' : 'Excluir'}</button>
        </div>
      </li>)}
    </ul>}
  </main>
}

function PostMeta({ post, readMinutes }: { post: Pick<Post, 'category' | 'date'>; readMinutes?: number }) {
  return <div className="post-meta">
    <span className={`category category-${post.category}`}>{categories[post.category]}</span>
    <time dateTime={post.date}>{formatDate(post.date)}</time>
    {readMinutes !== undefined && <><span className="meta-dot" aria-hidden="true" /><span>{readMinutes} min de leitura</span></>}
  </div>
}

function Home() {
  const { data: posts, error } = useApi<PostSummary[]>('/api/posts')
  const [category, setCategory] = useState<Category | 'todos'>('todos')
  const filtered = posts?.filter((post) => category === 'todos' || post.category === category)

  useEffect(() => {
    if (window.location.hash === '#publicacoes') document.getElementById('publicacoes')?.scrollIntoView()
  }, [])

  return <main className="shell">
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-copy">
        <p className="eyebrow"><span className="eyebrow-dot" /> Caderno pessoal</p>
        <h1 id="hero-title">Ideias em<br /><em>movimento.</em></h1>
        <p className="hero-intro">Escritos sobre tecnologia, projetos em andamento e experimentos movidos pela curiosidade.</p>
        <a className="text-link" href="#publicacoes">Explorar publicações <Icon name="arrowDown" size={17} /></a>
      </div>
      <figure className="hero-figure">
        <img src="/images/orbita.webp" alt="Fita de linhas azul-cobalto em movimento sobre papel pontilhado" width="1536" height="1024" fetchPriority="high" />
      </figure>
    </section>
    <section id="publicacoes" className="posts-section" aria-labelledby="posts-title">
      <div className="section-head">
        <h2 id="posts-title">Publicações</h2>
        <div className="filters" role="group" aria-label="Filtrar publicações">
          {([['todos', 'Todas'], ['artigo', 'Artigos'], ['experimento', 'Experimentos']] as const).map(([value, label]) =>
            <button type="button" key={value} className={category === value ? 'selected' : ''} aria-pressed={category === value} onClick={() => setCategory(value)}>{label}</button>)}
        </div>
      </div>
      {error && <p className="feedback error" role="alert">{error}</p>}
      {!posts && !error && <p className="feedback" role="status">Carregando publicações…</p>}
      {filtered?.length === 0 && <p className="feedback">Ainda não há publicações nesta categoria.</p>}
      <ul className="post-list">
        {filtered?.map((post) => <li key={post.slug}>
          <article>
            <a className="post-row" href={`/publicacoes/${post.slug}`} aria-label={`Ler ${post.title}`}>
              <div className="post-copy">
                <PostMeta post={post} readMinutes={post.readMinutes} />
                <h3>{post.title}</h3>
                <p className="post-subtitle">{post.subtitle}</p>
                <p className="post-intro">{post.intro}</p>
              </div>
              {post.cover && <img className="post-thumbnail" src={post.cover} alt="" width="196" height="120" loading="lazy" />}
              <span className="row-arrow"><Icon name="arrowUpRight" size={20} /></span>
            </a>
          </article>
        </li>)}
      </ul>
    </section>
    <section className="author-section" aria-labelledby="author-title">
      <div>
        <h2 id="author-title">Sobre mim</h2>
        <p>Sou Wilson Ramos, formado em Engenharia Eletrônica e de Computação pela UFRJ. Sou entusiasta de tecnologia e escritor nas horas vagas. No tempo livre, também gosto de lutar.</p>
      </div>
      <img className="author-photo" src="/images/wilson-ramos.jpg" alt="Wilson Ramos" width="1200" height="1600" loading="lazy" />
    </section>
  </main>
}

function PostPage({ slug, authenticated }: { slug: string; authenticated: boolean }) {
  const { data: post, error } = useApi<Post>(`/api/posts/${encodeURIComponent(slug)}`)
  useEffect(() => {
    if (post) document.title = `${post.title} · ${blogName}`
  }, [post])
  return <main className="shell article-page">
    <div className="article-actions">
      <a className="text-link" href="/#publicacoes"><Icon name="arrowLeft" size={17} /> Publicações</a>
      {post && authenticated && <a className="text-link" href={`/editor?post=${encodeURIComponent(slug)}`}><Icon name="pencil" size={16} /> Editar postagem</a>}
    </div>
    {error && <p className="feedback error" role="alert">{error}</p>}
    {!post && !error && <p className="feedback" role="status">Carregando publicação…</p>}
    {post && <article>
      <header className="article-heading">
        <PostMeta post={post} />
        <h1>{post.title}</h1>
        <p className="article-subtitle">{post.subtitle}</p>
        <p className="article-intro">{post.intro}</p>
      </header>
      {post.cover && <img className="article-cover" src={post.cover} alt="" />}
      <div className="prose" dangerouslySetInnerHTML={{ __html: renderMarkdown(post.markdown) }} />
    </article>}
  </main>
}

function About() {
  useEffect(() => { document.title = `Sobre · ${blogName}` }, [])

  return <main className="shell about-page">
    <p className="eyebrow"><span className="eyebrow-dot" /> Sobre</p>
    <h1>Sobre o <em>{blogName}</em></h1>
    <p className="article-intro">Este é meu caderno público de tecnologia, escrita e experimentos. Aqui registro o que estou aprendendo, testando e construindo.</p>
    <a className="text-link" href="/#publicacoes">Ler publicações <Icon name="arrowRight" size={17} /></a>
  </main>
}

function App() {
  const { data: session, error: sessionError } = useApi<Session>('/api/session')
  const authenticated = Boolean(session?.username)
  const pathname = window.location.pathname.replace(/\/$/, '') || '/'
  const post = /^\/publicacoes\/([a-z0-9-]+)$/.exec(pathname)
  const routes: Record<string, Page> = { '/editor': 'editor', '/sobre': 'about', '/admin': 'admin', '/login': 'login' }
  const page = routes[pathname] ?? (post ? 'post' : 'home')

  useEffect(() => {
    function refreshRestoredPage(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload()
    }
    window.addEventListener('pageshow', refreshRestoredPage)
    return () => window.removeEventListener('pageshow', refreshRestoredPage)
  }, [])

  let content
  if (page === 'editor' || page === 'admin' || page === 'login') {
    if (page === 'login' && !authenticated) {
      content = <LoginPage destination="/admin" sessionError={sessionError} />
    } else if (!session) {
      content = <main className="shell editor-page">{sessionError ?
        <p className="feedback error" role="alert">{sessionError}</p> :
        <p className="feedback" role="status">Verificando sessão…</p>}</main>
    } else if (!authenticated) {
      content = <LoginPage destination={page === 'editor' ? `/editor${window.location.search}` : '/admin'} />
    } else if (page === 'editor') {
      const slug = new URLSearchParams(window.location.search).get('post') || undefined
      content = <Suspense fallback={<main className="shell editor-page"><p className="feedback" role="status">Carregando editor…</p></main>}>
        <EditorPage slug={slug} />
      </Suspense>
    } else {
      content = <AdminPage />
    }
  } else if (page === 'about') {
    content = <About />
  } else {
    content = post ? <PostPage slug={post[1]} authenticated={authenticated} /> : <Home />
  }
  return <div id="topo" className="site">
    <Header page={page} sessionReady={Boolean(session || sessionError)} authenticated={authenticated} />
    {content}
    <Footer />
  </div>
}

createRoot(document.getElementById('root')!).render(<App />)
