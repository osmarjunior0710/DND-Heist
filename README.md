# Biblioteca da Campanha (DND-Heist)

Site da campanha, hospedado no **GitHub Pages**, com login pelo **Google**:

- **Mestre**: vê e edita tudo, guarda notas secretas e decide o que liberar.
- **Jogadores**: entram com a conta Google e veem **só as páginas liberadas**. Páginas ocultas não aparecem nem na busca, e links para elas viram texto comum.

O conteúdo (textos e imagens) **não fica neste repositório**, que é público. Ele fica no Firebase (gratuito), protegido pelas regras em [`firestore.rules`](firestore.rules). O repositório guarda só o código do site.

**Quer ver antes de configurar?** Abra `index.html?demo` (ex.: `https://SEU_USUARIO.github.io/DND-Heist/?demo`). O modo demonstração usa dados de exemplo guardados só no seu navegador e deixa você entrar como mestre ou como jogador.

---

## Configuração (uma vez só, uns 15 minutos)

### 1. Criar o projeto no Firebase
1. Acesse <https://console.firebase.google.com> e clique em **Criar projeto** (pode desligar o Google Analytics). O plano gratuito (Spark) basta.
2. Na página do projeto, clique no ícone **`</>` (Web)** para registrar um app. Dê qualquer nome e **não** marque o Firebase Hosting.
3. O Firebase vai mostrar um bloco `const firebaseConfig = { ... }`. Copie os valores para [`docs/js/config.js`](docs/js/config.js).
   *Esses valores não são secretos; quem protege o conteúdo são as regras do passo 3.*

### 2. Ligar o login com Google
1. Menu **Build → Authentication → Começar**.
2. Aba **Sign-in method** → **Google** → ativar → escolha seu e-mail de suporte → salvar.
3. Aba **Settings → Domínios autorizados** → **Adicionar domínio** → `SEU_USUARIO.github.io`.

### 3. Criar o banco e colar as regras
1. Menu **Build → Firestore Database → Criar banco de dados**, em **modo de produção**. Região sugerida: `southamerica-east1 (São Paulo)`.
2. Aba **Regras**: apague o que estiver lá e cole o conteúdo de [`firestore.rules`](firestore.rules).
3. Troque `SEU_EMAIL@gmail.com` pelo **seu** e-mail Google (o do mestre) e clique em **Publicar**.
   *Faça essa troca só no console do Firebase, não no arquivo do repositório, pra não deixar seu e-mail público.*

### 4. Publicar no GitHub Pages
1. Deixe este código no branch `main` (faça o merge do branch de desenvolvimento).
2. No GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch** → Branch **`main`**, pasta **`/docs`** → Save.
3. Em 1 ou 2 minutos o site estará em `https://SEU_USUARIO.github.io/DND-Heist/`.

### 5. Adicionar os jogadores
Entre no site com sua conta, clique em **⚙ Configurações** e escreva o e-mail Google de cada jogador, um por linha. Aproveite para dar nome, subtítulo e imagem à campanha.

---

## Como usar

| Quero… | Como |
|---|---|
| Criar uma página | **+ Nova página** (ou o botão dentro de uma categoria) |
| Revelar algo aos jogadores | Abra a página → **Liberar para jogadores**. Para esconder de novo: **Ocultar** |
| Guardar um segredo numa página já liberada | Use o campo **🔒 Notas do Mestre** no editor. Ele nunca é enviado aos jogadores |
| Conferir o que eles estão vendo | Ligue **Ver como jogador** no topo |
| Ligar páginas entre si | Escreva `[[Nome da página]]` ou `[[Nome da página\|texto do link]]` |
| Colocar imagens | Botão 🖼 no editor (a imagem é comprimida e salva automaticamente) ou `![Legenda](link)` |
| Posicionar imagens | Termine a legenda com `\|direita`, `\|esquerda` ou `\|larga` |
| Texto para ler em voz alta | Comece a linha com `>`. Vira uma caixa de pergaminho |

Cada página mostra, no rodapé, as outras páginas que a mencionam (**Mencionada em**). A página inicial dos jogadores mostra as **Revelações recentes**, na ordem em que você liberou.

**Categorias:** Mundo & Lore, Locais, Facções, Personagens, Golpes, Itens & Artefatos, Diário de Sessões e Regras da Casa. Para mudar, edite a lista `CATEGORIAS` no início de [`docs/js/app.js`](docs/js/app.js).

### Sobre as imagens
As imagens ficam no Firestore, ligadas à página onde foram enviadas, e seguem a mesma regra dela: o jogador só consegue carregá-las quando a página está liberada. As imagens enviadas nas **Notas do Mestre** nunca ficam visíveis. Se você reaproveitar uma imagem em outra página, ela continua seguindo a página original.

---

## Estrutura

```
docs/                     ← o site (publicado pelo GitHub Pages)
  index.html
  css/style.css
  js/app.js               ← telas, editor, navegação
  js/config.js            ← configuração do Firebase (preencher)
  js/backend-firebase.js  ← leitura/gravação no Firebase
  js/backend-demo.js      ← modo demonstração (?demo)
firestore.rules           ← quem pode ver o quê (colar no console do Firebase)
```
