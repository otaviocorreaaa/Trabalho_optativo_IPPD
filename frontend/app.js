// Endereço da API NestJS (backend).
const API_URL = 'http://localhost:3000';
const TASKS_URL = `${API_URL}/tasks`;
const BOOKS_URL = `${API_URL}/books`;

// Ordem dos status de uma tarefa, usada pelo botão "Avançar status" (PATCH).
const PROXIMO_STATUS = {
  PENDENTE: 'EM_ANDAMENTO',
  EM_ANDAMENTO: 'CONCLUIDA',
  CONCLUIDA: 'PENDENTE',
};

// Guarda o item que está sendo editado (null = modo cadastro).
let tarefaEmEdicao = null;
let livroEmEdicao = null;

/* =========================================================
   Funções auxiliares
   ========================================================= */

// Faz uma requisição HTTP e devolve o JSON da resposta.
// Se a API responder com erro (404, 500...), lança um Error com a mensagem dela.
async function requisicao(url, metodo = 'GET', corpo) {
  const opcoes = { method: metodo, headers: {} };

  if (corpo !== undefined) {
    opcoes.headers['Content-Type'] = 'application/json';
    opcoes.body = JSON.stringify(corpo);
  }

  const resposta = await fetch(url, opcoes);

  if (!resposta.ok) {
    let mensagem = `Erro ${resposta.status}`;
    try {
      const erro = await resposta.json();
      if (erro.message) mensagem = erro.message;
    } catch {
      // resposta sem corpo JSON: fica a mensagem com o código
    }
    throw new Error(mensagem);
  }

  // DELETE devolve corpo vazio
  const texto = await resposta.text();
  return texto ? JSON.parse(texto) : null;
}

function mostrarMensagem(texto, tipo = 'sucesso') {
  const mensagem = document.getElementById('mensagem');
  mensagem.textContent = texto;
  mensagem.className = `mensagem ${tipo}`;
  mensagem.hidden = false;
  clearTimeout(mostrarMensagem.timer);
  mostrarMensagem.timer = setTimeout(() => { mensagem.hidden = true; }, 4000);
}

function mostrarErro(erro) {
  if (erro instanceof TypeError) {
    // fetch lança TypeError quando não consegue falar com o servidor
    mostrarMensagem('Não foi possível conectar à API. O backend está rodando em http://localhost:3000?', 'erro');
  } else {
    mostrarMensagem(erro.message, 'erro');
  }
}

// Cria um elemento com classe e texto (sem innerHTML, para não interpretar HTML vindo da API).
function criar(tag, classe, texto) {
  const elemento = document.createElement(tag);
  if (classe) elemento.className = classe;
  if (texto !== undefined) elemento.textContent = texto;
  return elemento;
}

function criarBotao(texto, classe, aoClicar) {
  const botao = criar('button', classe, texto);
  botao.type = 'button';
  botao.addEventListener('click', aoClicar);
  return botao;
}

/* =========================================================
   TAREFAS  (/tasks)
   ========================================================= */

// GET /tasks
async function carregarTarefas() {
  try {
    const tarefas = await requisicao(TASKS_URL);
    renderizarTarefas(tarefas);
  } catch (erro) {
    const lista = document.getElementById('lista-tarefas');
    lista.replaceChildren(criar('li', 'vazio', 'Não foi possível carregar as tarefas.'));
    mostrarErro(erro);
  }
}

function criarItemTarefa(tarefa, comBotoes = true) {
  const item = criar('li', 'item');

  const info = criar('div', 'item-info');
  info.appendChild(criar('strong', null, `#${tarefa.id} — ${tarefa.descricao}`));
  info.appendChild(criar('span', 'item-detalhe', `Intervalo: ${tarefa.inicio} a ${tarefa.fim}`));
  if (tarefa.resultado) {
    info.appendChild(criar('span', 'item-detalhe', `Resultado: ${tarefa.resultado.join(', ')}`));
  }
  info.appendChild(criar('span', `status status-${tarefa.status}`, tarefa.status));
  item.appendChild(info);

  if (comBotoes) {
    const botoes = criar('div', 'item-botoes');
    botoes.appendChild(criarBotao('Avançar status', 'btn-acao', () => avancarStatus(tarefa)));
    botoes.appendChild(criarBotao('Editar', 'btn-acao', () => editarTarefa(tarefa)));
    botoes.appendChild(criarBotao('Excluir', 'btn-excluir', () => excluirTarefa(tarefa)));
    item.appendChild(botoes);
  }
  return item;
}

function renderizarTarefas(tarefas) {
  const lista = document.getElementById('lista-tarefas');
  lista.replaceChildren();

  if (tarefas.length === 0) {
    lista.appendChild(criar('li', 'vazio', 'Nenhuma tarefa cadastrada.'));
    return;
  }
  for (const tarefa of tarefas) {
    lista.appendChild(criarItemTarefa(tarefa));
  }
}

// Envio do formulário: POST (cadastro) ou PUT (edição)
async function salvarTarefa(evento) {
  evento.preventDefault();

  const dados = {
    descricao: document.getElementById('descricao').value.trim(),
    inicio: Number(document.getElementById('inicio').value),
    fim: Number(document.getElementById('fim').value),
  };

  if (dados.inicio > dados.fim) {
    mostrarMensagem('O início do intervalo não pode ser maior que o fim.', 'erro');
    return;
  }

  try {
    if (tarefaEmEdicao) {
      // PUT /tasks/:id — substitui a tarefa inteira
      await requisicao(`${TASKS_URL}/${tarefaEmEdicao.id}`, 'PUT', {
        ...dados,
        status: document.getElementById('status').value,
        resultado: tarefaEmEdicao.resultado,
      });
      mostrarMensagem('Tarefa atualizada.');
    } else {
      // POST /tasks — cria uma nova tarefa
      await requisicao(TASKS_URL, 'POST', dados);
      mostrarMensagem('Tarefa cadastrada.');
    }
    limparFormularioTarefa();
    await carregarTarefas();
  } catch (erro) {
    mostrarErro(erro);
  }
}

// PATCH /tasks/:id — altera só o status
async function avancarStatus(tarefa) {
  try {
    const novoStatus = PROXIMO_STATUS[tarefa.status] ?? 'PENDENTE';
    await requisicao(`${TASKS_URL}/${tarefa.id}`, 'PATCH', { status: novoStatus });
    mostrarMensagem(`Tarefa #${tarefa.id} agora está ${novoStatus}.`);
    await carregarTarefas();
  } catch (erro) {
    mostrarErro(erro);
  }
}

// DELETE /tasks/:id
async function excluirTarefa(tarefa) {
  if (!confirm(`Excluir a tarefa "${tarefa.descricao}"?`)) return;
  try {
    await requisicao(`${TASKS_URL}/${tarefa.id}`, 'DELETE');
    if (tarefaEmEdicao && tarefaEmEdicao.id === tarefa.id) limparFormularioTarefa();
    mostrarMensagem('Tarefa excluída.');
    await carregarTarefas();
  } catch (erro) {
    mostrarErro(erro);
  }
}

// GET /tasks/:id
async function buscarTarefa(evento) {
  evento.preventDefault();
  const id = document.getElementById('busca-tarefa-id').value;
  const resultado = document.getElementById('resultado-busca-tarefa');
  try {
    const tarefa = await requisicao(`${TASKS_URL}/${id}`);
    resultado.replaceChildren(criarItemTarefa(tarefa, false));
  } catch (erro) {
    resultado.replaceChildren();
    mostrarErro(erro);
  }
}

// Coloca os dados da tarefa no formulário para editar
function editarTarefa(tarefa) {
  tarefaEmEdicao = tarefa;
  document.getElementById('descricao').value = tarefa.descricao;
  document.getElementById('inicio').value = tarefa.inicio;
  document.getElementById('fim').value = tarefa.fim;
  document.getElementById('status').value = tarefa.status;
  document.getElementById('campo-status').hidden = false;
  document.getElementById('titulo-form-tarefa').textContent = `Editar tarefa #${tarefa.id}`;
  document.getElementById('btn-salvar-tarefa').textContent = 'Salvar alterações';
  document.getElementById('btn-cancelar-tarefa').hidden = false;
  document.getElementById('descricao').focus();
}

function limparFormularioTarefa() {
  tarefaEmEdicao = null;
  document.getElementById('task-form').reset();
  document.getElementById('campo-status').hidden = true;
  document.getElementById('titulo-form-tarefa').textContent = 'Nova tarefa';
  document.getElementById('btn-salvar-tarefa').textContent = 'Cadastrar tarefa';
  document.getElementById('btn-cancelar-tarefa').hidden = true;
}

/* =========================================================
   LIVROS  (/books)
   ========================================================= */

// GET /books
async function carregarLivros() {
  try {
    const livros = await requisicao(BOOKS_URL);
    renderizarLivros(livros);
  } catch (erro) {
    const lista = document.getElementById('lista-livros');
    lista.replaceChildren(criar('li', 'vazio', 'Não foi possível carregar os livros.'));
    mostrarErro(erro);
  }
}

function criarItemLivro(livro, comBotoes = true) {
  const item = criar('li', 'item');

  const info = criar('div', 'item-info');
  info.appendChild(criar('strong', null, `#${livro.id} — ${livro.titulo}`));
  info.appendChild(criar('span', 'item-detalhe', `${livro.autor} (${livro.ano})`));
  info.appendChild(criar('span', livro.lido ? 'status status-lido' : 'status status-nao-lido',
    livro.lido ? 'LIDO' : 'NÃO LIDO'));
  item.appendChild(info);

  if (comBotoes) {
    const botoes = criar('div', 'item-botoes');
    botoes.appendChild(criarBotao(livro.lido ? 'Marcar como não lido' : 'Marcar como lido',
      'btn-acao', () => alternarLido(livro)));
    botoes.appendChild(criarBotao('Editar', 'btn-acao', () => editarLivro(livro)));
    botoes.appendChild(criarBotao('Excluir', 'btn-excluir', () => excluirLivro(livro)));
    item.appendChild(botoes);
  }
  return item;
}

function renderizarLivros(livros) {
  const lista = document.getElementById('lista-livros');
  lista.replaceChildren();

  if (livros.length === 0) {
    lista.appendChild(criar('li', 'vazio', 'Nenhum livro cadastrado.'));
    return;
  }
  for (const livro of livros) {
    lista.appendChild(criarItemLivro(livro));
  }
}

// Envio do formulário: POST (cadastro) ou PUT (edição)
async function salvarLivro(evento) {
  evento.preventDefault();

  const dados = {
    titulo: document.getElementById('titulo').value.trim(),
    autor: document.getElementById('autor').value.trim(),
    ano: Number(document.getElementById('ano').value),
  };

  try {
    if (livroEmEdicao) {
      // PUT /books/:id — substitui o livro inteiro
      await requisicao(`${BOOKS_URL}/${livroEmEdicao.id}`, 'PUT', {
        ...dados,
        lido: document.getElementById('lido').checked,
      });
      mostrarMensagem('Livro atualizado.');
    } else {
      // POST /books — cria um novo livro
      await requisicao(BOOKS_URL, 'POST', dados);
      mostrarMensagem('Livro cadastrado.');
    }
    limparFormularioLivro();
    await carregarLivros();
  } catch (erro) {
    mostrarErro(erro);
  }
}

// PATCH /books/:id — altera só o campo "lido"
async function alternarLido(livro) {
  try {
    await requisicao(`${BOOKS_URL}/${livro.id}`, 'PATCH', { lido: !livro.lido });
    mostrarMensagem(`"${livro.titulo}" marcado como ${livro.lido ? 'não lido' : 'lido'}.`);
    await carregarLivros();
  } catch (erro) {
    mostrarErro(erro);
  }
}

// DELETE /books/:id
async function excluirLivro(livro) {
  if (!confirm(`Excluir o livro "${livro.titulo}"?`)) return;
  try {
    await requisicao(`${BOOKS_URL}/${livro.id}`, 'DELETE');
    if (livroEmEdicao && livroEmEdicao.id === livro.id) limparFormularioLivro();
    mostrarMensagem('Livro excluído.');
    await carregarLivros();
  } catch (erro) {
    mostrarErro(erro);
  }
}

// GET /books/:id
async function buscarLivro(evento) {
  evento.preventDefault();
  const id = document.getElementById('busca-livro-id').value;
  const resultado = document.getElementById('resultado-busca-livro');
  try {
    const livro = await requisicao(`${BOOKS_URL}/${id}`);
    resultado.replaceChildren(criarItemLivro(livro, false));
  } catch (erro) {
    resultado.replaceChildren();
    mostrarErro(erro);
  }
}

function editarLivro(livro) {
  livroEmEdicao = livro;
  document.getElementById('titulo').value = livro.titulo;
  document.getElementById('autor').value = livro.autor;
  document.getElementById('ano').value = livro.ano;
  document.getElementById('lido').checked = livro.lido;
  document.getElementById('campo-lido').hidden = false;
  document.getElementById('titulo-form-livro').textContent = `Editar livro #${livro.id}`;
  document.getElementById('btn-salvar-livro').textContent = 'Salvar alterações';
  document.getElementById('btn-cancelar-livro').hidden = false;
  document.getElementById('titulo').focus();
}

function limparFormularioLivro() {
  livroEmEdicao = null;
  document.getElementById('book-form').reset();
  document.getElementById('campo-lido').hidden = true;
  document.getElementById('titulo-form-livro').textContent = 'Novo livro';
  document.getElementById('btn-salvar-livro').textContent = 'Cadastrar livro';
  document.getElementById('btn-cancelar-livro').hidden = true;
}

/* =========================================================
   Abas e eventos
   ========================================================= */

function trocarAba(nome) {
  for (const aba of document.querySelectorAll('.aba')) {
    aba.classList.toggle('ativa', aba.dataset.aba === nome);
  }
  document.getElementById('painel-tarefas').hidden = nome !== 'tarefas';
  document.getElementById('painel-livros').hidden = nome !== 'livros';
}

document.querySelectorAll('.aba').forEach((aba) => {
  aba.addEventListener('click', () => trocarAba(aba.dataset.aba));
});

document.getElementById('task-form').addEventListener('submit', salvarTarefa);
document.getElementById('task-busca').addEventListener('submit', buscarTarefa);
document.getElementById('btn-cancelar-tarefa').addEventListener('click', limparFormularioTarefa);
document.getElementById('btn-atualizar-tarefas').addEventListener('click', carregarTarefas);

document.getElementById('book-form').addEventListener('submit', salvarLivro);
document.getElementById('book-busca').addEventListener('submit', buscarLivro);
document.getElementById('btn-cancelar-livro').addEventListener('click', limparFormularioLivro);
document.getElementById('btn-atualizar-livros').addEventListener('click', carregarLivros);

// Ao abrir a página, carrega as duas listas.
carregarTarefas();
carregarLivros();
