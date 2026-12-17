'use strict';

const atendimento = '554792536917';
const local = location.protocol === 'file:';
const laboratorio = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);
const publicado = location.protocol === 'https:' && ['omascote.com.br','www.omascote.com.br'].includes(location.hostname);
const api = laboratorio ? '/natal/pedidos' : 'https://api.omascote.com.br/natal/pedidos';
const $ = id => document.getElementById(id);
const form = $('f');
const enviar = $('submit');
const autorizado = publicado && /^55[1-9]\d{9,10}$/.test(atendimento);
const cacheKey = 'natal-ficha-1';
const formato = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const codigoValido = codigo => typeof codigo === 'string' && /^NT-[A-F0-9]{10}$/.test(codigo);
const formatos = $('filename').textContent;
let enviando = false, lendo = false, logo, urlFoto, leitura = 0, ultimoEnvio;

function salvar(obj) {
  ultimoEnvio = obj;
  try {
    if (obj) sessionStorage.setItem(cacheKey, JSON.stringify(obj));
    else sessionStorage.removeItem(cacheKey);
  } catch { /* A tentativa ainda está disponível nesta página. */ }
}
function ler() {
  if (ultimoEnvio !== undefined) return ultimoEnvio;
  try { return JSON.parse(sessionStorage.getItem(cacheKey)); } catch { return null; }
}
function aviso(texto) {
  $('invalid').textContent = texto;
  $('invalid').hidden = !texto;
}
function situacao() {
  enviar.disabled = enviando || lendo || !(local || laboratorio || autorizado);
  $('file').disabled = enviando;
  $('submitLabel').textContent = enviando ? 'Enviando logo…' : lendo ? 'Conferindo imagem…' :
    local ? 'Simular pedido' : laboratorio ? 'Testar pedido local' : 'Enviar logo';
}
function limparSelecao() {
  ++leitura;
  if (urlFoto) URL.revokeObjectURL(urlFoto);
  urlFoto = logo = null;
  lendo = false;
  $('pic').hidden = false;
  $('logo').hidden = true;
  $('logo').removeAttribute('src');
  $('filename').textContent = formatos;
  $('choose').textContent = 'Escolher logo';
  $('file').value = '';
  aviso('');
  situacao();
}
async function selecionar(arquivos) {
  if (enviando || !arquivos.length) return;
  // O navegador esvazia o FileList ao limpar o input. Guarde uma referência antes.
  const [arquivo] = arquivos;
  const unica = arquivos.length === 1;
  limparSelecao();
  const id = leitura;
  if (!unica) return aviso('Escolha somente uma logo.');
  if (!Object.hasOwn(formato, arquivo.type) || !arquivo.size || arquivo.size > 8388608) {
    return aviso('Escolha uma imagem JPG, PNG ou WebP de até 8 MB.');
  }
  lendo = true;
  situacao();
  const tmp = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.src = tmp;
    await img.decode();
    if (id !== leitura) return;
    if (!img.naturalWidth || !img.naturalHeight || img.naturalHeight * img.naturalWidth > 20000000) throw new Error();
    logo = arquivo;
    urlFoto = tmp;
    $('logo').src = tmp;
    $('logo').hidden = false;
    $('pic').hidden = true;
    $('filename').textContent = arquivo.name;
    $('choose').textContent = 'Trocar logo';
  } catch {
    if (id === leitura) aviso('Não foi possível abrir a imagem. Use uma logo de até 20 megapixels.');
  } finally {
    if (tmp !== urlFoto) URL.revokeObjectURL(tmp);
    if (id === leitura) { lendo = false; situacao(); }
  }
}
$('file').onchange = e => selecionar(e.target.files);
$('drop').ondragover = e => { e.preventDefault(); if (!enviando) $('drop').classList.add('drag'); };
$('drop').ondragleave = () => $('drop').classList.remove('drag');
$('drop').ondrop = e => {
  e.preventDefault();
  $('drop').classList.remove('drag');
  selecionar(e.dataTransfer.files);
};

function confirmarCopia(codigo) {
  if (!$('receipt').hidden && $('code').textContent === codigo) {
    $('copyStatus').textContent = 'Copiado!';
  }
}

function recibo(codigo, copia) {
  $('movie').pause();
  $('pitch').hidden = $('order').hidden = true;
  $('receipt').hidden = false;
  document.body.classList.add('finalizado');
  $('code').textContent = codigo;
  const texto = 'Olá! Quero a prévia do meu vídeo de Natal. Pedido ' + codigo + '.';
  if (autorizado) {
    // O pedido já está registrado. Só o cliente pode escolher abrir e enviar a mensagem.
    $('open').href = 'https://wa.me/' + atendimento + '?text=' + encodeURIComponent(texto);
    $('open').hidden = false;
    const telefone = atendimento.replace(/^55(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');
    $('contato').textContent = 'Envie o código para ' + telefone + '.';
    $('ajuda').open = false;
    $('ajuda').hidden = false;
    // O link leva o código mesmo com a área de transferência bloqueada.
    $('copyStatus').textContent = 'Na mensagem';
    copia?.then(copiado => { if (copiado) confirmarCopia(codigo); });
    $('copy').textContent = 'Copiar código';
  } else {
    $('done').textContent = 'Simulação concluída.';
    $('notice').hidden = false;
  }
  $('done').focus({preventScroll:true});
  window.scrollTo(0,0);
}

$('copy').onclick = async () => {
  const codigo = $('code').textContent;
  try {
    await navigator.clipboard.writeText(codigo);
    confirmarCopia(codigo);
  } catch {
    if ($('receipt').hidden || $('code').textContent !== codigo) return;
    const range = document.createRange();
    range.selectNodeContents($('code'));
    const selecao = window.getSelection();
    selecao.removeAllRanges();
    selecao.addRange(range);
    $('copy').textContent = 'Copie o código selecionado';
  }
};
$('reset').onclick = () => {
  salvar(null);
  form.reset();
  limparSelecao();
  $('receipt').hidden = true;
  $('pitch').hidden = $('order').hidden = false;
  document.body.classList.remove('finalizado');
  $('file').focus();
};

async function identificador(arquivo) {
  // Antes do POST, guarde só o hash e o UUID. Uma resposta perdida pode ser consultada
  // reenviando os mesmos bytes com o mesmo UUID, inclusive após recarregar a página.
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await arquivo.arrayBuffer()));
  const assinatura = Array.from(digest, x => x.toString(16).padStart(2,'0')).join('');
  const antigo = ler();
  if (antigo?.assinatura === assinatura && antigo.requestId) return antigo.requestId;
  const requestId = crypto.randomUUID();
  salvar({assinatura,requestId});
  return requestId;
}

async function enviarPedido(body) {
  // Todos os retornos à fila levam o mesmo arquivo e o mesmo requestId.
  const limite = Date.now() + 300000;
  for (let tentativa = 0; ; tentativa++) {
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 150000);
    const demora = tentativa ? null : setTimeout(() => {
      $('submitLabel').textContent = 'Aguarde nesta tela…';
    }, 5000);
    let r, result;
    try {
      r = await fetch(api, {body,method:'POST',signal:abort.signal,redirect:'error',credentials:'omit',cache:'no-store'});
      result = await r.json();
    } finally {
      clearTimeout(timeout);
      clearTimeout(demora);
    }
    // A própria API já aguarda a vez. Só reenviar quando ela pedir uma nova tentativa.
    if (r.status !== 503 || result?.code !== 'NATAL_FILA') return {r, result};
    const segundos = Math.min(30, Math.max(1, Number(result.retryAfter) || 3));
    const espera = segundos * 1000 + Math.random() * 750;
    if (tentativa >= 10 || Date.now() + espera > limite) return {r, result};
    $('submitLabel').textContent = 'Na fila. Aguarde…';
    await new Promise(resolve => setTimeout(resolve, espera));
    if (Date.now() >= limite) return {r, result};
  }
}

async function registrarLogo(arquivo) {
  const body = new FormData();
  body.set('requestId', await identificador(arquivo));
  body.set('logo', arquivo, 'logo.' + formato[arquivo.type]);
  const {r,result} = await enviarPedido(body);
  if (!r.ok || result?.ok !== true || !codigoValido(result.codigo)) {
    aviso((typeof result?.error === 'string' && result.error.slice(0,165)) ||
      'Não foi possível confirmar o pedido. Tente de novo com a mesma logo.');
    return null;
  }
  salvar({codigo:result.codigo,quando:Date.now()});
  return result.codigo;
}

async function copiarAoEnviar(pedido) {
  try {
    if (!autorizado || !navigator.clipboard) return false;
    // No Safari a escrita precisa começar no toque, antes de aguardar o upload.
    // Uma resposta sem código rejeita o conteúdo e preserva a cópia anterior.
    if (navigator.clipboard.write && window.ClipboardItem) {
      const texto = pedido.then(codigo => {
        if (!codigo) throw new Error('Pedido sem código');
        return new Blob([codigo], {type:'text/plain'});
      });
      texto.catch(() => {}); // O navegador pode recusar a escrita antes da resposta.
      try {
        await navigator.clipboard.write([new ClipboardItem({'text/plain': texto})]);
        return true;
      } catch (erro) {
        if (erro.name === 'NotAllowedError') return false;
        // Algumas versões só aceitam texto já disponível.
      }
    }
    const codigo = await pedido;
    if (!codigo || !navigator.clipboard.writeText || ler()?.codigo !== codigo) return false;
    await navigator.clipboard.writeText(codigo);
    return true;
  } catch {
    return false;
  }
}

form.onsubmit = async e => {
  e.preventDefault();
  if (enviando || enviar.disabled || $('order').hidden) return;
  aviso('');
  if (!logo) {
    aviso('Escolha a logo da empresa antes de enviar.');
    $('file').focus();
    return;
  }
  if (local) { recibo('NT-DEMONSTRAÇÃO'); return; }
  enviando = true;
  situacao();
  try {
    const pedido = registrarLogo(logo);
    const copia = copiarAoEnviar(pedido);
    const codigo = await pedido;
    if (!codigo) return;
    recibo(codigo, copia);
  } catch {
    aviso('Não conseguimos confirmar o envio. Confira a conexão e tente de novo com a mesma logo.');
  } finally {
    enviando = false;
    situacao();
  }
};

situacao();
if (local || laboratorio) $('test').hidden = false;
if (laboratorio) $('test').textContent = 'Teste local do formulário · WhatsApp desativado';
if (enviar.disabled) aviso('O recebimento de pedidos ainda não foi aberto.');
const anterior = ler();
if ((laboratorio || autorizado) && codigoValido(anterior?.codigo)) {
  if (Date.now()-anterior.quando < 86400000) recibo(anterior.codigo);
  else salvar(null);
}
