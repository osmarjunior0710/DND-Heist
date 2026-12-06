// Acesso aos dados pelo Firebase (Auth com Google + Firestore).
// Quem pode ler o quê é decidido pelas regras em firestore.rules, não por este arquivo.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, signOut, onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, doc, getDoc, getDocs, setDoc, deleteDoc, collection, query, where, limit,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

let auth, db;

const negado = (e) => e?.code === "permission-denied";

export function iniciar(config) {
  const app = initializeApp(config);
  auth = getAuth(app);
  db = getFirestore(app);
}

export function aoMudarUsuario(cb) {
  onAuthStateChanged(auth, (u) => cb(u ? { nome: u.displayName, email: u.email, foto: u.photoURL } : null));
}

export async function login() {
  const provedor = new GoogleAuthProvider();
  provedor.setCustomParameters({ prompt: "select_account" });
  try {
    await signInWithPopup(auth, provedor);
  } catch (e) {
    if (e?.code === "auth/popup-blocked") return signInWithRedirect(auth, provedor);
    if (e?.code === "auth/popup-closed-by-user" || e?.code === "auth/cancelled-popup-request") return;
    throw e;
  }
}

export const logout = () => signOut(auth);

// O mestre é o único que consegue ler config/acesso; um jogador só consegue ler páginas liberadas.
export async function descobrirPapel() {
  try {
    await getDoc(doc(db, "config", "acesso"));
    return "mestre";
  } catch (e) {
    if (!negado(e)) throw e;
  }
  try {
    await getDocs(query(collection(db, "paginas"), where("liberado", "==", true), limit(1)));
    return "jogador";
  } catch (e) {
    if (negado(e)) return null;
    throw e;
  }
}

export async function listarPaginas(papel) {
  const ref = collection(db, "paginas");
  const snap = await getDocs(papel === "mestre" ? ref : query(ref, where("liberado", "==", true)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function salvarPagina(id, dados) {
  await setDoc(doc(db, "paginas", id), dados, { merge: true });
}

export async function excluirPagina(id) {
  const imgs = await getDocs(query(collection(db, "imagens"), where("pagina", "==", id)));
  await Promise.all(imgs.docs.map((d) => deleteDoc(d.ref)));
  await deleteDoc(doc(db, "segredos", id));
  await deleteDoc(doc(db, "paginas", id));
}

export async function obterSegredo(id) {
  const s = await getDoc(doc(db, "segredos", id));
  return s.exists() ? s.data().notas || "" : "";
}

export async function salvarSegredo(id, notas) {
  await setDoc(doc(db, "segredos", id), { notas });
}

export async function obterCampanha() {
  const s = await getDoc(doc(db, "config", "campanha"));
  return s.exists() ? s.data() : null;
}

export async function salvarCampanha(dados) {
  await setDoc(doc(db, "config", "campanha"), dados, { merge: true });
}

export async function obterAcesso() {
  const s = await getDoc(doc(db, "config", "acesso"));
  return s.exists() ? s.data() : { jogadores: [] };
}

export async function salvarAcesso(dados) {
  await setDoc(doc(db, "config", "acesso"), dados);
}

export const novoId = () => doc(collection(db, "paginas")).id;

// Imagens ficam no próprio Firestore (já comprimidas), cada uma ligada a uma página:
// o jogador só consegue carregá-la se a página estiver liberada.
export async function enviarImagem(pagina, dados) {
  const ref = doc(collection(db, "imagens"));
  await setDoc(ref, { pagina, dados, criadoEm: Date.now() });
  return ref.id;
}

export async function obterImagem(id) {
  try {
    const s = await getDoc(doc(db, "imagens", id));
    return s.exists() ? s.data().dados : null;
  } catch (e) {
    if (negado(e)) return null;
    throw e;
  }
}
