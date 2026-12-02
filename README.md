# 🐾 MiauMatch – Tinder de gatos com MongoDB

Trabalho final de Banco de Dados Avançado. A proposta está em
[docs/PROPOSTA.md](docs/PROPOSTA.md) (versão Word: `docs/Proposta_MiauMatch.docx`).

## Como rodar

Pré-requisitos: Node.js 18+ e Docker Desktop aberto.

```bash
npm install
npm run db      # sobe o MongoDB 7 em um container (porta 27017)
npm start       # http://localhost:3000
```

Variáveis opcionais (veja `.env.example`): `MONGO_URL`, `MONGO_DB`, `PORT` e
`CAT_API_KEY`. Com uma chave gratuita da TheCatAPI, os perfis também trazem a
raça e o temperamento (`subdocumento raca`), o que mostra o esquema flexível.

Controles: arraste o cartão ou use as setas ← (não), → (like), ↑ (super like).

## Onde está o MongoDB no código

| Conceito NoSQL                         | Onde                                        |
|----------------------------------------|---------------------------------------------|
| Índice único simples e composto        | `src/db.js`                                 |
| `upsert` + `$setOnInsert` (login)      | `POST /api/login`                           |
| `bulkWrite` com upsert (importar API)  | `importarGatos()` em `src/server.js`        |
| `distinct` + `$nin` + `$sample` (feed) | `GET /api/feed`                             |
| Erro de chave duplicada (E11000)       | `POST /api/swipe`                           |
| Contador atômico `$inc`                | `POST /api/swipe`                           |
| Documento embutido + `$push $each`     | `POST /api/matches/:id/mensagens`           |
| `$lookup`, `$unwind`, `$last`, `$size` | `GET /api/matches`                          |
| `$group`, `$cond`, `$addFields`, `$sort` | `GET /api/ranking`                        |
| `$facet` (várias agregações em uma)    | `GET /api/stats`                            |

## Consultas para mostrar na apresentação (mongosh)

```bash
docker exec -it miaumatch-mongo mongosh miaumatch
```

```js
db.cats.countDocuments()
db.cats.findOne()
db.cats.find({ raca: { $exists: true } })            // esquema flexível
db.cats.find({ tags: "sachê" }, { nome: 1, tags: 1 }) // busca em array
db.swipes.find().sort({ criadoEm: -1 }).limit(5)
db.matches.findOne({}, { mensagens: { $slice: -3 } }) // últimas mensagens embutidas
db.swipes.getIndexes()
db.swipes.aggregate([{ $group: { _id: "$tipo", total: { $sum: 1 } } }])
db.swipes.find({ userId: ObjectId("...") }).explain("executionStats") // uso do índice
```
