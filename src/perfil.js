// Gera um "perfil" divertido e sempre igual para cada foto da TheCatAPI,
// usando o id da imagem como semente.

const NOMES = ['Mingau', 'Frajola', 'Nina', 'Tom', 'Luna', 'Bolinha', 'Pipoca', 'Salem',
  'Garfield', 'Mel', 'Paçoca', 'Simba', 'Amora', 'Fumaça', 'Tigrão', 'Bóris', 'Cacau',
  'Chico', 'Jade', 'Oreo', 'Pantera', 'Lady', 'Nescau', 'Felix', 'Belinha', 'Zeus',
  'Pandora', 'Miúcha', 'Tapioca', 'Biscoito', 'Café', 'Dengo'];

const BIOS = [
  'Derrubo coisas da mesa olhando nos seus olhos.',
  'Procuro alguém que abra sachê às 5 da manhã.',
  'Caixa de papelão é meu lugar feliz.',
  'Ronrono em 4K. Mordo sem aviso.',
  'Tenho 7 vidas sobrando e quero gastar uma com você.',
  'Especialista em sentar no teclado durante reuniões.',
  'Signo: sofá. Ascendente: janela ensolarada.',
  'Se não fits, I sits.',
  'Gosto de carinho na cabeça, NUNCA na barriga.',
  'Corro pela casa às 3h da manhã sem motivo aparente.',
  'Procuro um humano com colo quentinho e boa conexão de Wi-Fi.',
  'Já fui para o veterinário 2 vezes e nunca perdoei.',
];

const TAGS = ['soneca', 'sachê', 'caixas', 'janela', 'novelo', 'peixe', 'carinho',
  'caçador', 'preguiça', 'zoomies', 'arranhador', 'sol', 'catnip', 'ronrom'];

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed) {
  let s = seed || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export function gerarPerfil(imagem) {
  const r = rng(hash(imagem.id));
  const pick = (arr) => arr[Math.floor(r() * arr.length)];
  const tags = new Set();
  while (tags.size < 3) tags.add(pick(TAGS));

  const perfil = {
    _id: imagem.id,
    url: imagem.url,
    largura: imagem.width,
    altura: imagem.height,
    nome: pick(NOMES),
    idade: 1 + Math.floor(r() * 15),
    bio: pick(BIOS),
    tags: [...tags],
    // Chance de o gato NÃO gostar de você de volta (0.2 a 0.8)
    exigencia: Math.round((0.2 + r() * 0.6) * 100) / 100,
  };

  // Esquema flexível: só alguns documentos terão o subdocumento "raca"
  const raca = imagem.breeds?.[0];
  if (raca) {
    perfil.raca = {
      nome: raca.name,
      origem: raca.origin,
      temperamento: raca.temperament,
    };
  }
  return perfil;
}

const RESPOSTAS = [
  'Miau 😼', 'Miaaaau?', 'Prrrrr... 💕', '*te ignora e lambe a pata*',
  '*derruba seu copo*', 'Mrrrp!', 'Miau miau (tradução: me alimenta)',
  '*pisca devagar* 😽', 'Hssss... brincadeira, miau!', '*senta no seu teclado*',
];

export function respostaDoGato(texto = '') {
  const t = texto.toLowerCase();
  if (/(peixe|sach|ração|racao|comida|atum)/.test(t)) return 'MIAU!!! 🐟 Onde?? Cadê??';
  if (/(carinho|cafun|amor|fofo|lind)/.test(t)) return 'Prrrrrrrr 😻 *se esfrega na tela*';
  if (/(banho|veterin|vet)/.test(t)) return 'HSSSSS 🙀 *some debaixo da cama*';
  if (/(cachorro|dog|au au)/.test(t)) return '😾 bloqueado.';
  return RESPOSTAS[Math.floor(Math.random() * RESPOSTAS.length)];
}

export function primeiraMensagem(cat) {
  return `Miau! Eu sou ${cat.nome} 😺 ${cat.bio}`;
}
