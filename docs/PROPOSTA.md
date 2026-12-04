# Proposta de Trabalho Final – Banco de Dados Avançado

**Projeto:** MiauMatch – um "Tinder" de gatos
**Solução NoSQL:** MongoDB (banco orientado a documentos)
**Integrantes:** Emanuel Sergio Girardi e Gabriel Tormena Vargas

---

## 1. Cenário

Aplicativos de "match" (como o Tinder) apresentam perfis um a um e o usuário
decide se gostou (deslizar para a direita) ou não (deslizar para a esquerda).
O cenário escolhido aplica essa ideia a fotos de gatos: o usuário vê perfis de
gatos, dá *like*, *dislike* ou *super like*, e, se o gato "gostar de volta",
acontece um **match**, que abre uma conversa com o gato.

As fotos vêm da API pública **TheCatAPI** (https://thecatapi.com). Todos os
dados da aplicação (usuários, perfis de gatos, avaliações, matches e conversas)
ficam armazenados no **MongoDB**.

Esse cenário é adequado a um banco NoSQL porque:

- os dados chegam de uma API externa em **JSON** e com formato variável (alguns
  gatos têm raça e temperamento, outros não), o que combina com o **esquema
  flexível** de documentos;
- há um volume grande de escritas pequenas e rápidas (cada *swipe* é um
  documento);
- conversas de um match são naturalmente **documentos aninhados** (array de
  mensagens dentro do match);
- rankings e estatísticas podem ser calculados com o **Aggregation Pipeline**.

## 2. Objetivos

- Desenvolver uma aplicação web completa que use o MongoDB como banco principal.
- Demonstrar na prática conceitos de NoSQL orientado a documentos: esquema
  flexível, documentos embutidos versus referências, índices (inclusive único e
  composto), operações atômicas (`$inc`, `$push`, `upsert`) e agregações.
- Integrar uma API pública (TheCatAPI) e guardar os dados obtidos no banco.

## 3. Funcionalidades

1. **Entrar com um nome de usuário** (o usuário é criado se ainda não existir).
2. **Feed de gatos**: fotos buscadas na TheCatAPI e salvas como perfis
   (nome, idade, bio e "personalidade" gerados) na coleção `cats`. O feed
   esconde os gatos que o usuário já avaliou.
3. **Swipe**: like, dislike e super like (botões ou arrastando o cartão).
   Cada avaliação é um documento na coleção `swipes`, e os contadores do gato
   são atualizados de forma atômica com `$inc`.
4. **Match**: ao dar like, o gato pode "gostar de volta" (o super like sempre dá
   match). O match é salvo na coleção `matches`.
5. **Chat com o gato**: mensagens guardadas em um array embutido no documento
   do match (`$push`), e o gato responde automaticamente.
6. **Ranking dos gatos mais amados**: calculado com Aggregation Pipeline
   (`$group`, `$sort`, `$lookup`).
7. **Estatísticas do usuário**: total de likes, dislikes, super likes, matches e
   "taxa de aprovação", também calculados com agregação.

## 4. Solução escolhida

| Camada        | Tecnologia                                  |
|---------------|---------------------------------------------|
| Banco NoSQL   | **MongoDB 7** (rodando em container Docker) |
| Backend       | Node.js + Express + driver oficial `mongodb`|
| Frontend      | HTML, CSS e JavaScript (sem framework)      |
| Fonte de dados| TheCatAPI (API REST pública)                |

**Por que MongoDB?** É o banco de documentos mais usado (1º da categoria no
ranking do DB-Engines). Armazena JSON de forma nativa e tem um esquema flexível,
índices secundários e um *framework* de agregação poderoso, que é exatamente o
necessário para perfis vindos de uma API, avaliações e rankings.

### Modelo de dados (coleções)

```js
users   { _id, username, criadoEm }
cats    { _id: "<id TheCatAPI>", url, largura, altura, nome, idade, bio,
          tags: [..], raca?: { nome, origem, temperamento },
          exigencia, likes, dislikes, superlikes, criadoEm }
swipes  { _id, userId, catId, tipo: "like"|"dislike"|"superlike", criadoEm }
          // índice único (userId, catId): um voto por gato por usuário
matches { _id, userId, catId, criadoEm,
          mensagens: [ { de: "user"|"cat", texto, em } ] }   // embutido
```

## 5. Cronograma

| Data  | Entrega                                        |
|-------|------------------------------------------------|
| 02/12 | Envio desta proposta e protótipo funcionando   |
| 03/12 | Ajustes, ranking e estatísticas                |
| 04/12 | Testes e preparação da apresentação            |
| 05/12 | Apresentação (até 30 minutos)                  |
