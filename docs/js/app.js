import { CONFIG } from "./config.js";
import { marked } from "https://cdn.jsdelivr.net/npm/marked@12.0.2/lib/marked.esm.js";
import DOMPurify from "https://cdn.jsdelivr.net/npm/dompurify@3.1.6/dist/purify.es.mjs";

export const CATEGORIAS = [
  { id: "mundo", nome: "Mundo & Lore", icone: "🌍", desc: "História, eras, deuses e o que molda o mundo." },
  { id: "locais", nome: "Locais", icone: "🏰", desc: "Cidades, distritos, tavernas e esconderijos." },
  { id: "faccoes", nome: "Facções", icone: "⚜️", desc: "Guildas, casas nobres e organizações." },
  { id: "personagens", nome: "Personagens", icone: "🎭", desc: "Aliados, rivais, contatos e vilões." },
  { id: "golpes", nome: "Golpes", icone: "🗝️", desc: "Alvos, plantas, guardas e planos." },
  { id: "itens", nome: "Itens & Artefatos", icone: "💎", desc: "Tesouros, relíquias e ferramentas." },
  { id: "sessoes", nome: "Diário de Sessões", icone: "📜", desc: "O que aconteceu em cada sessão." },
  { id: "regras", nome: "Regras da Casa", icone: "⚖️", desc: "Combinados e regras próprias da mesa." },
];

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const cat = (id) => CATEGORIAS.find((c) => c.id === id) || { id, nome: id || "Sem categoria", icone: "📄", desc: "" };
const porTitulo = (a, b) => a.titulo.localeCompare(b.titulo, "pt-BR", { numeric: true });

const estado = {
  demo: false,
  usuario: null,
  papel: null,
  comoJogador: false,
  campanha: { nome: "Biblioteca da Campanha", subtitulo: "", capa: "" },
  paginas: [],
};
let api;

const ehMestre = () => estado.papel === "mestre" && !estado.comoJogador;
const visiveis = () => (ehMestre() ? estado.paginas : estado.paginas.filter((p) => p.liberado));

// ---------- Markdown ----------

marked.use({
  gfm: true,
  breaks: true,
  renderer: {
    image(href, title, text) {
      if (href && typeof href === "object") ({ href, title, text } = href);
      let pos = "";
      const m = /\|\s*(esquerda|direita|centro|larga)\s*$/i.exec(text || "");
      if (m) {
        pos = m[1].toLowerCase();
        text = text.slice(0, m.index).trim();
      }
      return `<span class="fig ${pos}"><img data-img="${esc(href)}" alt="${esc(text)}" loading="lazy">${
        text ? `<span class="legenda">${esc(text)}</span>` : ""
      }</span>`;
    },
  },
});

const RE_WIKI = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;

function renderMarkdown(md) {
  const lista = visiveis();
  const comLinks = String(md || "").replace(RE_WIKI, (_, alvo, texto) => {
    const p = lista.find((x) => norm(x.titulo) === norm(alvo));
    const rotulo = (texto || alvo).trim();
    return p ? `[${rotulo}](#/pagina/${p.id})` : `<span class="link-oculto">${esc(rotulo)}</span>`;
  });
  return DOMPurify.sanitize(marked.parse(comLinks));
}

const alvosWiki = (md) => [...String(md || "").matchAll(RE_WIKI)].map((m) => norm(m[1]));

// ---------- Imagens ----------

const cacheImg = new Map();
function fonteImagem(ref) {
  if (!ref) return Promise.resolve(null);
  if (!ref.startsWith("img:")) return Promise.resolve(ref);
  const id = ref.slice(4);
  if (!cacheImg.has(id)) cacheImg.set(id, api.obterImagem(id).catch(() => null));
  return cacheImg.get(id);
}

function hidratarImagens(raiz = document) {
  for (const img of $$("img[data-img]", raiz)) {
    const ref = img.dataset.img;
    img.removeAttribute("data-img");
    fonteImagem(ref).then((src) => {
      if (src) img.src = src;
      else (img.closest(".fig") || img).classList.add("img-indisponivel");
    });
  }
}

async function comprimirImagem(arquivo) {
  const bmp = await createImageBitmap(arquivo);
  let escala = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  for (let tentativa = 0; tentativa < 6; tentativa++) {
    canvas.width = Math.max(1, Math.round(bmp.width * escala));
    canvas.height = Math.max(1, Math.round(bmp.height * escala));
    canvas.getContext("2d").drawImage(bmp, 0, 0, canvas.width, canvas.height);
    for (const q of [0.85, 0.7, 0.55]) {
      const url = canvas.toDataURL("image/webp", q);
      if (url.length < 900_000) return url;
    }
    escala *= 0.75;
  }
  throw new Error("Não consegui reduzir a imagem o suficiente.");
}

function escolherArquivo() {
  return new Promise((ok) => {
    const input = Object.assign(document.createElement("input"), { type: "file", accept: "image/*" });
    input.onchange = () => ok(input.files[0] || null);
    input.click();
  });
}

async function enviarImagemDoComputador(pagina) {
  const arquivo = await escolherArquivo();
  if (!arquivo) return null;
  aviso("Enviando imagem…");
  const dados = await comprimirImagem(arquivo);
  const id = await api.enviarImagem(pagina, dados);
  cacheImg.set(id, Promise.resolve(dados));
  aviso("Imagem enviada");
  return "img:" + id;
}

// ---------- Utilidades de interface ----------

function aviso(msg, tipo = "") {
  let caixa = $("#avisos");
  if (!caixa) document.body.append((caixa = Object.assign(document.createElement("div"), { id: "avisos" })));
  const el = Object.assign(document.createElement("div"), { className: `aviso ${tipo}`, textContent: msg });
  caixa.append(el);
  setTimeout(() => el.remove(), 3500);
}

const falha = (e) => {
  console.error(e);
  aviso(e?.code === "permission-denied" ? "Sem permissão para isso." : e?.message || "Algo deu errado.", "erro");
};

function portal(conteudo) {
  document.body.className = "";
  document.body.innerHTML = `<div class="portal"><div class="portal-cartao"><div class="portal-simbolo">✦</div>${conteudo}</div></div>`;
}

// ---------- Início ----------

async function iniciar() {
  const demo = new URLSearchParams(location.search).has("demo");
  const configurado = CONFIG.firebase?.apiKey && !CONFIG.firebase.apiKey.startsWith("COLE");
  if (!demo && !configurado) return telaConfiguracao();
  estado.demo = demo;
  api = await import(demo ? "./backend-demo.js" : "./backend-firebase.js");
  api.iniciar(CONFIG.firebase);
  window.addEventListener("hashchange", () => estado.papel && rotear());
  api.aoMudarUsuario(async (u) => {
    estado.usuario = u;
    estado.papel = null;
    estado.comoJogador = false;
    if (!u) return telaLogin();
    portal(`<p class="carregando">Abrindo a biblioteca…</p>`);
    try {
      estado.papel = await api.descobrirPapel();
      if (!estado.papel) return telaSemAcesso();
      const [paginas, campanha] = await Promise.all([api.listarPaginas(estado.papel), api.obterCampanha()]);
      estado.paginas = paginas.map((p) => ({ titulo: "", conteudo: "", resumo: "", ...p }));
      if (campanha) Object.assign(estado.campanha, campanha);
      montarLayout();
      rotear();
    } catch (e) {
      console.error(e);
      portal(`<h1>Não foi possível abrir</h1><p>${esc(e.message || e)}</p><button class="btn" id="sair">Sair</button>`);
      $("#sair").onclick = () => api.logout();
    }
  });
}

function telaConfiguracao() {
  portal(`<h1>Quase lá!</h1>
    <p>O site ainda não está ligado ao Firebase. Siga o passo a passo do <strong>README</strong> do repositório
    e preencha <code>docs/js/config.js</code>.</p>
    <a class="btn btn-ouro btn-grande" href="?demo">Ver demonstração</a>`);
}

function telaLogin() {
  portal(`<h1>Biblioteca da Campanha</h1>
    <p>Entre com sua conta Google para acessar os registros.</p>
    ${estado.demo
      ? `<div class="pilha"><button class="btn btn-ouro btn-grande" data-papel="mestre">Entrar como Mestre</button>
         <button class="btn btn-grande" data-papel="jogador">Entrar como Jogador</button></div>
         <p class="nota">Modo demonstração: os dados ficam só neste navegador.</p>`
      : `<button class="btn btn-ouro btn-grande" data-papel="">
           <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
           Entrar com Google</button>`}`);
  for (const b of $$("[data-papel]")) b.onclick = () => api.login(b.dataset.papel || undefined).catch(falha);
}

function telaSemAcesso() {
  portal(`<h1>Acesso ainda não liberado</h1>
    <p>Você entrou como <strong>${esc(estado.usuario.email)}</strong>, mas esse e-mail não está na lista de jogadores.
    Peça ao mestre para adicioná-lo.</p>
    <button class="btn" id="sair">Sair e trocar de conta</button>`);
  $("#sair").onclick = () => api.logout();
}

// ---------- Layout ----------

function montarLayout() {
  const u = estado.usuario;
  const mestre = estado.papel === "mestre";
  document.body.className = "app";
  document.body.innerHTML = `
    <header class="topo">
      <button class="btn-icone so-mobile" id="abrir-menu" aria-label="Abrir menu">☰</button>
      <a href="#/" class="marca"><span class="marca-simbolo">✦</span><span id="nome-campanha"></span></a>
      <div class="busca"><input id="busca" type="search" placeholder="Buscar na biblioteca…" autocomplete="off"></div>
      <div class="topo-acoes">
        ${mestre ? `
          <label class="alternar" title="Mostra o site exatamente como os jogadores veem">
            <input type="checkbox" id="como-jogador"><span class="trilho"></span><span class="alternar-texto">Ver como jogador</span>
          </label>
          <a class="btn btn-ouro esconde-mobile" href="#/nova">+ Nova página</a>
          <a class="btn-icone" href="#/config" title="Configurações" aria-label="Configurações">⚙</a>` : ""}
        <div class="usuario" title="${esc(u.email)}">
          ${u.foto ? `<img src="${esc(u.foto)}" alt="" referrerpolicy="no-referrer">` : `<span class="avatar">${esc((u.nome || u.email || "?")[0])}</span>`}
          <button class="btn-link" id="sair">Sair</button>
        </div>
      </div>
    </header>
    <div class="corpo">
      <nav class="lateral" aria-label="Navegação">
        <div class="busca busca-mobile"><input type="search" placeholder="Buscar…" autocomplete="off"></div>
        <div id="lateral"></div>
      </nav>
      <main id="conteudo" class="conteudo"></main>
    </div>
    <div class="veu" id="veu"></div>
    ${estado.demo ? `<div class="faixa-demo">Modo demonstração: os dados ficam só neste navegador. <button class="btn-link" id="reiniciar-demo">Restaurar exemplo</button></div>` : ""}`;

  atualizarMarca();
  $("#sair").onclick = () => api.logout();
  $("#abrir-menu").onclick = () => document.body.classList.toggle("menu-aberto");
  $("#veu").onclick = () => document.body.classList.remove("menu-aberto");
  let t;
  for (const campo of $$(".busca input")) campo.oninput = (e) => {
    clearTimeout(t);
    t = setTimeout(() => {
      const q = e.target.value.trim();
      location.hash = q ? "#/busca/" + encodeURIComponent(q) : "#/";
    }, 200);
  };
  if (mestre) {
    $("#como-jogador").onchange = (e) => {
      estado.comoJogador = e.target.checked;
      document.body.classList.toggle("modo-jogador", estado.comoJogador);
      rotear();
    };
  }
  $("#reiniciar-demo")?.addEventListener("click", () => {
    if (confirm("Apagar as alterações da demonstração e restaurar o exemplo?")) {
      api.reiniciarDemo();
      location.reload();
    }
  });
}

function atualizarMarca() {
  $("#nome-campanha").textContent = estado.campanha.nome || "Biblioteca da Campanha";
  document.title = estado.campanha.nome || "Biblioteca da Campanha";
}

function renderLateral(rotaAtual) {
  const vis = visiveis();
  const grupos = CATEGORIAS.map((c) => ({ c, itens: vis.filter((p) => p.categoria === c.id).sort(porTitulo) }))
    .filter((g) => g.itens.length || ehMestre());
  $("#lateral").innerHTML = `
    <a class="lateral-inicio ${rotaAtual === "" ? "ativo" : ""}" href="#/">✦ Início</a>
    ${estado.papel === "mestre" ? `<a class="btn btn-ouro so-mobile lateral-nova" href="#/nova">+ Nova página</a>` : ""}
    ${grupos.map(({ c, itens }) => `
      <details class="grupo" ${itens.some((p) => p.id === rotaAtual) || itens.length <= 8 ? "open" : ""}>
        <summary><span>${c.icone}</span> <a href="#/categoria/${c.id}">${esc(c.nome)}</a> <span class="contagem">${itens.length}</span></summary>
        <ul>${itens.map((p) => `<li><a href="#/pagina/${p.id}" class="${p.id === rotaAtual ? "ativo" : ""}">
          ${esc(p.titulo)}${ehMestre() && !p.liberado ? ` <span class="cadeado" title="Oculta para jogadores">🔒</span>` : ""}</a></li>`).join("")}
        </ul>
      </details>`).join("")}`;
}

// ---------- Rotas ----------

function rotear() {
  const [rota = "", arg = ""] = location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
  const mestre = estado.papel === "mestre";
  document.body.classList.remove("menu-aberto");
  window.onbeforeunload = null;
  if (rota !== "busca") $$(".busca input").forEach((c) => (c.value = ""));
  const main = $("#conteudo");
  try {
    if (rota === "pagina") viewPagina(main, arg);
    else if (rota === "categoria") viewCategoria(main, arg);
    else if (rota === "busca") viewBusca(main, arg);
    else if (rota === "editar" && mestre) viewEditor(main, arg);
    else if (rota === "nova" && mestre) viewEditor(main, null, arg);
    else if (rota === "config" && mestre) viewConfig(main);
    else viewInicio(main);
  } catch (e) {
    falha(e);
  }
  renderLateral(rota === "pagina" || rota === "editar" ? arg : rota === "" ? "" : null);
  hidratarImagens(main);
  if (rota !== "busca") window.scrollTo(0, 0);
}

function cartaoPagina(p) {
  const c = cat(p.categoria);
  return `<a class="cartao" href="#/pagina/${p.id}">
    <div class="cartao-capa">${p.capa ? `<img data-img="${esc(p.capa)}" alt="">` : `<span class="cartao-capa-icone">${c.icone}</span>`}</div>
    <div class="cartao-corpo">
      <div class="cartao-meta"><span class="etiqueta">${esc(c.nome)}</span>${ehMestre() && !p.liberado ? `<span class="selo-oculto">🔒 Oculta</span>` : ""}</div>
      <h3>${esc(p.titulo)}</h3>
      ${p.resumo ? `<p>${esc(p.resumo)}</p>` : ""}
    </div>
  </a>`;
}

const grade = (lista, vazio) => (lista.length ? `<div class="grade-cartoes">${lista.map(cartaoPagina).join("")}</div>` : `<p class="vazio">${vazio}</p>`);

function viewInicio(main) {
  const vis = visiveis();
  const chave = ehMestre() ? (p) => p.atualizadoEm || 0 : (p) => p.liberadoEm || p.atualizadoEm || 0;
  const recentes = [...vis].sort((a, b) => chave(b) - chave(a)).slice(0, 6);
  const cats = CATEGORIAS.map((c) => ({ c, n: vis.filter((p) => p.categoria === c.id).length })).filter(({ n }) => n || ehMestre());
  const { nome, subtitulo, capa } = estado.campanha;
  main.innerHTML = `
    <section class="heroi ${capa ? "com-capa" : ""}">
      ${capa ? `<img class="heroi-img" data-img="${esc(capa)}" alt="">` : ""}
      <div class="heroi-texto">
        <p class="sobretitulo">Biblioteca da campanha</p>
        <h1>${esc(nome || "Biblioteca da Campanha")}</h1>
        ${subtitulo ? `<p class="heroi-sub">${esc(subtitulo)}</p>` : ""}
        ${ehMestre() ? `<p class="heroi-estatisticas"><strong>${estado.paginas.length}</strong> páginas · <strong>${estado.paginas.filter((p) => p.liberado).length}</strong> liberadas para os jogadores</p>` : ""}
      </div>
    </section>
    <h2 class="secao-titulo">Explorar</h2>
    <div class="grade-categorias">
      ${cats.map(({ c, n }) => `<a class="cartao-cat" href="#/categoria/${c.id}">
        <span class="cat-icone">${c.icone}</span>
        <span class="cat-nome">${esc(c.nome)}</span>
        <span class="cat-desc">${esc(c.desc)}</span>
        <span class="cat-cont">${n} ${n === 1 ? "página" : "páginas"}</span></a>`).join("") || `<p class="vazio">Nada foi revelado ainda. Aguarde a próxima sessão…</p>`}
    </div>
    <h2 class="secao-titulo">${ehMestre() ? "Editadas recentemente" : "Revelações recentes"}</h2>
    ${grade(recentes, ehMestre() ? "Nenhuma página ainda. Comece em “+ Nova página”." : "Nada por aqui ainda.")}`;
}

function viewCategoria(main, id) {
  const c = cat(id);
  const itens = visiveis().filter((p) => p.categoria === id).sort(porTitulo);
  main.innerHTML = `
    <header class="cabecalho-cat">
      <span class="cat-icone grande">${c.icone}</span>
      <div><h1>${esc(c.nome)}</h1><p>${esc(c.desc)}</p></div>
      ${ehMestre() ? `<a class="btn btn-ouro" href="#/nova/${c.id}">+ Nova página aqui</a>` : ""}
    </header>
    ${grade(itens, "Nenhuma página nesta categoria ainda.")}`;
}

function viewBusca(main, q) {
  const termo = norm(q);
  for (const c of $$(".busca input")) if (document.activeElement !== c) c.value = q;
  const pontuar = (p) => (norm(p.titulo).includes(termo) ? 3 : 0) + (norm(p.resumo).includes(termo) ? 2 : 0) + (norm(p.conteudo).includes(termo) ? 1 : 0);
  const achados = visiveis().map((p) => [p, pontuar(p)]).filter(([, s]) => s).sort((a, b) => b[1] - a[1]).map(([p]) => p);
  main.innerHTML = `<h1 class="titulo-busca">Busca: “${esc(q)}”</h1>
    <p class="nota">${achados.length} ${achados.length === 1 ? "resultado" : "resultados"}</p>
    ${grade(achados, "Nada encontrado.")}`;
}

function naoEncontrado(main) {
  main.innerHTML = `<div class="vazio-grande"><span>🕯️</span><h1>Página não encontrada</h1>
    <p>Ela não existe ou ainda não foi revelada.</p><a class="btn" href="#/">Voltar ao início</a></div>`;
}

function viewPagina(main, id) {
  const p = visiveis().find((x) => x.id === id);
  if (!p) return naoEncontrado(main);
  const c = cat(p.categoria);
  const mencoes = visiveis().filter((o) => o.id !== p.id && alvosWiki(o.conteudo).includes(norm(p.titulo))).sort(porTitulo);
  main.innerHTML = `
    <article class="pagina">
      ${p.capa ? `<div class="pagina-capa"><img data-img="${esc(p.capa)}" alt=""></div>` : ""}
      <header class="pagina-cabecalho">
        <a class="etiqueta" href="#/categoria/${c.id}">${c.icone} ${esc(c.nome)}</a>
        <h1>${esc(p.titulo)}</h1>
        ${p.resumo ? `<p class="pagina-resumo">${esc(p.resumo)}</p>` : ""}
        ${ehMestre() ? `
          <div class="barra-mestre">
            <span class="status ${p.liberado ? "liberada" : "oculta"}">${p.liberado ? "👁 Liberada para os jogadores" : "🔒 Oculta para os jogadores"}</span>
            <button class="btn" id="alternar-liberado">${p.liberado ? "Ocultar" : "Liberar para jogadores"}</button>
            <a class="btn btn-ouro" href="#/editar/${p.id}">Editar</a>
          </div>` : ""}
      </header>
      <div class="markdown">${renderMarkdown(p.conteudo) || `<p class="vazio">Página sem conteúdo.</p>`}</div>
      ${ehMestre() ? `<aside class="notas-mestre"><h2>🔒 Notas do Mestre</h2><div id="notas" class="markdown"><p class="nota">Carregando…</p></div></aside>` : ""}
      ${mencoes.length ? `<footer class="mencoes"><h2>Mencionada em</h2><div class="mencoes-lista">${mencoes.map((m) => `<a href="#/pagina/${m.id}">${cat(m.categoria).icone} ${esc(m.titulo)}</a>`).join("")}</div></footer>` : ""}
    </article>`;
  if (ehMestre()) {
    $("#alternar-liberado").onclick = () => alternarLiberado(p);
    api.obterSegredo(p.id).then((n) => {
      const el = $("#notas");
      if (!el) return;
      el.innerHTML = n ? renderMarkdown(n) : `<p class="nota">Sem notas. Use o editor para guardar segredos desta página.</p>`;
      hidratarImagens(el);
    }, falha);
  }
}

async function alternarLiberado(p) {
  const liberado = !p.liberado;
  const dados = { liberado, liberadoEm: liberado ? Date.now() : p.liberadoEm || null };
  try {
    await api.salvarPagina(p.id, dados);
    Object.assign(p, dados);
    aviso(liberado ? "Página liberada para os jogadores ✨" : "Página ocultada dos jogadores");
    rotear();
  } catch (e) {
    falha(e);
  }
}

// ---------- Editor ----------

const FERRAMENTAS = [
  ["negrito", "<b>N</b>", "Negrito"],
  ["italico", "<i>I</i>", "Itálico"],
  ["h2", "T1", "Título de seção"],
  ["h3", "T2", "Subtítulo"],
  ["lista", "•", "Lista"],
  ["citacao", "❝", "Citação / texto para ler em voz alta"],
  ["tabela", "▦", "Tabela"],
  ["linha", "—", "Separador"],
  ["wiki", "[[ ]]", "Link para outra página"],
  ["imagem", "🖼", "Inserir imagem"],
];

function editorMarkdown(nome, rotulo, valor, classe = "") {
  return `<div class="md-editor ${classe}" data-nome="${nome}">
    <div class="md-cabecalho">
      <span class="md-rotulo">${rotulo}</span>
      <div class="md-abas"><button type="button" data-aba="escrever" class="ativa">Escrever</button><button type="button" data-aba="ver">Pré-visualizar</button></div>
    </div>
    <div class="md-ferramentas">${FERRAMENTAS.map(([a, ic, t]) => `<button type="button" data-acao="${a}" title="${t}">${ic}</button>`).join("")}</div>
    <textarea name="${nome}" spellcheck="true">${esc(valor)}</textarea>
    <div class="md-previa markdown" hidden></div>
  </div>`;
}

function inserir(ta, antes, depois = "", padrao = "") {
  const { selectionStart: i, selectionEnd: f, value: v } = ta;
  const sel = v.slice(i, f) || padrao;
  ta.setRangeText(antes + sel + depois, i, f, "end");
  ta.setSelectionRange(i + antes.length, i + antes.length + sel.length);
  ta.focus();
  ta.dispatchEvent(new Event("input", { bubbles: true }));
}

function prefixarLinhas(ta, prefixo) {
  const { selectionStart: i, selectionEnd: f, value: v } = ta;
  const ini = v.lastIndexOf("\n", i - 1) + 1;
  const trecho = v.slice(ini, f).split("\n").map((l) => prefixo + l).join("\n");
  ta.setRangeText(trecho, ini, f, "end");
  ta.focus();
  ta.dispatchEvent(new Event("input", { bubbles: true }));
}

function ligarEditorMarkdown(caixa, paginaImagem) {
  const ta = $("textarea", caixa);
  const previa = $(".md-previa", caixa);
  const ajustar = () => {
    ta.style.height = "auto";
    ta.style.height = Math.max(ta.scrollHeight + 4, 180) + "px";
  };
  ta.addEventListener("input", ajustar);
  requestAnimationFrame(ajustar);
  for (const b of $$("[data-aba]", caixa)) {
    b.onclick = () => {
      const ver = b.dataset.aba === "ver";
      $$("[data-aba]", caixa).forEach((x) => x.classList.toggle("ativa", x === b));
      ta.hidden = ver;
      $(".md-ferramentas", caixa).hidden = ver;
      previa.hidden = !ver;
      if (ver) {
        previa.innerHTML = renderMarkdown(ta.value) || `<p class="nota">Nada para mostrar.</p>`;
        hidratarImagens(previa);
      }
    };
  }
  for (const b of $$("[data-acao]", caixa)) {
    b.onclick = async () => {
      const a = b.dataset.acao;
      if (a === "negrito") inserir(ta, "**", "**", "texto");
      if (a === "italico") inserir(ta, "*", "*", "texto");
      if (a === "h2") prefixarLinhas(ta, "## ");
      if (a === "h3") prefixarLinhas(ta, "### ");
      if (a === "lista") prefixarLinhas(ta, "- ");
      if (a === "citacao") prefixarLinhas(ta, "> ");
      if (a === "linha") inserir(ta, "\n\n---\n\n");
      if (a === "tabela") inserir(ta, "\n\n| Coluna | Coluna |\n|---|---|\n| ", " |  |\n\n", "texto");
      if (a === "wiki") inserir(ta, "[[", "]]", "Nome da página");
      if (a === "imagem") {
        try {
          const ref = await enviarImagemDoComputador(paginaImagem);
          if (ref) inserir(ta, "\n![", `](${ref})\n`, "Legenda da imagem");
        } catch (e) {
          falha(e);
        }
      }
    };
  }
}

async function viewEditor(main, id, categoriaPadrao) {
  const existente = id ? estado.paginas.find((p) => p.id === id) : null;
  if (id && !existente) return naoEncontrado(main);
  const pid = id || api.novoId();
  const p = existente || { titulo: "", categoria: CATEGORIAS.some((c) => c.id === categoriaPadrao) ? categoriaPadrao : "mundo", resumo: "", conteudo: "", capa: "", liberado: false };
  let capa = p.capa || "";

  main.innerHTML = `
    <form class="editor" id="form-editor" autocomplete="off">
      <div class="editor-topo">
        <h1>${id ? "Editar página" : "Nova página"}</h1>
        <div class="editor-acoes">
          ${id ? `<button type="button" class="btn btn-perigo" id="excluir">Excluir</button>` : ""}
          <a class="btn" href="${id ? "#/pagina/" + id : "#/"}">Cancelar</a>
          <button class="btn btn-ouro" type="submit">Salvar</button>
        </div>
      </div>
      <div class="campos">
        <label class="campo campo-largo"><span>Título</span><input name="titulo" required value="${esc(p.titulo)}" placeholder="Ex.: Porto Vesperal"></label>
        <label class="campo"><span>Categoria</span><select name="categoria">
          ${CATEGORIAS.map((c) => `<option value="${c.id}" ${c.id === p.categoria ? "selected" : ""}>${c.icone} ${esc(c.nome)}</option>`).join("")}
        </select></label>
        <label class="campo campo-total"><span>Resumo <em>(aparece nos cartões e no topo da página)</em></span><input name="resumo" value="${esc(p.resumo)}" placeholder="Uma frase que desperte curiosidade"></label>
        <div class="campo campo-total"><span>Imagem de capa</span>
          <div class="capa-editor">
            <div class="capa-previa" id="capa-previa"></div>
            <div class="pilha-h">
              <button type="button" class="btn" id="capa-enviar">Enviar do computador</button>
              <button type="button" class="btn" id="capa-link">Usar um link</button>
              <button type="button" class="btn-link" id="capa-remover">Remover</button>
            </div>
          </div>
        </div>
        <label class="campo campo-total liberar ${p.liberado ? "ligado" : ""}">
          <input type="checkbox" name="liberado" ${p.liberado ? "checked" : ""}>
          <span class="trilho"></span>
          <span><strong>Liberada para os jogadores</strong><br><em>Desligada, só você vê esta página, inclusive na busca e nos links.</em></span>
        </label>
      </div>
      ${editorMarkdown("conteudo", "📖 Conteúdo da página", p.conteudo)}
      ${editorMarkdown("notas", "🔒 Notas do Mestre: nunca aparecem para os jogadores, nem quando a página for liberada", "", "md-segredo")}
      <details class="ajuda">
        <summary>Dicas de formatação</summary>
        <ul>
          <li><code>## Título</code> cria uma seção; <code>**negrito**</code>, <code>*itálico*</code>.</li>
          <li><code>[[Nome da página]]</code> liga a outra página. Se ela estiver oculta, o jogador vê só o texto, sem link. Use <code>[[Nome|outro texto]]</code> para mudar o texto do link.</li>
          <li><code>&gt; texto</code> vira uma caixa de pergaminho, ótima para descrições lidas em voz alta.</li>
          <li>Imagens: <code>![Legenda](link)</code>. Termine a legenda com <code>|direita</code>, <code>|esquerda</code> ou <code>|larga</code> para posicionar (ex.: <code>![Mapa do porto|larga](...)</code>).</li>
        </ul>
      </details>
    </form>`;

  const form = $("#form-editor");
  const mostrarCapa = () => {
    const el = $("#capa-previa");
    el.innerHTML = capa ? `<img data-img="${esc(capa)}" alt="">` : `<span>Sem capa</span>`;
    hidratarImagens(el);
  };
  mostrarCapa();
  ligarEditorMarkdown($('[data-nome="conteudo"]', form), pid);
  ligarEditorMarkdown($('[data-nome="notas"]', form), "_mestre");

  let sujo = false;
  form.addEventListener("input", () => {
    sujo = true;
    window.onbeforeunload = () => true;
  });
  form.liberado.onchange = () => form.liberado.closest(".liberar").classList.toggle("ligado", form.liberado.checked);

  $("#capa-enviar").onclick = async () => {
    try {
      const ref = await enviarImagemDoComputador(pid);
      if (ref) (capa = ref), mostrarCapa(), (sujo = true);
    } catch (e) {
      falha(e);
    }
  };
  $("#capa-link").onclick = () => {
    const url = prompt("Cole o link (URL) da imagem:", capa.startsWith("img:") ? "" : capa);
    if (url !== null) (capa = url.trim()), mostrarCapa(), (sujo = true);
  };
  $("#capa-remover").onclick = () => ((capa = ""), mostrarCapa(), (sujo = true));

  $("#excluir")?.addEventListener("click", async () => {
    if (!confirm(`Excluir “${p.titulo}” para sempre? As imagens e notas dela também serão apagadas.`)) return;
    try {
      await api.excluirPagina(pid);
      estado.paginas = estado.paginas.filter((x) => x.id !== pid);
      window.onbeforeunload = null;
      aviso("Página excluída");
      location.hash = "#/";
    } catch (e) {
      falha(e);
    }
  });

  form.onsubmit = async (e) => {
    e.preventDefault();
    const titulo = form.titulo.value.trim();
    if (estado.paginas.some((x) => x.id !== pid && norm(x.titulo) === norm(titulo))) {
      if (!confirm("Já existe uma página com esse título. Links [[...]] vão apontar só para uma delas. Salvar mesmo assim?")) return;
    }
    const agora = Date.now();
    const liberado = form.liberado.checked;
    const dados = {
      titulo,
      categoria: form.categoria.value,
      resumo: form.resumo.value.trim(),
      conteudo: form.conteudo.value,
      capa,
      liberado,
      atualizadoEm: agora,
    };
    if (!existente) dados.criadoEm = agora;
    if (liberado && !existente?.liberado) dados.liberadoEm = agora;
    const botao = $('button[type="submit"]', form);
    botao.disabled = true;
    try {
      await api.salvarPagina(pid, dados);
      await api.salvarSegredo(pid, form.notas.value);
      if (existente) Object.assign(existente, dados);
      else estado.paginas.push({ id: pid, ...dados });
      window.onbeforeunload = null;
      aviso("Página salva");
      location.hash = "#/pagina/" + pid;
    } catch (err) {
      botao.disabled = false;
      falha(err);
    }
  };

  if (id) {
    const notas = await api.obterSegredo(id).catch(falha);
    if (!sujo && form.isConnected) {
      form.notas.value = notas || "";
      form.notas.dispatchEvent(new Event("input"));
      sujo = false;
      window.onbeforeunload = null;
    }
  }
}

// ---------- Configurações ----------

async function viewConfig(main) {
  let capa = estado.campanha.capa || "";
  main.innerHTML = `
    <div class="painel">
      <h1>Configurações</h1>
      <form id="form-campanha" class="cartao-form">
        <h2>Campanha</h2>
        <label class="campo"><span>Nome</span><input name="nome" value="${esc(estado.campanha.nome)}"></label>
        <label class="campo"><span>Subtítulo</span><input name="subtitulo" value="${esc(estado.campanha.subtitulo)}" placeholder="Uma frase de efeito para a página inicial"></label>
        <div class="campo"><span>Imagem da página inicial</span>
          <div class="capa-editor"><div class="capa-previa" id="capa-previa"></div>
            <div class="pilha-h"><button type="button" class="btn" id="capa-enviar">Enviar do computador</button>
            <button type="button" class="btn-link" id="capa-remover">Remover</button></div></div>
        </div>
        <button class="btn btn-ouro" type="submit">Salvar campanha</button>
      </form>
      <form id="form-acesso" class="cartao-form">
        <h2>Jogadores</h2>
        <p class="nota">E-mails Google dos jogadores, um por linha. Eles só veem as páginas marcadas como liberadas.
        Você (o mestre) é definido nas regras do Firestore, não aqui.</p>
        <textarea name="jogadores" rows="6" placeholder="jogador1@gmail.com&#10;jogador2@gmail.com">Carregando…</textarea>
        <button class="btn btn-ouro" type="submit">Salvar jogadores</button>
      </form>
    </div>`;

  const mostrarCapa = () => {
    const el = $("#capa-previa");
    el.innerHTML = capa ? `<img data-img="${esc(capa)}" alt="">` : `<span>Sem imagem</span>`;
    hidratarImagens(el);
  };
  mostrarCapa();
  $("#capa-enviar").onclick = async () => {
    try {
      const ref = await enviarImagemDoComputador("_campanha");
      if (ref) (capa = ref), mostrarCapa();
    } catch (e) {
      falha(e);
    }
  };
  $("#capa-remover").onclick = () => ((capa = ""), mostrarCapa());

  $("#form-campanha").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const dados = { nome: f.nome.value.trim(), subtitulo: f.subtitulo.value.trim(), capa };
    try {
      await api.salvarCampanha(dados);
      Object.assign(estado.campanha, dados);
      atualizarMarca();
      aviso("Campanha salva");
    } catch (err) {
      falha(err);
    }
  };

  const fa = $("#form-acesso");
  try {
    const acesso = await api.obterAcesso();
    fa.jogadores.value = (acesso.jogadores || []).join("\n");
  } catch (e) {
    fa.jogadores.value = "";
    falha(e);
  }
  fa.onsubmit = async (e) => {
    e.preventDefault();
    const jogadores = [...new Set(fa.jogadores.value.split(/[\s,;]+/).map((s) => s.trim().toLowerCase()).filter((s) => s.includes("@")))];
    try {
      await api.salvarAcesso({ jogadores });
      fa.jogadores.value = jogadores.join("\n");
      aviso(`${jogadores.length} ${jogadores.length === 1 ? "jogador salvo" : "jogadores salvos"}`);
    } catch (err) {
      falha(err);
    }
  };
}

iniciar();
