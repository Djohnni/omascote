(() => {
  'use strict';
  const form = document.getElementById('filters');
  const status = document.getElementById('status');
  const report = document.getElementById('report');
  const token = localStorage.getItem('omascote_token');
  if (!token) {
    status.textContent = 'Entre com sua conta administrativa no O Mascote para acessar o relatório.';
    return;
  }

  const stages = {
    chegada:'Página aberta', vitrine:'Vitrine exibida', rolagem:'Rolou a vitrine',
    primeira_acao:'Primeira ação', oferta:'Ganhe 2 artes grátis', ajuda:'Ajuda na primeira arte',
    login_aberto:'Abriu o login', navegador_saida:'Tentou abrir outro navegador',
    navegador_chegada:'Chegou ao outro navegador', link_copiado:'Copiou o link',
    google_iniciado:'Tocou no Google', google_credencial:'Conta escolhida no Google',
    google_confirmado:'Login confirmado', bonus_disponivel:'Bônus disponível', catalogo_guiado:'Lista de produtos da ajuda',
    produto:'Produto selecionado', galeria:'Galeria aberta', modelo:'Modelo selecionado',
    formulario:'Formulário', pedido_aceito:'Pedido aceito', bonus_usado:'Bônus usado',
    pix_aberto:'Pix aberto', pix_confirmado:'Pix confirmado', download:'Download enviado'
  };
  const products = {
    mascote_uniforme:'Mascote do Time', escudo3d:'Escudo 3D', proximo_jogo:'Próximo Jogo',
    resultado:'Resultado do Jogo', jogador_escudo:'Jogador + Escudo', contratacao:'Contratação',
    escalacao:'Escalação', patrocinador:'Patrocinadores'
  };
  const formStages = {
    mascot:'Seu mascote', crest:'Seu escudo', sport:'Esporte', matchup:'Confronto',
    'match_datetime-competition':'Data e competição', 'home_crest-away_crest':'Escudos dos times',
    score:'Placar', team_crest:'Escudo', 'players-player_photos':'Jogadores e fotos',
    'player_photos-jersey_reference':'Fotos e camiseta', optional:'Campos opcionais', final:'Finalizar pedido'
  };
  const date = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});
  const formatNumber = new Intl.NumberFormat('pt-BR');
  const product = document.getElementById('product');
  product.add(new Option('Todos',''));
  for (const [id,label] of Object.entries(products)) product.add(new Option(label,id));
  form.elements.fim.value = date.format(new Date());
  form.elements.inicio.value = date.format(new Date(Date.now() - 6 * 86400000));
  form.hidden = false;

  function rows(id, values) {
    const body = document.getElementById(id);
    body.replaceChildren();
    for (const columns of values) {
      const row = body.insertRow();
      for (const value of columns) row.insertCell().textContent = typeof value === 'number' ? formatNumber.format(value) : value;
    }
  }

  function stageLabel(id) {
    const [event, productId, step] = id.split(':');
    return [stages[event] || event, products[productId] || productId,
      step && (formStages[step] || step.replaceAll(/[-_]/g,' '))].filter(Boolean).join(' · ');
  }

  function render(data) {
    const counter = document.getElementById('summary');
    counter.replaceChildren();
    for (const [key,label] of [
      ['visitas','Visitas'],['so_abriu','Só abriram'],['apenas_rolou','Só rolaram'],
      ['com_acao','Fizeram alguma ação'],['em_andamento','Ainda em andamento'],
      ['pedidos','Visitas com pedido aceito'],['bonus','Visitas que usaram o bônus'],['pix','Visitas com Pix confirmado']
    ]) {
      const card = document.createElement('div'), number = document.createElement('strong'), caption = document.createElement('p');
      number.textContent = formatNumber.format(data.resumo[key]);
      caption.textContent = label;
      card.append(number,caption);
      counter.append(card);
    }
    rows('transitions',data.passagens.map(item => [stageLabel(item.de) + ' → ' + stageLabel(item.para),item.iniciaram,item.avancaram,item.encerraram]));
    rows('last-stages',data.ultimas.map(item => [stageLabel(item.etapa),item.visitas]));
    rows('sources',data.origens.map(item => [item.origem + ' / ' + item.midia,item.visitas,item.so_abriu,item.pedidos]));
    for (const [key,list] of Object.entries(data.opcoes)) {
      const target = document.getElementById(key);
      if (target) target.replaceChildren(...list.map(value => new Option(value,value)));
    }
    status.textContent = data.resumo.visitas ? 'Horário de Brasília. Visitas são encerradas após 30 minutos sem eventos.' :
      'Nenhuma visita registrada no período e nos filtros selecionados.';
    report.hidden = false;
  }

  async function load() {
    const button = form.querySelector('button');
    button.disabled = true;
    status.textContent = 'Carregando relatório…';
    const query = new URLSearchParams([...new FormData(form)].filter(([, value]) => value));
    try {
      const response = await fetch('https://api.omascote.com.br/admin/campaign-analytics?' + query,{
        headers:{Authorization:'Bearer ' + token}, cache:'no-store'
      });
      if (response.status === 401 || response.status === 403 || localStorage.getItem('omascote_token') !== token) {
        form.hidden = true;
        throw new Error('Entre com sua conta administrativa no O Mascote para acessar o relatório.');
      }
      const data = await response.json();
      if (!response.ok || data.ok !== true) throw new Error(data.error || 'Não foi possível carregar o relatório.');
      render(data);
    } catch (error) {
      report.hidden = true;
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  }

  form.addEventListener('submit',event => { event.preventDefault(); void load(); });
  window.addEventListener('storage',event => {
    if (event.key === 'omascote_token' || event.key === null) location.reload();
  });
  void load();
})();
