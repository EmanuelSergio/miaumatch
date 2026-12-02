import express from 'express';
import { ObjectId } from 'mongodb';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { conectar, col } from './db.js';
import { gerarPerfil, respostaDoGato, primeiraMensagem } from './perfil.js';

const app = express();
app.use(express.json());
app.use(express.static(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public')));

const CAT_API = 'https://api.thecatapi.com/v1/images/search';
const CAT_API_KEY = process.env.CAT_API_KEY || '';

const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

function oid(id) {
  if (!ObjectId.isValid(id)) {
    const e = new Error('id inválido');
    e.status = 400;
    throw e;
  }
  return new ObjectId(id);
}

// ---------- Usuários ----------

// Login simples: cria o usuário se não existir (upsert)
app.post('/api/login', wrap(async (req, res) => {
  const username = String(req.body.username || '').trim().toLowerCase();
  if (!/^[a-z0-9_.-]{2,20}$/.test(username)) {
    return res.status(400).json({ erro: 'Use de 2 a 20 letras, números, ponto, _ ou -' });
  }
  const user = await col.users.findOneAndUpdate(
    { username },
    { $setOnInsert: { username, criadoEm: new Date() } },
    { upsert: true, returnDocument: 'after' },
  );
  res.json(user);
}));

// ---------- Feed ----------

// Busca novas fotos na TheCatAPI e salva como perfis na coleção "cats"
async function importarGatos(qtd = 10) {
  const params = new URLSearchParams({ limit: String(qtd), mime_types: 'jpg,png' });
  if (CAT_API_KEY) params.set('has_breeds', '1');
  const resp = await fetch(`${CAT_API}?${params}`, {
    headers: CAT_API_KEY ? { 'x-api-key': CAT_API_KEY } : {},
  });
  if (!resp.ok) throw new Error(`TheCatAPI respondeu ${resp.status}`);
  const imagens = await resp.json();

  if (!imagens.length) return 0;
  // upsert em lote: insere o gato só se ainda não existir
  const ops = imagens.map((img) => {
    const perfil = gerarPerfil(img);
    return {
      updateOne: {
        filter: { _id: perfil._id },
        update: {
          $setOnInsert: { ...perfil, likes: 0, dislikes: 0, superlikes: 0, criadoEm: new Date() },
        },
        upsert: true,
      },
    };
  });
  const r = await col.cats.bulkWrite(ops, { ordered: false });
  return r.upsertedCount;
}

app.get('/api/feed', wrap(async (req, res) => {
  const userId = oid(req.query.userId);
  try {
    await importarGatos(10);
  } catch (e) {
    console.warn('Falha ao buscar na TheCatAPI, usando gatos já salvos:', e.message);
  }
  // Gatos que o usuário ainda não avaliou, em ordem aleatória
  const vistos = await col.swipes.distinct('catId', { userId });
  const gatos = await col.cats.aggregate([
    { $match: { _id: { $nin: vistos } } },
    { $sample: { size: 10 } },
    { $project: { exigencia: 0 } },
  ]).toArray();
  res.json(gatos);
}));

// ---------- Swipe e Match ----------

app.post('/api/swipe', wrap(async (req, res) => {
  const userId = oid(req.body.userId);
  const { catId, tipo } = req.body;
  if (!['like', 'dislike', 'superlike'].includes(tipo)) {
    return res.status(400).json({ erro: 'tipo inválido' });
  }
  const cat = await col.cats.findOne({ _id: catId });
  if (!cat) return res.status(404).json({ erro: 'gato não encontrado' });

  try {
    await col.swipes.insertOne({ userId, catId, tipo, criadoEm: new Date() });
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ erro: 'Você já avaliou esse gato' });
    throw e;
  }

  // Contador atômico no documento do gato
  const campo = { like: 'likes', dislike: 'dislikes', superlike: 'superlikes' }[tipo];
  await col.cats.updateOne({ _id: catId }, { $inc: { [campo]: 1 } });

  // O gato gosta de volta? Super like sempre dá match.
  let match = null;
  const deuMatch = tipo === 'superlike' || (tipo === 'like' && Math.random() >= cat.exigencia);
  if (deuMatch) {
    const doc = {
      userId,
      catId,
      criadoEm: new Date(),
      mensagens: [{ de: 'cat', texto: primeiraMensagem(cat), em: new Date() }],
    };
    const r = await col.matches.insertOne(doc);
    match = { _id: r.insertedId, cat: { _id: cat._id, nome: cat.nome, url: cat.url } };
  }
  res.json({ ok: true, match });
}));

// ---------- Matches e chat ----------

app.get('/api/matches', wrap(async (req, res) => {
  const userId = oid(req.query.userId);
  const matches = await col.matches.aggregate([
    { $match: { userId } },
    { $sort: { criadoEm: -1 } },
    { $lookup: { from: 'cats', localField: 'catId', foreignField: '_id', as: 'cat' } },
    { $unwind: '$cat' },
    {
      $project: {
        criadoEm: 1,
        'cat._id': 1, 'cat.nome': 1, 'cat.url': 1,
        ultima: { $last: '$mensagens' },
        total: { $size: '$mensagens' },
      },
    },
  ]).toArray();
  res.json(matches);
}));

app.get('/api/matches/:id', wrap(async (req, res) => {
  const [match] = await col.matches.aggregate([
    { $match: { _id: oid(req.params.id) } },
    { $lookup: { from: 'cats', localField: 'catId', foreignField: '_id', as: 'cat' } },
    { $unwind: '$cat' },
    { $project: { 'cat.exigencia': 0 } },
  ]).toArray();
  if (!match) return res.status(404).json({ erro: 'match não encontrado' });
  res.json(match);
}));

app.post('/api/matches/:id/mensagens', wrap(async (req, res) => {
  const texto = String(req.body.texto || '').trim().slice(0, 500);
  if (!texto) return res.status(400).json({ erro: 'mensagem vazia' });
  const novas = [
    { de: 'user', texto, em: new Date() },
    { de: 'cat', texto: respostaDoGato(texto), em: new Date(Date.now() + 1) },
  ];
  // $push com $each: adiciona as duas mensagens no array embutido
  const r = await col.matches.findOneAndUpdate(
    { _id: oid(req.params.id) },
    { $push: { mensagens: { $each: novas } } },
    { returnDocument: 'after', projection: { mensagens: 1 } },
  );
  if (!r) return res.status(404).json({ erro: 'match não encontrado' });
  res.json(r.mensagens);
}));

// ---------- Ranking e estatísticas (Aggregation Pipeline) ----------

app.get('/api/ranking', wrap(async (req, res) => {
  const ranking = await col.swipes.aggregate([
    {
      $group: {
        _id: '$catId',
        likes: { $sum: { $cond: [{ $eq: ['$tipo', 'like'] }, 1, 0] } },
        superlikes: { $sum: { $cond: [{ $eq: ['$tipo', 'superlike'] }, 1, 0] } },
        dislikes: { $sum: { $cond: [{ $eq: ['$tipo', 'dislike'] }, 1, 0] } },
      },
    },
    // Pontuação: like = 1, super like = 3, dislike = -1
    { $addFields: { pontos: { $subtract: [{ $add: ['$likes', { $multiply: ['$superlikes', 3] }] }, '$dislikes'] } } },
    { $match: { pontos: { $gt: 0 } } },
    { $sort: { pontos: -1, superlikes: -1 } },
    { $limit: 10 },
    { $lookup: { from: 'cats', localField: '_id', foreignField: '_id', as: 'cat' } },
    { $unwind: '$cat' },
    { $project: { pontos: 1, likes: 1, superlikes: 1, dislikes: 1, 'cat.nome': 1, 'cat.url': 1, 'cat.idade': 1 } },
  ]).toArray();
  res.json(ranking);
}));

app.get('/api/stats', wrap(async (req, res) => {
  const userId = oid(req.query.userId);
  const [r] = await col.swipes.aggregate([
    { $match: { userId } },
    {
      $facet: {
        porTipo: [{ $group: { _id: '$tipo', total: { $sum: 1 } } }],
        tagsFavoritas: [
          { $match: { tipo: { $in: ['like', 'superlike'] } } },
          { $lookup: { from: 'cats', localField: 'catId', foreignField: '_id', as: 'cat' } },
          { $unwind: '$cat' },
          { $unwind: '$cat.tags' },
          { $group: { _id: '$cat.tags', total: { $sum: 1 } } },
          { $sort: { total: -1 } },
          { $limit: 5 },
        ],
      },
    },
  ]).toArray();

  const tipos = Object.fromEntries(r.porTipo.map((t) => [t._id, t.total]));
  const like = tipos.like || 0;
  const superlike = tipos.superlike || 0;
  const dislike = tipos.dislike || 0;
  const total = like + superlike + dislike;
  const matches = await col.matches.countDocuments({ userId });
  res.json({
    total, like, superlike, dislike, matches,
    aprovacao: total ? Math.round(((like + superlike) / total) * 100) : 0,
    taxaMatch: like + superlike ? Math.round((matches / (like + superlike)) * 100) : 0,
    tagsFavoritas: r.tagsFavoritas,
    gatosNoBanco: await col.cats.estimatedDocumentCount(),
  });
}));

// ---------- Erros ----------

app.use((err, req, res, _next) => {
  if (!err.status) console.error(err);
  res.status(err.status || 500).json({ erro: err.status ? err.message : 'Erro interno' });
});

const PORT = Number(process.env.PORT) || 3000;
conectar()
  .then(() => app.listen(PORT, () => console.log(`MiauMatch em http://localhost:${PORT}`)))
  .catch((e) => {
    console.error('Não foi possível conectar ao MongoDB. Ele está rodando? (npm run db)\n', e.message);
    process.exit(1);
  });
