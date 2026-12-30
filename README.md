# Wilson's Blog

Blog pessoal em React, TypeScript e Vite, com uma lista pública em ordem de publicação e um editor visual.

## Rodar localmente

Use Node.js 22.12 ou superior.

```sh
npm install
npm run dev
```

Abra o endereço mostrado pelo Vite, normalmente `http://localhost:5173`. A página inicial lista as publicações para todos os visitantes. Clique em **Entrar** (`/login`) e use o usuário `admin` com a senha inicial `teste123`. Em **Gerenciar** (`/admin`), você pode consultar, editar e excluir as postagens. Clique em **Nova postagem** para escrever, conferir a prévia e publicar. Use **Sair** para encerrar a sessão.

O editor oferece títulos, fontes, tamanhos, cores, alinhamento, listas, citações, código, links e imagens. Envie imagens PNG, JPG, WebP ou GIF de até 5 MB ou informe a URL. **Salvar rascunho** guarda uma cópia no navegador. **Baixar .md** exporta o texto com os metadados. A formatação avançada usa HTML dentro do Markdown.

## Arquivos e execução em produção

- `content/posts/` guarda os arquivos Markdown das publicações. Os dois primeiros arquivos são exemplos.
- `content/uploads/` guarda imagens enviadas pelo editor. Arquivos Markdown exportados referenciam as imagens e precisam delas para exibi-las em outro ambiente.
- `BLOG_CONTENT_DIR` permite usar outro diretório que contenha as pastas `posts` e `uploads`. Em hospedagem, use armazenamento persistente e inclua ambas no backup.

```sh
npm run build
npm start
```

O servidor de produção inicia em `http://127.0.0.1:4173`. Configure `HOST` e `PORT` conforme a hospedagem. As sessões duram até oito horas e são encerradas ao reiniciar o servidor.

Para hospedar o blog na internet, use HTTPS e informe o endereço público em `BLOG_PUBLIC_ORIGIN`, por exemplo `https://blog.exemplo.com`. Gere um hash para uma senha exclusiva do administrador com o comando abaixo e coloque o resultado em `BLOG_ADMIN_PASSWORD_HASH` no ambiente do servidor ou em `.env`. O formato é `salt:hash` e também funciona no Vite.

```bash
read -rs -p 'Nova senha do administrador: ' margem_admin_password
printf '\n'
printf '%s' "$margem_admin_password" | node --input-type=module -e 'import { readFileSync } from "node:fs"; import { hashAdminPassword } from "./server/api.mjs"; console.log(await hashAdminPassword(readFileSync(0)))'
unset margem_admin_password
```

## Deploy com Docker Compose

Use Docker Engine com o plugin Docker Compose. Copie `.env.example` para `.env` e preencha `BLOG_ADMIN_PASSWORD_HASH` com o valor gerado acima. Depois, execute `docker compose up --build --wait`. Por padrão, o blog fica disponível em `http://127.0.0.1:4173`.

Para publicar na internet, configure um proxy reverso HTTPS no servidor e aponte-o para `127.0.0.1:4173`. Configure `BLOG_PUBLIC_ORIGIN` com a URL pública completa, por exemplo `https://blog.exemplo.com`. Use `BLOG_PORT` se o proxy precisar de outra porta local.

O volume `wilsons-blog_content` guarda os posts e uploads entre atualizações. Em uma instalação nova, ele recebe os posts incluídos na imagem. Para migrar um blog existente, importe o diretório `content/` após a primeira subida e antes de começar a publicar no container. [Volumes do Docker](https://docs.docker.com/engine/storage/volumes/)

```bash
tar -C content -cf - . | docker compose exec -T blog tar --no-same-owner -C /app/content -xf -
```

Para fazer backup do conteúdo em execução, use `docker compose exec -T blog tar -C /app/content -cf - . > ../blog-content.tar`.

## Deploy automático pelo GitHub Actions

O [workflow de deploy](.github/workflows/deploy.yml) compila a imagem Linux x86-64, sobe o Compose para testar a aplicação e publica a imagem no GHCR com uma tag baseada no commit. Ele roda em pushes para a branch padrão e pode ser disparado manualmente nessa mesma branch. Com um servidor configurado, o workflow baixa a imagem pelo digest, atualiza o container e aguarda a verificação de saúde. Se a atualização falhar, tenta restaurar a imagem anterior.

No repositório GitHub, configure os valores abaixo. O servidor deve estar acessível por SSH a partir do runner do GitHub, e o usuário SSH deve ter acesso ao Docker Engine do servidor. [Acesso ao Docker por SSH](https://docs.docker.com/engine/security/protect-access/#use-ssh-to-protect-the-docker-daemon-socket)

| Tipo | Nome | Valor |
| --- | --- | --- |
| Variável do repositório | `BLOG_DEPLOY_DOCKER_HOST` | Destino SSH, por exemplo `ssh://deploy@servidor.exemplo.com:22`. Definir esta variável habilita o deploy. |
| Variável | `BLOG_PUBLIC_ORIGIN` | URL HTTPS pública do blog. |
| Variável opcional | `BLOG_PORT` | Porta local publicada no servidor, com padrão `4173`. |
| Secret | `BLOG_DEPLOY_SSH_KEY` | Chave privada de deploy sem senha, correspondente à chave pública autorizada para o usuário SSH. |
| Secret | `BLOG_DEPLOY_KNOWN_HOSTS` | Entrada verificada do servidor no formato `known_hosts`. Para uma porta personalizada, use `[servidor]:porta` na entrada. |
| Secret | `BLOG_ADMIN_PASSWORD_HASH` | Hash da senha do administrador no formato `salt:hash`. |

As variáveis da aplicação e os secrets podem ser definidos no repositório ou no ambiente `production`. O pipeline usa o `GITHUB_TOKEN` do próprio workflow para publicar e baixar a imagem no GHCR. [Publicação de imagens no GitHub](https://docs.github.com/en/actions/tutorials/publish-packages/publish-docker-images)

## Frontend na Vercel

A Vercel serve o build do Vite. O arquivo `vercel.mjs` permite abrir as páginas diretamente pelo endereço, inclusive `/sobre`, `/login` e os links de publicações. [Configuração de rotas na Vercel](https://vercel.com/docs/routing/rewrites)

Para usar o login, as publicações e os uploads na Vercel, publique o servidor Node com armazenamento persistente e configure `BLOG_BACKEND_URL` no ambiente de produção da Vercel com a origem HTTPS desse servidor. No servidor Node, defina `BLOG_PUBLIC_ORIGIN` com a origem HTTPS que o visitante abre no navegador. A Vercel encaminha `/api/` e `/uploads/` ao servidor Node e aplica mudanças nessas variáveis no próximo deploy. [Configuração programática da Vercel](https://vercel.com/docs/project-configuration/vercel-ts)
