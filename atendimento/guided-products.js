/* Presentation only: every answer, upload, validator and submit handler belongs to the original chat. */
(() => {
  'use strict';
  const sessions = new Map();
  let deliveryRequest = null;
  // Keep saved values and validators; these fields do not belong in the customer form.
  const appearanceKeys = new Set(['scenario_id','visual_style','style_id','coupon_code']);
  const visibleFields = (fields,flow) => fields.filter(field => !appearanceKeys.has(field.key) &&
    !(field.key === 'sport_context' && !field.required && flows.has(flow)) &&
    !(flow === 'escalacao' && field.key === 'headline'));
  const flows = new Set(['proximo_jogo','resultado','jogador_escudo','contratacao','escalacao',
    'patrocinador','escudo3d','proximo_jogo_jogador','resultado_jogo_jogador']);
  const plans = {
    proximo_jogo: [['matchup'],['match_datetime','competition'],['home_crest','away_crest'],
      ['photo_mode'],['scenario_id'],['venue','section_title']],
    resultado: [['score'],['competition','home_crest','away_crest'],['headline','photo_mode'],
      ['scorers','section_title'],['scenario_id']],
    jogador_escudo: [['team_crest'],['players','player_photos'],['visual_style']],
    contratacao: [['team_crest'],['players'],['player_photos','jersey_reference'],
      ['visual_style','reference_layout']],
    escalacao: [['matchup'],['players','match_datetime','competition','venue','team_photo','team_crest','opponent_crest']],
    patrocinador: [['title','team_crest'],['sponsor_logos'],['headline','visual_style']],
    escudo3d: [['team_crest'],['visual_style']],
    proximo_jogo_jogador: [['matchup'],['match_datetime','competition'],
      ['home_crest','away_crest'],['athlete_photos'],['venue','visual_style']],
    resultado_jogo_jogador: [['score'],['competition','headline'],['home_crest','away_crest'],
      ['athlete_photos'],['visual_style']]
  };
  const labels = {
    sport:'Esporte', other_sport:'Modalidade', sport_context:'Local e equipamentos',
    matchup:'Confronto', match_datetime:'Data e horário', competition:'Competição', venue:'Local',
    score:'Placar', team_crest:'Escudo', home_crest:'Escudo do Time A', away_crest:'Escudo do Time B',
    opponent_crest:'Escudo adversário', team_photo:'Foto da equipe', photo_mode:'Fotos (opcional)',
    mascot_description:'Animal ou personagem', match_photo:'Foto', uniform_image:'Camiseta',
    scenario_id:'Cenário', visual_style:'Estilo', section_title:'Título (opcional)',
    headline:'Texto da arte', scorers:'Quem marcou (opcional)', players:'Atletas',
    player_photos:'Fotos dos atletas', athlete_photos:'Fotos do atleta',
    jersey_reference:'Camiseta', reference_layout:'Referência (opcional)',
    title:'Título', sponsor_logos:'Patrocinadores'
  };
  const isProduct = () => document.body.dataset.productView === 'product';
  const notify = data => window.parent.postMessage(data, location.origin);

  // The chat saves one line per athlete, including drafts created with the old textarea.
  function playerRows(value,contract=false,defaults={}) {
    const lines = (value || '').split(/\r?\n/).filter(line => line.trim());
    return (lines.length ? lines : ['']).map(line => {
      const [name = '', position = '', third = '', fourth = '', fifth = ''] = line.split('|');
      if (!contract) return [name, position, third];
      const announcement = ['Contratado','Renovado'].includes(third.trim()) ? third.trim() : defaults.announcement === 'Renovado' ? 'Renovado' : 'Contratado';
      const jersey = ['Sim','Não'].includes(fourth.trim()) ? fourth.trim() : defaults.jersey_requested === 'Sim' ? 'Sim' : 'Não';
      return [name,position,fifth,announcement,jersey];
    });
  }

  function PlayerFields({react:React, value, change, disabled,contract=false,defaults={}}) {
    const h = React.createElement, rows = playerRows(value,contract,defaults);
    const container = React.useRef(null);
    const columns = contract ? [[0,'Nome'],[2,'Número (opcional)'],[1,'Posição']] :
      [[0,'Nome'],[1,'Posição (opcional)'],[2,'Número (opcional)']];
    function save(next) {
      change(next.map(row => (contract ? [row[0],row[1],row[3],row[4],row[2]] : row).join('|')).join('\n'));
    }
    function edit(index, column, text) {
      const next = rows.map(row => row.slice());
      next[index][column] = text.replace(/[|\r\n]/g, ' ');
      save(next);
    }
    function add() {
      if (rows.length >= 10) return;
      save([...rows, ...playerRows('',contract,defaults)]);
      requestAnimationFrame(() => container.current?.querySelectorAll('fieldset')[rows.length]?.querySelector('input')?.focus());
    }
    return h('div', {className:'player-crest-rows', ref:container},
      rows.map((row, index) => h('fieldset', {key:index, disabled},
        h('legend', {className:rows.length === 1 ? 'sr-only' : undefined}, 'Atleta ' + (index + 1)),
        columns.map(([column,label]) => h('label', {key:column}, label,
          h('input', {type:'text', value:row[column], required:column === 0 || (contract && column === 1),
            inputMode:column === 2 ? 'numeric' : undefined,
            onChange:event => edit(index, column, event.target.value)}))))),
      h('div', {className:'player-crest-actions'},
        rows.length < 10 && h('button', {type:'button', disabled, onClick:add}, 'Adicionar outro atleta'),
        rows.length > 1 && h('button', {type:'button', disabled, onClick:() => save(rows.slice(0, -1))}, 'Remover último atleta')));
  }

  function PurchaseSafety({React}) {
    const h = React.createElement;
    return h('details',{className:'guided-purchase-safety'},
      h('summary',null,'Clique aqui caso queira saber se é seguro comprar'),
      h('div',{className:'guided-purchase-safety-content'},
        h('ol',null,
          h('li',null,'Aqui ao lado, você encontra o botão do WhatsApp. Por lá, enviamos uma demonstração antes de finalizar o pedido. Porém, o tempo de espera é maior e o valor é de R$ 38, devido ao trabalho adicional.'),
          h('li',null,'Nosso Instagram, @ia4tube, tem muitas publicações e comentários positivos de times de futebol que receberam suas artes.'),
          h('li',null,'Caso aconteça algum erro na imagem ou no vídeo, é só nos chamar pelo WhatsApp aqui ao lado. Corrigimos sem custo adicional.'),
          h('li',null,'O QR Code do Pix está vinculado a um CNPJ com mais de 10 anos.'),
          h('li',null,'Entregamos mais de 5 mil mascotes no último ano.')),
        h('p',null,'O vídeo demora cerca de 4 minutos para ficar pronto. Enquanto isso, não se esqueça de conferir os outros produtos.'),
        h('p',null,'Obrigado,',h('br'),'Direção IA4TUBE.')));
  }

  function hideDelivery(delivery) {
    return !!(deliveryRequest && delivery && !delivery.batch && delivery.drafts.length === 1 &&
      delivery.drafts[0].id === deliveryRequest.id && isProduct());
  }

  function hideAppearance(React,node) {
    if (!React.isValidElement(node)) return node;
    const children = React.Children.toArray(node.props.children);
    const appearanceFieldset = node.type === 'fieldset' && children.some(child =>
      React.isValidElement(child) && child.type === 'legend' && child.props.children === 'Estilo da arte');
    const appearanceQuestion = appearanceKeys.has(node.props.value) && node.key === node.props.value;
    if (appearanceQuestion || appearanceFieldset) return null;
    return React.cloneElement(node,{},React.Children.map(node.props.children,child => hideAppearance(React,child)));
  }

  function groupFields(flow, fields, draft) {
    const lookup = new Map(fields.map(field => [field.key, field]));
    const ordered = [...(flow === 'escalacao' ? [['sport','other_sport','sport_context']] : [['sport'],['other_sport','sport_context']]),...(plans[flow] || [])];
    const used = new Set(ordered.flat());
    const remaining = fields.filter(field => !used.has(field.key));
    for (let index = 0; index < remaining.length; index += 2) {
      ordered.push(remaining.slice(index,index + 2).map(field => field.key));
    }
    const groups = [];
    ordered.forEach((keys,index) => {
      const group = {id:keys.join('-'),rank:index * 100,
        fields:keys.map(key => lookup.get(key)).filter(Boolean)};
      if (!group.fields.length) return;
      groups.push(group);
      if (keys.includes('photo_mode') && ['Mascote','Não tenho mascote'].includes(draft.values.photo_mode)) {
        const details = [];
        if (draft.values.photo_mode === 'Não tenho mascote') details.push({key:'mascot_description',
          label:'Qual animal ou personagem você quer como mascote?',type:'text',required:true,presentationPart:'mascot-description'});
        if (draft.values.video_model !== 'duelo') details.push({key:'uniform_image',label:'Camiseta do time',type:'images',required:false,presentationPart:'mascot-shirt'});
        if (details.length) groups.push({id:'mascot-details',rank:index * 100 + 1,fields:details});
      }
      if (flow === 'contratacao' && keys.includes('players')) {
        const athletes = (draft.values.players || '').split('\n').filter(line => line.trim()).slice(0,10);
        athletes.forEach((line,athleteIndex) => groups.push({id:`contract-athlete-${athleteIndex}`,rank:index * 100 + athleteIndex + 1,
          fields:[{key:`__contract_${athleteIndex}`,label:line.split('|')[0].trim(),type:'contract-options',
            presentationPart:'contract-athlete',athleteIndex}]}));
      }
    });
    if (flow === 'escalacao') return groups;
    // Keep optional uploads with the related result details without changing their required flags.
    const pinned = new Set(flow === 'resultado' ? ['home_crest','away_crest'] : []);
    const optionalKeys = new Set(fields.filter(field => !field.required || field.key === 'scenario_id')
      .map(field => field.key));
    const athleteOptions = groups.flatMap(group => group.fields)
      .filter(field => field.presentationPart === 'contract-athlete');
    const independentOptionals = [...optionalKeys].filter(key => !pinned.has(key) && (flow !== 'contratacao' || key !== 'jersey_reference')).length
      + athleteOptions.length;
    if (independentOptionals < 2) return groups;
    const optionalFields = [], requiredGroups = [];
    for (const group of groups) {
      const requiredFields = [];
      for (const field of group.fields) {
        const photoDependency = optionalKeys.has('photo_mode') && ['mascot-description','mascot-shirt'].includes(field.presentationPart);
        const contractDependency = field.presentationPart === 'contract-athlete' ||
          (flow === 'contratacao' && field.key === 'jersey_reference');
        if ((!pinned.has(field.key) && optionalKeys.has(field.key)) || photoDependency || contractDependency) optionalFields.push(field);
        else requiredFields.push(field);
      }
      if (requiredFields.length) requiredGroups.push({...group,fields:requiredFields});
    }
    return [...requiredGroups,{id:'optional',rank:100000,fields:optionalFields}];
  }

  function Form(props) {
    const React = props.react, h = React.createElement, draft = props.draft;
    const [bonusSummary,setBonusSummary] = React.useState(() => window.OmascoteTesterImageBonus?.getSummary() || null);
    React.useEffect(() => window.OmascoteTesterImageBonus?.subscribe(setBonusSummary), []);
    const imagePrice = window.OmascoteTesterImageBonus?.imagePriceLabel({productId:draft.flow,draft,
      deliveryMode:'image',unitPrice:props.product.price,regularLabel:props.product.priceLabel,summary:bonusSummary}) || props.product.priceLabel;
    const imagePriceContent = h('span',{className:imagePrice === 'GRÁTIS' ? 'imagePrice--free' : undefined},imagePrice);
    const saved = sessions.get(draft.id);
    const [productMode,setProductMode] = React.useState(isProduct);
    const [stageKey,setStageKey] = React.useState(saved?.stageKey || 'sport');
    const [delivery,setDelivery] = React.useState(saved?.delivery ||
      (draft.values.delivery_mode === 'image_video' ? 'image_video' : 'image'));
    const [error,setError] = React.useState('');
    const [editingField,setEditingField] = React.useState('');
    const [sportsOpen,setSportsOpen] = React.useState(false);
    const container = React.useRef(null), submitLock = React.useRef(false);
    const lastRank = React.useRef(saved?.rank || 0);
    const active = !!(props.integrated && productMode && flows.has(draft.flow));
    const presentationFields = visibleFields(props.fields,draft.flow);
    const groups = groupFields(draft.flow, presentationFields, draft);
    let groupIndex = groups.findIndex(group => group.id === stageKey);
    if (stageKey === 'final') groupIndex = Math.max(0,groups.length - 1);
    else if (groupIndex < 0) {
      groupIndex = groups.findIndex(group => group.rank >= lastRank.current);
      if (groupIndex < 0) groupIndex = Math.max(0,groups.length - 1);
    }
    const current = groups[groupIndex];
    const effectiveKey = current?.id || 'final';
    const total = groups.length, step = groupIndex + 1, isLast = groupIndex === groups.length - 1;

    React.useEffect(() => {
      const update = () => setProductMode(isProduct());
      window.addEventListener('omascote:product-mode',update);
      update();
      return () => window.removeEventListener('omascote:product-mode',update);
    },[]);
    React.useEffect(() => {
      if (!active) return;
      if (effectiveKey !== stageKey) setStageKey(effectiveKey);
      if (current) lastRank.current = current.rank;
      sessions.set(draft.id,{stageKey:effectiveKey,delivery,rank:lastRank.current});
      document.body.dataset.guidedProduct = String(step);
      notify({type:'omascote-chat:guided-stage',active:true,step,total,productId:draft.flow,stageKey:effectiveKey});
      return () => {
        delete document.body.dataset.guidedProduct;
        notify({type:'omascote-chat:guided-stage',active:false});
      };
    },[active,draft.id,effectiveKey,stageKey,step,total,delivery]);
    React.useEffect(() => {
      if (!active || !hideDelivery(props.pendingDelivery)) return;
      const request = deliveryRequest;
      deliveryRequest = null; // Consume before Be(): StrictMode and double clicks cannot send twice.
      submitLock.current = false;
      void props.confirmDelivery(request.mode);
    },[active,props.pendingDelivery,props.confirmDelivery]);
    React.useEffect(() => {
      if (props.error) {
        submitLock.current = false;
        if (deliveryRequest?.id === draft.id) deliveryRequest = null;
      }
    },[props.error,draft.id]);
    React.useEffect(() => () => {
      if (deliveryRequest?.id === draft.id) deliveryRequest = null;
    },[draft.id]);
    React.useEffect(() => setSportsOpen(false),[draft.values.sport]);

    if (!active) return hideAppearance(React,props.original);

    function focusField(key) {
      requestAnimationFrame(() => {
        const field = container.current?.querySelector(`[data-field="${key}"]`);
        const photo = key === 'photo_mode' && ['Mascote','Jogador','Time'].includes(draft.values.photo_mode)
          ? field?.querySelector(`label:has(input[aria-label="Adicionar foto: ${draft.values.photo_mode}"])`) : null;
        (photo || field?.querySelector('input:not([type="file"]),textarea,[role="radio"],select,[tabindex="0"],button') || field)?.focus();
      });
    }
    function navigate(key, editKey = '') {
      if (props.busy) return;
      setError('');
      setEditingField(editKey);
      setStageKey(key);
      if (editKey) {
        focusField(editKey);
        return;
      }
      requestAnimationFrame(() => {
        container.current?.querySelector('.guided-title')?.focus();
        notify({type:'omascote-chat:guided-scroll'});
      });
    }
    function issueKey(issue) {
      const direct = groups.flatMap(group => group.fields).find(field => field.type !== 'contract-options' && issue.includes(field.label));
      if (direct) return direct.key;
      if (issue === 'Informe o nome da modalidade.') return 'other_sport';
      if (issue.startsWith('Informe os dois participantes')) return 'matchup';
      if (issue.startsWith('Confira os dois times e os dois valores')) return 'score';
      if (issue.startsWith('Envie uma foto para cada atleta')) return 'player_photos';
      if (issue === 'Informe o nome de cada atleta.' || issue.startsWith('O limite é 10 atletas') || issue.startsWith('Informe nome e posição/categoria') ||
          issue.startsWith('Informe pelo menos dois atletas')) return 'players';
      if (issue.includes('Qual animal ou personagem')) return 'mascot_description';
      if (issue.includes('foto que vai aparecer')) return 'photo_mode';
      if (issue.includes('visual da arte') && props.fields.some(field => field.key === 'scenario_id')) return 'scenario_id';
      return null;
    }
    function blockingIssues() {
      // Artwork date/time is free text; the original validator still checks required fields.
      return props.validate(draft);
    }
    function finishEditing() {
      const issues = blockingIssues();
      const invalid = groups.find(group => group.fields.some(field => issues.some(issue => issueKey(issue) === field.key)));
      if (invalid) {
        const issue = issues.find(message => invalid.fields.some(field => issueKey(message) === field.key));
        navigate(invalid.id,issueKey(issue));
        setError(issue);
        return;
      }
      navigate(groups.at(-1).id);
    }
    function next() {
      if (props.busy || !current) return;
      const issues = blockingIssues().filter(issue => current.fields.some(field => field.key === issueKey(issue)));
      if (issues.length) {
        notify({type:'omascote-chat:analytics-blocked',productId:draft.flow,action:'continuar'});
        setError(issues.join('; '));
        focusField(issueKey(issues[0]));
        return;
      }
      navigate(groups[groupIndex + 1]?.id || 'final');
    }
    function soccerSummary() {
      if (draft.values.futebol_gallery !== 'video') return null;
      try {
        const choices = window.parent.omascotePreviewFutebol(draft);
        if (!choices.length) throw new Error('Confira os atletas do pedido.');
        return {choices,total:choices.reduce((sum,option)=>sum+option.cents,0)};
      } catch (error) { return {error:error.message}; }
    }
    function send() {
      if (props.busy || submitLock.current) return;
      const issues = blockingIssues();
      if (issues.length) {
        notify({type:'omascote-chat:analytics-blocked',productId:draft.flow,action:'enviar'});
        const invalid = groups.find(group => group.fields.some(field => issues.some(issue => issueKey(issue) === field.key)));
        if (invalid) setStageKey(invalid.id);
        setError(issues.join('; '));
        focusField(issueKey(issues[0]));
        return;
      }
      const soccer = soccerSummary();
      if (soccer?.error) { setError(soccer.error); return; }
      window.OmascoteTesterImageBonus?.recordReviewed(draft,
        draft.values.futebol_gallery || draft.flow === 'escudo3d' ? draft.values.delivery_mode || 'image' : props.canVideo ? delivery : 'image');
      submitLock.current = true;
      setError('');
      // Escudo 3D already has a model/delivery seed from its original gallery and ze() sends it directly.
      if (!draft.values.futebol_gallery && draft.flow !== 'escudo3d') deliveryRequest = {id:draft.id,mode:props.canVideo ? delivery : 'image'};
      void props.submit();
    }
    function containsFile(node) {
      if (!React.isValidElement(node)) return false;
      return (node.type === 'input' && node.props.type === 'file') ||
        React.Children.toArray(node.props.children).some(containsFile);
    }
    function accessibleUpload(node, uploadLabel) {
      if (!React.isValidElement(node)) return node;
      const fileLabel = node.type === 'label' && containsFile(node);
      const keyboard = fileLabel ? {
        ...(uploadLabel ? {'aria-label':uploadLabel} : {}),
        tabIndex:props.busy ? -1 : 0,
        onKeyDown:event => {
          if (!props.busy && ['Enter',' '].includes(event.key)) {
            event.preventDefault();
            event.currentTarget.querySelector('input[type="file"]')?.click();
          }
        }
      } : {};
      const children = React.Children.map(node.props.children, child => {
        if (fileLabel && uploadLabel && typeof child === 'string') return uploadLabel;
        return accessibleUpload(child, uploadLabel);
      });
      return React.cloneElement(node,keyboard,children);
    }
    function originalPart(field) {
      if (['mascot-description','mascot-shirt'].includes(field.presentationPart)) {
        const source = props.fields.find(item => item.key === 'photo_mode');
        if (!source) return null;
        const node = props.renderField(source);
        const children = node.props.children; // Keep the original null slots: the indices are intentional.
        return children[field.presentationPart === 'mascot-description' ? 1 : 2];
      }
      if (field.presentationPart === 'contract-athlete') {
        const source = props.fields.find(item => item.key === 'players');
        if (!source) return null;
        const node = props.renderField(source);
        return React.Children.toArray(node.props.children).filter(child => child.type === 'fieldset')[field.athleteIndex];
      }
      const node = props.renderField(field);
      if (field.key === 'photo_mode') {
        const children = node.props.children;
        return React.cloneElement(node,{},children[0],children[3]);
      }
      if (draft.flow === 'contratacao' && field.key === 'players') {
        const input = node.props.children[0];
        return h(PlayerFields,{react:React,value:draft.values.players || '',disabled:props.busy,contract:true,defaults:draft.values,
          change:value => input.props.onChange({target:{value}})});
      }
      return node;
    }
    function shortLabel(field) {
      if (field.label && (/símbolo|logo do outro participante/.test(field.label) ||
          /^Quem participa|^Qual foi o resultado/.test(field.label))) return field.label;
      const label = labels[field.key] || field.label;
      return field.label?.includes('equipe') ? label?.replace(/Time/g,'Equipe') : label;
    }
    function field(field) {
      let visible = field;
      if (field.key === 'sport' && !sportsOpen) {
        visible = {...field,options:field.options.filter(option => ['Futebol','Futsal','Vôlei',draft.values.sport].includes(option))};
      }
      const uploadLabel = /crest$/.test(field.key) ? 'Adicionar escudo' : undefined;
      const needsHint = ['players','player_photos','sport_context'].includes(field.key) && !(draft.flow === 'contratacao' && field.key === 'players');
      const hint = draft.flow === 'jogador_escudo' && field.key === 'player_photos' && playerRows(draft.values.players).length > 1
        ? 'Envie as fotos na mesma ordem dos atletas.' : field.hint;
      const hideLabel = ['contract-athlete','mascot-shirt'].includes(field.presentationPart);
      return h('div',{className:'guided-field','data-field':field.key,key:field.key,tabIndex:-1,
        'data-first-art-required':field.required ? 'true' : 'false'},
        h('div',{className:hideLabel ? 'sr-only' : 'guided-label',id:`guided-product-label-${field.key}`},shortLabel(field)),
        needsHint && hint ? h('p',{className:'guided-hint'},hint) : null,
        h('div',{role:'group','aria-labelledby':`guided-product-label-${field.key}`},accessibleUpload(originalPart(visible), uploadLabel)),
        field.key === 'sport' && !sportsOpen ? h('button',{type:'button',className:'guided-text-button',
          onClick:()=>setSportsOpen(true)},'Outro esporte') : null);
    }
    function option(mode,text,price) {
      return h('label',{className:'guided-delivery-option',key:mode},
        h('input',{type:'radio',name:`guided-product-delivery-${draft.id}`,value:mode,checked:delivery === mode,
          onChange:()=>setDelivery(mode),disabled:props.busy}),
        h('span',null,text),h('strong',null,price));
    }
    function deliveryOptions() {
      if (draft.values.futebol_gallery) {
        const summary = soccerSummary();
        if (summary?.error) return h('p',{role:'status'},summary.error);
        if (!summary) return h('p',null,'Somente imagem · ',imagePriceContent);
        return h('div',{className:'guided-delivery'},...summary.choices.map((item,i)=>
          h('p',{key:i},item.title,item.id === 'duelo_20' ? ' · 20 s · 1080p · ' : ' · 10 s · 720p · ',window.OmascoteFutebol.money(item.cents))),
          summary.choices.length>1 ? h('strong',null,'Total ',window.OmascoteFutebol.money(summary.total)) : null);
      }
      if (draft.flow !== 'escudo3d') return h('fieldset',{className:'guided-delivery','aria-label':'Como você quer receber?'},
        option('image','Somente imagem',imagePriceContent),
        props.canVideo ? option('image_video','Imagem + vídeo',props.videoPrice) : null);
      const video = draft.values.delivery_mode === 'image_video', omni = video && draft.values.video_model === 'omni';
      return h('div',{className:'guided-delivery guided-selected-delivery','aria-label':'Entrega escolhida'},
        h('div',{className:'guided-delivery-option'},h('span',null,video ? `Imagem + vídeo de ${omni ? 10 : 8} segundos` : 'Somente imagem'),
          h('strong',null,video ? omni ? 'R$ 19,90' : props.videoPrice : imagePriceContent)));
    }
    function review() {
      const extra = ['mascot_description','match_photo','uniform_image','visual_style'];
      const all = visibleFields([...props.fields,...extra.filter(key => !props.fields.some(field => field.key === key))
        .map(key => ({key,type:['match_photo','uniform_image'].includes(key) ? 'images' : 'text'}))],draft.flow);
      const rows = all.map(item => {
        const files = draft.files.filter(file => file.field === item.key), value = draft.values[item.key];
        if (!files.length && !value?.trim()) return null;
        const related = item.key === 'match_photo' ? 'photo_mode' :
          item.key === 'visual_style' && props.fields.some(field => field.key === 'scenario_id') ? 'scenario_id' : item.key;
        const group = groups.find(group => group.fields.some(field => field.key === related));
        if (!group) return null;
        return h('div',{className:'guided-review-row',key:item.key,'data-review-field':item.key},
          h('div',{className:'guided-review-answer'},h('small',null,shortLabel(item) || item.key),
            files.length ? h('div',{className:'guided-review-files'},files.map(file => h('span',{key:file.id},
              h('img',{src:file.url,alt:file.name,width:36,height:36,loading:'lazy'}),h('span',null,file.name)))) :
              ['jogador_escudo','contratacao'].includes(draft.flow) && item.key === 'players' ? playerRows(value,draft.flow === 'contratacao',draft.values).map(([name,position,number,announcement,jersey],index) =>
                h('div',{key:index},[name.trim(),position.trim(),number.trim() && 'Nº ' + number.trim(),announcement,
                  jersey && 'Camiseta: ' + jersey].filter(Boolean).join(' · '))) : h('span',null,value)),
          h('button',{type:'button',className:'guided-text-button','aria-label':`Editar ${shortLabel(item)}`,
            onClick:()=>navigate(group.id,related)},'Editar'));
      }).filter(Boolean);
      return h('div',{className:'guided-review','aria-label':'Revisão do pedido'},
        h('h3',null,'Revisão'),...rows);
    }
    const problem = error; // Backend/upload failures keep their original form-error outside this presentation.
    const action = editingField ? 'Voltar à revisão' : isLast ? 'Enviar pedido' : 'Continuar';
    const button = h('button',{type:'button',className:'guided-primary',disabled:props.busy,
      'aria-label':action,onClick:editingField ? finishEditing : isLast ? send : next},action + ' →');
    return h('section',{className:'lab-form guided-product','data-step':step,'data-stage-key':effectiveKey,
      'data-first-art-product':draft.flow,'data-first-art-editing':editingField || undefined,
      'data-first-art-photo':draft.values.photo_mode,
      'data-final':String(isLast),'aria-label':`Informações para ${props.product.name}`,ref:container},
      h('div',{className:'guided-progress',role:'progressbar','aria-label':'Etapas do pedido',
        'aria-valuemin':0,'aria-valuemax':total,'aria-valuenow':step,'aria-valuetext':`Etapa ${step} de ${total}`,
        style:{gridTemplateColumns:`repeat(${total},minmax(0,1fr))`}},
        Array.from({length:total},(_,index) => h('span',{key:index,className:index < step ? 'is-active' : '','aria-hidden':true}))),
      h('div',{className:'guided-top'},h('button',{type:'button',className:'guided-back',disabled:props.busy,
        onClick:()=>step > 1 ? navigate(groups[step - 2].id) : notify({type:'omascote-chat:guided-home'})},'← Voltar'),
        h('span',{className:'guided-count','aria-label':`Etapa ${step} de ${total}`},`${step}/${total}`)),
      h('div',{className:'lab-form-heading'},h('strong',{className:'guided-title',role:'heading','aria-level':2,tabIndex:-1},
        current?.id === 'optional' ? 'Os itens abaixo são opcionais' : props.product.name),
        h('span',{className:'sr-only','aria-live':'polite'},props.saveStatus)),
      draft.stage !== 'collect' ? h('div',{className:'lab-submit-status',role:'status'},'Enviando pedido…') :
        h('fieldset',{className:'guided-fields',disabled:props.busy},
          current?.fields.map(field),isLast ? deliveryOptions() : null,
          problem ? h('p',{className:'guided-error',role:'alert'},problem) : null,
          button,isLast && !editingField ? h(PurchaseSafety,{React}) : null,isLast && !editingField ? review() : null),
      h('button',{type:'button',className:'guided-help',disabled:props.busy,
        onClick:()=>notify({type:'omascote-chat:guided-help'})},'Ajuda'));
  }

  window.OmascoteGuidedProducts = {Form,PlayerFields,hideDelivery,PurchaseSafety,visibleFields,hideAppearance};
})();
