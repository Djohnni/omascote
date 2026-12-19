/* A single order may return in several visits. All counts here come from the private report. */
(() => {
  'use strict';
  const products = {jogador_escudo:'Jogador + Escudo',escudo3d:'Escudo 3D',mascote_uniforme:'Mascote + Uniforme',proximo_jogo:'Próximo Jogo'};
  const reasons = {preco:'Achei caro',resultado:'Não gostei do resultado',teste:'Só estava testando',pix:'Tive dificuldade com o Pix',depois:'Vou comprar depois'};
  const percent = value => value == null ? '—' : value.toLocaleString('pt-BR',{maximumFractionDigits:2}) + '%';
  const count = (n, singular, plural) => n + ' ' + (n === 1 ? singular : plural);
  const share = (n,base) => base ? percent(n * 100 / base) : '—';

  window.createAdminConversion = (host, {element:el, day, date, money, refresh}) => {
    host.innerHTML = `
      <form class="adminOrdersFilters conversionFilters">
        <label>De<input type="date" name="desde" required></label>
        <label>Até<input type="date" name="ate" required></label>
        <label>Produto<select name="produto"><option value="">Todos os quatro</option></select></label>
        <button type="submit" class="adminOrdersPrimary">Atualizar</button>
      </form>
      <div class="conversionPresets"><button type="button" data-days="1">Hoje</button><button type="button" data-days="7">Últimos 7 dias</button><button type="button" data-days="14">14 dias</button></div>
      <p role="status" class="conversionStatus"></p><div class="conversionReport"></div>`;
    const form = host.querySelector('form'), status = host.querySelector('[role=status]'), report = host.querySelector('.conversionReport');
    const {desde, ate, produto} = form.elements;
    for (const [id, label] of Object.entries(products)) produto.add(new Option(label,id));
    function setDays(days) {
      ate.value = day(new Date());
      desde.value = day(new Date(Date.now() - (days-1)*86400000));
    }
    setDays(1);
    form.addEventListener('submit', e => { e.preventDefault(); refresh(); });
    produto.addEventListener('change', () => { if (form.reportValidity()) refresh(); });
    for (const button of host.querySelectorAll('[data-days]')) {
      button.onclick = () => { setDays(Number(button.dataset.days)); refresh(); };
    }
    const panel = (title, note) => {
      const node = el('section',undefined,'conversionPanel');
      node.append(el('h3',title),el('p',note));
      return node;
    };
    function bar(host, label, n, base) {
      const row = el('div',undefined,'conversionBar');
      const track = el('span'), fill = el('i');
      fill.style.width = (base ? Math.min(100,n*100/base) : 0) + '%';
      track.append(fill);
      row.append(el('span',label), el('strong',String(n)), el('small',share(n,base)), track);
      host.append(row);
    }
    function render(data) {
      const c = data.conversao, a = c.etapas;
      const summary = el('div',undefined,'conversionSummary');
      for (const [label,value,note] of [
        ['Venda por vídeo',percent(c.taxa_video),count(c.pagos,'venda','vendas') + ' em ' + count(c.prontos,'vídeo','vídeos')],
        ['Compra por conta',percent(c.taxa_cliente),count(c.compradores,'pagante','pagantes') + ' em ' + count(c.clientes,'conta','contas')],
        ['Receita bruta',money(c.faturamento),count(c.pagos,'pagamento Pix','pagamentos Pix')],
        ['Espera mediana',c.mediana_espera_s == null ? '—' : c.mediana_espera_s + ' s','Do pedido ao cartão']
      ]) {
        const card = el('div');
        card.append(el('span',label),el('strong',value),el('small',note));
        summary.append(card);
      }
      const totals = el('p', count(c.pedidos,'pedido','pedidos') + ' · ' + count(c.erros,'erro','erros') + ' · Interações registradas em ' + c.acompanhados + ' de ' + count(c.prontos,'vídeo pronto.','vídeos prontos.'),'conversionMeta');
      const grid = el('div',undefined,'conversionGrid');
      const flow = panel('Da prévia ao Pix', c.acompanhados ? 'Cada linha conta uma vez por vídeo, entre os que têm interações. É possível pagar sem assistir ou copiar o código.' : 'Ainda não há interações registradas. As vendas anteriores à medição aparecem no resumo.');
      for (const [k,label] of [['cartao','Cartão exibido'],['abriu','Prévia aberta'],['play','Reprodução iniciada'],
        ['fim','Assistido até o fim'],['repetiu','Reprodução repetida pelo cliente'],['pix_tentado','Tentativa de Pix'],
        ['pix_aberto','Pix aberto'],['pix_copiado','Pix copiado'],['pix_pago','Pix confirmado']]) {
        bar(flow,label,a[k],c.acompanhados);
      }
      const aside = el('div',undefined,'conversionSide');
      const reasonsPanel = panel('O que faltou para comprar?',count(a.pergunta,'pedido com a pergunta','pedidos com a pergunta') + ' · ' + count(c.respostas,'resposta','respostas') + ' · ' +
        c.respostas_pagas + ' com Pix confirmado até agora.');
      for (const reason of c.motivos) bar(reasonsPanel,reasons[reason.motivo],reason.quantidade,c.respostas);
      reasonsPanel.append(el('p','Uma resposta por pedido. O cliente pode pular a pergunta e comprar depois.'));
      const issues = panel('Onde a compra parou', 'Situação atual dos vídeos acompanhados. O cliente ainda pode voltar.');
      for (const [k,label] of [['sem_pix','Cartão sem abertura do Pix ou venda'],['pix_sem_compra','Pix aberto sem compra'],
        ['erro_video','Erro ao reproduzir'],['pix_erro','Erro ao abrir ou copiar Pix'],['copia_manual','Cópia manual oferecida']]) {
        const line = el('div',undefined,'conversionLine');
        line.append(el('span',label),el('strong',String(a[k])));
        issues.append(line);
      }
      aside.append(reasonsPanel,issues);
      grid.append(flow,aside);
      const tablePanel = panel('Por produto', 'A taxa de venda usa todos os vídeos prontos, inclusive os anteriores à medição de reproduções.');
      const wrap = el('div',undefined,'conversionTable'), table = el('table');
      const header = table.createTHead().insertRow();
      for (const label of ['Produto','Prontos','Assistidos','Até o fim','Pix aberto','Vendas','Conversão']) header.append(el('th',label));
      const body = table.createTBody();
      for (const p of c.produtos) {
        const tr = body.insertRow();
        for (const n of [products[p.id],p.prontos,p.play,p.fim,p.pix_aberto,p.pagos,percent(p.taxa)]) tr.insertCell().textContent = n;
      }
      wrap.append(table);
      tablePanel.append(c.produtos.length ? wrap : el('p','Nenhum pedido nesse período.'));
      const detail = panel('Como o cliente chegou ao Pix', 'O mesmo vídeo pode ter tentativas em mais de um lugar.');
      detail.append(el('p',a.pix_video + ' pela prévia ampliada · ' + a.pix_cartao + ' pelo cartão · ' + a.pix_historico + ' pelo histórico.'));
      detail.append(el('p','Reinício automático em ' + count(a.loop,'vídeo.','vídeos.') + ' A repetição pelo cliente é medida separadamente.'));
      const note = el('p','Pedidos criados no período, no horário de Brasília. Exclui o administrador e as contas de teste identificadas. O painel usa o status atual do Pix e considera interações até o dia seguinte ao fim do período. A medição começou em 19/12/2026. Falta de registro não confirma desistência.','conversionMeta');
      report.replaceChildren(summary,totals,grid,tablePanel,detail,note);
      status.textContent = 'Atualizado em ' + date(data.atualizado_em) + ' · Brasília · atualização automática a cada 30 s.' +
        (data.registros_ilegíveis ? ' Registros ilegíveis na consulta de pedidos: ' + data.registros_ilegíveis + '.' : '');
    }
    return {
      clear() { report.replaceChildren(); status.textContent = ''; },
      async load(request, signal) {
        const params = new URLSearchParams(new FormData(form));
        status.textContent = 'Consultando conversão…';
        try {
          const res = await request('/admin/pedidos/conversao?' + params,signal);
          const data = await res.json();
          if (signal.aborted) return;
          if (!res.ok || !data.conversao) throw new Error(data.error || 'Não foi possível atualizar a conversão.');
          render(data);
        } catch (e) {
          if (signal.aborted) return;
          report.replaceChildren();
          status.textContent = e.message;
        }
      }
    };
  };
})();
