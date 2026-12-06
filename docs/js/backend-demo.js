// Modo demonstração: mesmos recursos do Firebase, mas tudo fica no navegador (localStorage).
// Serve para ver o site funcionando antes de configurar o Firebase: abra index.html?demo
const CHAVE = "dnd-heist-demo";
let dados, ouvinte;

const salvar = () => {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(dados));
  } catch {
    throw new Error("O armazenamento do navegador encheu (o modo demonstração guarda pouca coisa).");
  }
};

const usuario = (papel) => ({
  nome: papel === "mestre" ? "Mestre (demo)" : "Jogador (demo)",
  email: papel === "mestre" ? "mestre@exemplo.com" : "jogador@exemplo.com",
  foto: "",
});

export function iniciar() {
  try {
    dados = JSON.parse(localStorage.getItem(CHAVE) || "null");
  } catch {
    dados = null;
  }
  if (!dados) {
    dados = exemplo();
    salvar();
  }
}

export function aoMudarUsuario(cb) {
  ouvinte = cb;
  const papel = sessionStorage.getItem(CHAVE + "-papel");
  cb(papel ? usuario(papel) : null);
}

export async function login(papel = "mestre") {
  sessionStorage.setItem(CHAVE + "-papel", papel);
  ouvinte(usuario(papel));
}

export async function logout() {
  sessionStorage.removeItem(CHAVE + "-papel");
  ouvinte(null);
}

export async function descobrirPapel() {
  return sessionStorage.getItem(CHAVE + "-papel");
}

export async function listarPaginas(papel) {
  const todas = Object.entries(dados.paginas).map(([id, p]) => ({ id, ...p }));
  return papel === "mestre" ? todas : todas.filter((p) => p.liberado);
}

export async function salvarPagina(id, d) {
  dados.paginas[id] = { ...dados.paginas[id], ...d };
  salvar();
}

export async function excluirPagina(id) {
  delete dados.paginas[id];
  delete dados.segredos[id];
  for (const [k, v] of Object.entries(dados.imagens)) if (v.pagina === id) delete dados.imagens[k];
  salvar();
}

export const obterSegredo = async (id) => dados.segredos[id] || "";
export async function salvarSegredo(id, notas) {
  dados.segredos[id] = notas;
  salvar();
}

export const obterCampanha = async () => dados.campanha;
export async function salvarCampanha(d) {
  dados.campanha = { ...dados.campanha, ...d };
  salvar();
}

export const obterAcesso = async () => dados.acesso;
export async function salvarAcesso(d) {
  dados.acesso = d;
  salvar();
}

export const novoId = () => Math.random().toString(36).slice(2, 12);

export async function enviarImagem(pagina, img) {
  const id = novoId();
  dados.imagens[id] = { pagina, dados: img };
  try {
    salvar();
  } catch (e) {
    delete dados.imagens[id];
    throw e;
  }
  return id;
}

export const obterImagem = async (id) => dados.imagens[id]?.dados || null;

export function reiniciarDemo() {
  localStorage.removeItem(CHAVE);
}

function exemplo() {
  const agora = Date.now();
  const p = (titulo, categoria, resumo, conteudo, liberado, dias) => ({
    titulo, categoria, resumo, conteudo, liberado, capa: "",
    criadoEm: agora - dias * 864e5, atualizadoEm: agora - dias * 864e5,
    liberadoEm: liberado ? agora - dias * 864e5 : null,
  });
  return {
    campanha: { nome: "Campanha de Exemplo", subtitulo: "Uma biblioteca de demonstração: tudo aqui pode ser apagado.", capa: "" },
    acesso: { jogadores: ["jogador@exemplo.com"] },
    imagens: {},
    paginas: {
      cidade: p("Porto Vesperal", "locais", "Cidade portuária onde todo cofre tem dono, e todo dono tem um preço.",
`Porto Vesperal cresceu em volta de um porto profundo e de uma regra simples: **o que entra pelo mar paga imposto, o que sai pela noite não**.

## Distritos

- **A Colina dos Selos** — mansões dos mercadores e o banco da [[Casa Aurífera]].
- **O Fundo** — docas, tavernas e o mercado que só abre depois da meia-noite.
- **A Ponte Velha** — território neutro, onde as facções negociam.

> O sino do farol toca três vezes ao anoitecer. Depois do terceiro toque, a guarda da cidade não desce mais até o Fundo.

## Rumores comuns

| Rumor | Quem conta |
|---|---|
| O banco tem um cofre que ninguém nunca viu aberto. | Estivadores |
| A Baronesa paga em ouro por informação sobre o Conselho. | Cartomantes do Fundo |`, true, 6),
      casa: p("Casa Aurífera", "faccoes", "O banco mais antigo da cidade e o cliente mais perigoso de todos.",
`A Casa Aurífera guarda o ouro de metade dos mercadores de [[Porto Vesperal]]. Oficialmente é só um banco.

## O que se sabe

- Comandada pela [[Baronesa Ilsa Corvane]].
- Os guardas usam capas cinza e nunca falam em serviço.
- Ninguém lembra a última vez que um roubo ao banco deu certo.`, true, 5),
      baronesa: p("Baronesa Ilsa Corvane", "personagens", "Banqueira, colecionadora e a pessoa mais educada que você vai temer.",
`Ilsa Corvane é a face pública da [[Casa Aurífera]]. Recebe visitas às quintas-feiras, sempre com chá e sempre com um contrato na mesa.

> "Tudo tem um valor, querido. A arte está em descobrir quem ainda não sabe disso."`, true, 4),
      cofre: p("O Cofre Sem Porta", "golpes", "O grande alvo da campanha.",
`O cofre principal da [[Casa Aurífera]] não tem porta. Para entrar, é preciso...

*(Esta página ainda não foi liberada: os jogadores não a veem nem na busca.)*`, false, 2),
      sessao1: p("Sessão 01 — O Convite", "sessoes", "O grupo se conhece numa taverna do Fundo e recebe a primeira proposta.",
`O grupo se encontrou na taverna *A Âncora Torta*, em [[Porto Vesperal]], cada um com uma carta sem assinatura.

## Acontecimentos

1. A carta levava todos à mesma mesa.
2. Um mensageiro deixou um mapa da Colina dos Selos e sumiu.
3. Alguém mencionou o [[O Cofre Sem Porta|cofre que ninguém viu aberto]].`, true, 1),
      regras: p("Regras da Casa", "regras", "Combinados da mesa.",
`- **Inspiração** é dada por boas ideias de plano, não só por interpretação.
- **Flashbacks**: uma vez por golpe, cada personagem pode revelar que se preparou para algo.`, true, 7),
    },
    segredos: {
      casa: "A Casa Aurífera é a fachada de uma guilda de ladrões: o banco rouba os próprios clientes e culpa \"assaltantes\".",
      baronesa: "Ilsa foi quem enviou as cartas para o grupo. Quer usá-los como bodes expiatórios.",
      cofre: "A entrada é pelo fundo do porto: o cofre fica abaixo do nível do mar.",
    },
  };
}
