import { processar, enviarArquivos, ajustar } from "./fotos.js?v=5";
import { iniciarPatrocinadores } from "./patrocinadores.js?v=2";

const $ = id => document.getElementById(id);
const MAXIMO = 100;
const limite = "A fila está cheia. Remova um jogador antes de incluir outro.";
const fotos = [], jogadores = [];
let logo, atual, ocupado=false, enviado=false, trocar, edicao, selecionado;
const campos = () => Array.from($("lista").querySelectorAll("input"));
const comJogador = foto => jogadores.some(j=>j.foto===foto);
const pendentes = () => fotos.filter(foto=>!comJogador(foto));
const mensagem = (id,txt="") => { $(id).textContent=txt; $(id).hidden=!txt; };
const pat = iniciarPatrocinadores(bloquear, mensagem);
const proteger = e => { if (!enviado && (fotos.length || logo || ocupado || pat.lista.length)) { e.preventDefault(); e.returnValue=""; } };
window.addEventListener("beforeunload",proteger);
function mostrarErro(txt) {
  mensagem("alerta",txt);
  if(txt) $("alerta").scrollIntoView({block:"nearest"});
}
function botoes() {
  for(const id of ["botaoLogo","fotoVista","botaoFotos"]) $(id).disabled=ocupado;
  pat.atualizarBotoes(ocupado);
  $("enviar").disabled=ocupado || (!logo && !fotos.length);
  for(const b of $("formTime").querySelectorAll(".atleta button, .pendente button")) b.disabled=ocupado;
}
function bloquear(valor) {
  ocupado=valor;
  botoes();
  if(!valor) mensagem("progresso");
}
function imagem(url,alt="") {
  const img=new Image();
  img.src=url;
  img.alt=alt;
  return img;
}
function atualizar() {
  if(logo) {
    $("rotuloLogo").textContent="Trocar logo";
    $("logoVista").replaceChildren(imagem(logo.vista));
  }
  if(!fotos.includes(atual)) atual=fotos.at(-1);
  $("fotoVista").replaceChildren(atual?imagem(atual.vista):vazioFoto.cloneNode(true));
  $("fotoVista").setAttribute("aria-label",atual?"Abrir fotos para marcar outro jogador":"Selecionar fotos dos jogadores");
  $("pendentes").replaceChildren();
  for(const foto of pendentes()) {
    const bloco=document.createElement("div");
    bloco.className="pendente";
    const marcar=document.createElement("button"), descartar=document.createElement("button");
    marcar.type=descartar.type="button";
    marcar.textContent="Marcar jogador nesta foto";
    marcar.onclick=()=>editor(foto);
    descartar.textContent="×";
    descartar.setAttribute("aria-label","Remover foto sem jogador");
    descartar.onclick=()=>{ removerFoto(foto);atualizar(); };
    bloco.append(imagem(foto.vista),marcar,descartar);
    $("pendentes").append(bloco);
  }
  $("vazio").hidden=!!fotos.length;
  const fragment=document.createDocumentFragment();
  jogadores.forEach((j,i)=>{
    const linha=$("linha").content.firstElementChild.cloneNode(true);
    const input=linha.querySelector("input"), menu=linha.querySelector(".menu");
    const foto=linha.querySelector(".retrato");
    const aviso=linha.querySelector(".ruim");
    foto.firstElementChild.src=j.vista;
    foto.setAttribute("aria-label","Ajustar foto do jogador "+(i+1));
    menu.setAttribute("aria-label","Opções do jogador "+(i+1));
    input.setAttribute("aria-label","Nome do jogador "+(i+1));
    input.value=j.name;
    input.oninput=()=>{j.name=input.value;mensagem("alerta");};
    input.onkeydown=e=>{
      if(e.key!=="Enter")return;
      e.preventDefault();
      const proximo=campos()[i+1];
      if(proximo) proximo.focus();
      else input.blur();
    };
    foto.onclick=()=>editor(j.foto,j);
    aviso.hidden=!j.ruim;
    aviso.onclick=()=>substituir(j);
    menu.onclick=()=>{
      selecionado=j;
      $("nomeAtual").textContent=j.name.trim()||"Jogador "+(i+1);
      $("opcoes").querySelector('[data-acao="subir"]').hidden=i===0;
      $("opcoes").querySelector('[data-acao="descer"]').hidden=i===jogadores.length-1;
      $("opcoes").showModal();
    };
    fragment.append(linha);
  });
  $("lista").replaceChildren(fragment);
  botoes();
}

const vazioFoto=$("fotoVista").firstElementChild.cloneNode(true);
$("botaoLogo").onclick=()=>$("escolherLogo").click();
$("botaoFotos").onclick=()=>jogadores.length>=MAXIMO?mostrarErro(limite):$("escolherFotos").click();
$("fotoVista").onclick=()=>atual?editor(atual):$("botaoFotos").click();
$("escolherLogo").onchange=e=>adicionar(e.target,"logo");
$("escolherFotos").onchange=e=>adicionar(e.target,"fotos");
$("troca").onchange=e=>adicionar(e.target,"troca");
function substituir(j){ trocar=j;$("troca").click(); }
function removerFoto(foto){
  if(!comJogador(foto) && fotos.includes(foto)) fotos.splice(fotos.indexOf(foto),1);
}
function substituirPor(j,novo) {
  const velha=j.foto;
  if(!fotos.includes(novo.foto))fotos.push(novo.foto);
  Object.assign(j,novo,{name:j.name});
  atual=j.foto;
  removerFoto(velha);
}
async function adicionar(input,tipo) {
  const arquivos=Array.from(input.files);
  input.value="";
  if(ocupado || !arquivos.length)return;
  bloquear(true);
  mensagem("alerta");
  const falhas=[];
  let abrirEditor;
  const andamento=txt=>mensagem("progresso",txt);
  try {
    for(const [idx,file] of arquivos.entries()){
      if(tipo==="fotos" && jogadores.length>=MAXIMO){falhas.push(limite);break;}
      andamento(tipo==="logo"?"Abrindo logo…":arquivos.length===1?"Analisando foto…":
        "Analisando fotos… "+Math.floor(100*idx/arquivos.length)+"%");
      try {
        const r=await processar(file,tipo,tipo==="troca"?2:MAXIMO-jogadores.length,andamento);
        if(tipo==="logo"){logo=r.foto;break;}
        if(tipo==="troca"){
          if(r.jogadores.length===1) substituirPor(trocar,r.jogadores[0]);
          else abrirEditor=()=>editor(r.foto,trocar,true);
          break;
        }
        atual=r.foto;
        fotos.push(atual);
        jogadores.push(...r.jogadores);
        if(r.excedeu){falhas.push(limite);break;}
      } catch(e) {
        falhas.push(file.name+" — "+e.message);
      }
    }
  } finally {
    bloquear(false);
    atualizar();
  }
  if(falhas.length)mostrarErro(falhas.slice(0,2).join(" ")+(falhas.length>2?" Confira também as demais fotos.":""));
  abrirEditor?.();
}

$("opcoes").onclick=e=>{
  const acao=e.target.dataset.acao;
  if(!acao)return;
  $("opcoes").close();
  const j=selecionado, i=jogadores.indexOf(j);
  if(i<0)return;
  if(acao==="editar")return editor(j.foto,j);
  if(acao==="mais")return editor(j.foto);
  if(acao==="trocar")return substituir(j);
  if(acao==="excluir"){
    jogadores.splice(i,1);
    removerFoto(j.foto);
    mensagem("alerta");
  } else if(["subir","descer"].includes(acao)){
    const dest=i+(acao==="subir"?-1:1);
    if(!jogadores[dest])return;
    jogadores.splice(i,1);
    jogadores.splice(dest,0,j);
  } else return;
  atualizar();
};

function editor(foto,j=null,nova=false) {
  if(!j && jogadores.length>=MAXIMO)return mostrarErro(limite);
  const trocaFoto=!!j && nova;
  $("tituloEditor").textContent=trocaFoto?"Escolha o jogador":j?"Ajustar foto":"Marcar jogador";
  $("salvar").textContent=j?"Salvar":"Adicionar jogador";
  $("galeria").hidden=!!j||fotos.length<2;
  edicao={j,foto,nova};
  fotoEditor(foto);
  $("editor").showModal();
}
function fotoEditor(foto) {
  const j=edicao.nova?null:edicao.j;
  const curta=Math.min(foto.width,foto.height);
  edicao.foto=foto;
  const compartilhada=jogadores.some(p=>p.foto===foto && p!==edicao.j);
  $("opcaoInteira").hidden=compartilhada;
  $("inteira").checked=!compartilhada && !foto.group;
  edicao.cx=j?j.x+j.w/2:.5;
  edicao.cy=j?j.y+j.h/2:.45;
  const base=j||jogadores.find(p=>p.foto===foto);
  $("escala").value=base?100*base.w*foto.width/curta:25;
  $("posicao").textContent="Foto "+(fotos.indexOf(foto)+1)+" de "+fotos.length;
  $("original").src=foto.vista;
  marcar();
}
function marcar(){
  const {foto,cx,cy}=edicao;
  const lado=Number($("escala").value)*Math.min(foto.width,foto.height)/100;
  const w=lado/foto.width, h=lado/foto.height;
  const x=Math.max(0,Math.min(1-w,cx-w/2)),y=Math.max(0,Math.min(1-h,cy-h/2));
  edicao.box={x,y,w,h};
  Object.assign($("caixa").style,{left:x*100+"%",top:y*100+"%",width:w*100+"%",height:h*100+"%"});
}
function mover(e){
  const r=$("areaFoto").getBoundingClientRect();
  edicao.cx=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width));
  edicao.cy=Math.max(0,Math.min(1,(e.clientY-r.top)/r.height));
  marcar();
}
$("areaFoto").onpointerdown=e=>{e.currentTarget.setPointerCapture(e.pointerId);mover(e);};
$("areaFoto").onpointermove=e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))mover(e);};
$("escala").oninput=marcar;
$("anterior").onclick=()=>fotoEditor(fotos[(fotos.indexOf(edicao.foto)-1+fotos.length)%fotos.length]);
$("proxima").onclick=()=>fotoEditor(fotos[(fotos.indexOf(edicao.foto)+1)%fotos.length]);
for (const b of document.querySelectorAll("[data-move]")) b.onclick=()=>{
  const [dx,dy]=b.dataset.move.split(",").map(Number);
  const {x,y,w,h}=edicao.box;
  edicao.cx=x+w*(.5+.08*dx);
  edicao.cy=y+h*(.5+.08*dy);
  marcar();
};
$("cancelar").onclick=()=>$("editor").close();
$("salvar").onclick=async()=>{
  const {foto,box,j}=edicao;
  const coletiva=$("opcaoInteira").hidden || !$("inteira").checked;
  if(!j && jogadoresCompletos())return;
  $("salvar").disabled=true;
  try {
    const novo=await ajustar(foto,box);
    foto.group=coletiva;
    if(!j || edicao.nova) foto.marcacoes.push({...box});
    if(j)substituirPor(j,novo);
    else jogadores.push({...novo,name:""});
    atual=foto;
    $("editor").close();
    atualizar();
    mensagem("alerta");
    if(!j)campos().at(-1)?.focus();
  } catch(e){$("editor").close();mostrarErro(e.message);}
  finally {$("salvar").disabled=false;}
};
function jogadoresCompletos() {
  if(jogadores.length<MAXIMO)return false;
  $("editor").close();
  mostrarErro(limite);
  return true;
}

$("formTime").onsubmit=async e=>{
  e.preventDefault();
  if(ocupado||enviado)return;
  if(!logo) return mostrarErro("Adicione o logo do time.");
  if(pendentes().length)return mostrarErro("Marque o jogador ou retire a foto que ficou sem rosto.");
  if(!jogadores.length)return mostrarErro("Adicione pelo menos um jogador.");
  const falta=jogadores.findIndex(j=>!j.name.trim());
  if(falta>=0){
    const input=campos()[falta];
    input.focus();
    input.setCustomValidity("Preencha o nome deste jogador.");
    input.reportValidity();
    input.addEventListener("input",()=>input.setCustomValidity(""),{once:true});
    return;
  }
  if(!pat.conferir())return;
  mensagem("alerta");
  bloquear(true);
  $("formTime").inert=true;
  const texto=$("enviar").querySelector("span");
  try {
    const r=await enviarArquivos(logo,jogadores,(i,total,etapa)=>{
      texto.textContent=etapa+"… "+Math.floor(100*(i-1)/total)+"%";
    },pat.lista);
    enviado=true;
    $("codigo").textContent=r.code;
    if(pat.lista.length) {
      const n=pat.lista.length;
      mensagem("reciboPat",r.sponsors===n
        ? (n===1?"1 patrocinador incluído.":n+" patrocinadores incluídos.")
        : "Recebemos o elenco, mas faltou confirmar os patrocinadores. Informe o código abaixo ao atendimento antes de reenviar.");
    }
    $("formTime").hidden=true;
    $("recibo").hidden=false;
    window.scrollTo(0,0);
  } catch(e) { mostrarErro(e.message); }
  finally {
    $("formTime").inert=false;
    texto.textContent="Enviar para produção";
    bloquear(false);
  }
};
$("copiar").onclick=async()=>{
  try {
    await navigator.clipboard.writeText($("codigo").textContent);
    $("copiar").textContent="Código copiado";
  } catch {
    const r=document.createRange();
    r.selectNodeContents($("codigo"));
    const selecao=getSelection();
    selecao.removeAllRanges();
    selecao.addRange(r);
    $("copiar").textContent="Selecione e copie o código";
  }
};
