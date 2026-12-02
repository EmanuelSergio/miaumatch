const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

let usuario = JSON.parse(localStorage.getItem('miauUser') || 'null');
let fila = [];          // gatos ainda não exibidos
let ocupado = false;    // evita swipes duplos
let matchAberto = null; // id do match no chat

async function api(url, opts = {}) {
  const resp = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(data.erro || `Erro ${resp.status}`);
  return data;
}

function esc(s = '') {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---------- Login ----------

$('#form-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('#login-erro').textContent = '';
  try {
    usuario = await api('/api/login', { method: 'POST', body: { username: $('#username').value } });
    localStorage.setItem('miauUser', JSON.stringify(usuario));
    iniciar();
  } catch (err) {
    $('#login-erro').textContent = err.message;
  }
});

$('#sair').addEventListener('click', () => {
  localStorage.removeItem('miauUser');
  location.reload();
});

function iniciar() {
  $('#login').classList.add('escondido');
  $('#app').classList.remove('escondido');
  $('#quem').textContent = '@' + usuario.username;
  carregarFeed();
}

// ---------- Abas ----------

function mostrarAba(nome) {
  $$('.aba').forEach((a) => a.classList.add('escondido'));
  $('#aba-' + nome).classList.remove('escondido');
  $$('nav button').forEach((b) => b.classList.toggle('ativo', b.dataset.aba === nome));
  if (nome === 'matches') carregarMatches();
  if (nome === 'ranking') carregarRanking();
  if (nome === 'perfil') carregarStats();
}
$$('nav button').forEach((b) => b.addEventListener('click', () => mostrarAba(b.dataset.aba)));

// ---------- Feed / cartões ----------

async function carregarFeed() {
  const pilha = $('#pilha');
  if (!pilha.children.length) pilha.innerHTML = '<div class="vazio">Procurando gatinhos... 🐱</div>';
  try {
    const novos = await api('/api/feed?userId=' + usuario._id);
    const ids = new Set(fila.map((g) => g._id));
    fila.push(...novos.filter((g) => !ids.has(g._id)));
    renderPilha();
  } catch (err) {
    pilha.innerHTML = `<div class="vazio">😿 ${esc(err.message)}<button class="link" onclick="carregarFeed()">tentar de novo</button></div>`;
  }
}

function renderPilha() {
  const pilha = $('#pilha');
  pilha.innerHTML = '';
  if (!fila.length) {
    pilha.innerHTML = '<div class="vazio">Acabaram os gatos por agora 😿<button class="link" onclick="carregarFeed()">buscar mais</button></div>';
    return;
  }
  // mostra até 3 cartões; o primeiro da fila fica por cima
  fila.slice(0, 3).reverse().forEach((g, i, arr) => {
    const card = criarCard(g);
    const prof = arr.length - 1 - i;
    card.style.transform = `scale(${1 - prof * 0.04}) translateY(${prof * 10}px)`;
    pilha.appendChild(card);
  });
  ativarArraste(pilha.lastElementChild);
  if (fila.length < 4) carregarFeed();
}

function criarCard(g) {
  const div = document.createElement('div');
  div.className = 'card';
  div.style.backgroundImage = `url("${g.url}")`;
  div.dataset.id = g._id;
  div.innerHTML = `
    <div class="selo s-like">LIKE</div>
    <div class="selo s-nope">NOPE</div>
    <div class="selo s-super">SUPER</div>
    <div class="info">
      <h3>${esc(g.nome)} <small>${g.idade} ${g.idade === 1 ? 'ano' : 'anos'}</small></h3>
      ${g.raca ? `<div class="raca">🧬 ${esc(g.raca.nome)} · ${esc(g.raca.origem || '')}</div>` : ''}
      <p class="bio">${esc(g.bio)}</p>
      <div class="tags">${g.tags.map((t) => `<span class="tag">#${esc(t)}</span>`).join('')}</div>
    </div>`;
  return div;
}

function ativarArraste(card) {
  let x0 = 0, y0 = 0, dx = 0, dy = 0, ativo = false;
  card.addEventListener('pointerdown', (e) => {
    ativo = true; x0 = e.clientX; y0 = e.clientY;
    card.setPointerCapture(e.pointerId);
    card.classList.add('arrastando');
  });
  card.addEventListener('pointermove', (e) => {
    if (!ativo) return;
    dx = e.clientX - x0; dy = e.clientY - y0;
    card.style.transform = `translate(${dx}px, ${dy}px) rotate(${dx / 15}deg)`;
    card.querySelector('.s-like').style.opacity = Math.max(0, dx / 100);
    card.querySelector('.s-nope').style.opacity = Math.max(0, -dx / 100);
    card.querySelector('.s-super').style.opacity = Math.max(0, -dy / 100 - Math.abs(dx) / 200);
  });
  const soltar = () => {
    if (!ativo) return;
    ativo = false;
    card.classList.remove('arrastando');
    if (dx > 110) swipe('like');
    else if (dx < -110) swipe('dislike');
    else if (dy < -120) swipe('superlike');
    else {
      card.style.transform = '';
      card.querySelectorAll('.selo').forEach((s) => (s.style.opacity = 0));
    }
    dx = dy = 0;
  };
  card.addEventListener('pointerup', soltar);
  card.addEventListener('pointercancel', soltar);
}

async function swipe(tipo) {
  if (ocupado || !fila.length) return;
  ocupado = true;
  const gato = fila[0];
  const card = $('#pilha').lastElementChild;
  const destino = { like: 'translate(150%, 0) rotate(30deg)', dislike: 'translate(-150%, 0) rotate(-30deg)', superlike: 'translate(0, -150%)' }[tipo];
  if (card?.classList.contains('card')) {
    card.querySelector({ like: '.s-like', dislike: '.s-nope', superlike: '.s-super' }[tipo]).style.opacity = 1;
    card.style.transform = destino;
  }
  try {
    const r = await api('/api/swipe', { method: 'POST', body: { userId: usuario._id, catId: gato._id, tipo } });
    if (r.match) mostrarMatch(r.match);
  } catch (err) {
    console.warn(err.message);
  }
  await new Promise((ok) => setTimeout(ok, 250));
  fila.shift();
  renderPilha();
  ocupado = false;
}

$$('.btn-acao').forEach((b) => b.addEventListener('click', () => swipe(b.dataset.tipo)));
document.addEventListener('keydown', (e) => {
  if ($('#aba-descobrir').classList.contains('escondido') || e.target.tagName === 'INPUT') return;
  if (e.key === 'ArrowRight') swipe('like');
  if (e.key === 'ArrowLeft') swipe('dislike');
  if (e.key === 'ArrowUp') swipe('superlike');
});

// ---------- Match ----------

function mostrarMatch(m) {
  $('#match-foto').src = m.cat.url;
  $('#match-texto').textContent = `Você e ${m.cat.nome} se curtiram!`;
  $('#modal-match').classList.remove('escondido');
  $('#match-conversar').onclick = () => { fecharModal(); abrirChat(m._id); };
}
function fecharModal() { $('#modal-match').classList.add('escondido'); }
$('#match-fechar').addEventListener('click', fecharModal);

async function carregarMatches() {
  const lista = $('#lista-matches');
  const matches = await api('/api/matches?userId=' + usuario._id);
  lista.innerHTML = matches.length
    ? matches.map((m) => `
      <li data-id="${m._id}">
        <img src="${m.cat.url}" alt="" />
        <div class="txt"><strong>${esc(m.cat.nome)}</strong>
          <small>${m.ultima.de === 'user' ? 'Você: ' : ''}${esc(m.ultima.texto)}</small></div>
      </li>`).join('')
    : '<p class="nada">Nenhum match ainda. Vai deslizando! 😼</p>';
  lista.querySelectorAll('li').forEach((li) => li.addEventListener('click', () => abrirChat(li.dataset.id)));
}

// ---------- Chat ----------

async function abrirChat(id) {
  matchAberto = id;
  const m = await api('/api/matches/' + id);
  $$('.aba').forEach((a) => a.classList.add('escondido'));
  $('#aba-chat').classList.remove('escondido');
  $$('nav button').forEach((b) => b.classList.toggle('ativo', b.dataset.aba === 'matches'));
  $('#chat-foto').src = m.cat.url;
  $('#chat-nome').textContent = m.cat.nome;
  renderMensagens(m.mensagens);
  $('#texto').focus();
}

function renderMensagens(msgs) {
  const box = $('#mensagens');
  box.innerHTML = msgs.map((m) => `<div class="msg ${m.de}">${esc(m.texto)}</div>`).join('');
  box.scrollTop = box.scrollHeight;
}

$('#form-msg').addEventListener('submit', async (e) => {
  e.preventDefault();
  const texto = $('#texto').value.trim();
  if (!texto) return;
  $('#texto').value = '';
  const msgs = await api(`/api/matches/${matchAberto}/mensagens`, { method: 'POST', body: { texto } });
  renderMensagens(msgs.slice(0, -1));
  setTimeout(() => renderMensagens(msgs), 700); // o gato "digitando"
});
$('#voltar').addEventListener('click', () => mostrarAba('matches'));

// ---------- Ranking ----------

async function carregarRanking() {
  const r = await api('/api/ranking');
  $('#lista-ranking').innerHTML = r.length
    ? r.map((g, i) => `
      <li>
        <span class="pos">${i + 1}</span>
        <img src="${g.cat.url}" alt="" />
        <div class="txt"><strong>${esc(g.cat.nome)}</strong>
          <small>♥ ${g.likes} · ★ ${g.superlikes} · ✕ ${g.dislikes}</small></div>
        <span class="pts">${g.pontos} pts</span>
      </li>`).join('')
    : '<p class="nada">Ninguém avaliou nenhum gato ainda.</p>';
}

// ---------- Estatísticas ----------

async function carregarStats() {
  const s = await api('/api/stats?userId=' + usuario._id);
  const card = (n, t) => `<div class="stat"><b>${n}</b><span>${t}</span></div>`;
  $('#stats').innerHTML =
    card(s.total, 'gatos avaliados') +
    card(s.matches, 'matches') +
    card(s.like, 'likes ♥') +
    card(s.superlike, 'super likes ★') +
    card(s.dislike, 'dislikes ✕') +
    card(s.aprovacao + '%', 'taxa de aprovação') +
    `<div class="stat largo"><span>Seus gostos (tags dos gatos que você curtiu)</span>
      <div class="tags">${s.tagsFavoritas.map((t) => `<span class="tag">#${esc(t._id)} (${t.total})</span>`).join('') || '<small>—</small>'}</div></div>` +
    `<div class="stat largo"><span>🗄️ Gatos salvos no MongoDB: <strong>${s.gatosNoBanco}</strong></span></div>`;
}

if (usuario) iniciar();
