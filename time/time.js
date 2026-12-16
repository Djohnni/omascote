import { processar, enviarArquivos, ajustar } from "./fotos.js?v=6";
import { iniciarPatrocinadores } from "./patrocinadores.js?v=6";

const $ = id => document.getElementById(id);
const MAXIMO = 100;
const limite = "A fila está cheia. Remova um jogador antes de incluir outro.";
const vazio = () => ({name:"",foto:null});
const jogadores = [vazio(),vazio()];
let fotos=[], logo, camiseta, ocupado=false, enviado=false, alvo, edicao, selecionado;
const campos = () => Array.from($("lista").querySelectorAll("input"));
const mensagem = (id,txt="") => { $(id).textContent=txt; $(id).hidden=!txt; };
const pat = iniciarPatrocinadores(bloquear,mensagem);
window.addEventListener("beforeunload",e=>{
  if(!enviado && (logo || camiseta || ocupado || jogadores.some(j=>j.foto||j.name) || pat.lista.length)){
    e.preventDefault(); e.returnValue="";
  }
});

function mostrarErro(txt) {
  mensagem("alerta",txt);
  if(txt) $("alerta").scrollIntoView({block:"nearest"});
}
function botoes() {
  for(const b of $("formTime").querySelectorAll(".envios button, .atleta button")) b.disabled=ocupado;
  $("maisJogador").disabled=ocupado;
  $("maisJogador").hidden=jogadores.length>=MAXIMO;
  $("enviar").disabled=ocupado || (!logo && !fotos.length);
  pat.atualizarBotoes(ocupado);
}
function bloquear(valor) {
  ocupado=valor;
  botoes();
  if(!valor) mensagem("progresso");
}
function topo() {
  if(logo){
    const img=new Image();
    img.src=logo.vista;
    img.alt="";
    $("logoVista").replaceChildren(img);
    $("rotuloLogo").textContent="Trocar logo";
    $("botaoLogo").classList.add("comFoto");
    $("botaoLogo").setAttribute("aria-label","Trocar logo do time");
  }
  const botao=$("botaoCamiseta"), img=botao.querySelector("img");
  botao.classList.toggle("comFoto",!!camiseta);
  botao.querySelector("svg").toggleAttribute("hidden",!!camiseta);
  img.hidden=!camiseta;
  if(camiseta) img.src=camiseta.vista;
  else img.removeAttribute("src");
  $("rotuloCamiseta").textContent=camiseta?"Trocar camiseta":"Camiseta do time";
  botao.setAttribute("aria-label",camiseta?"Trocar camiseta do time":"Selecionar camiseta do time para todos os jogadores (opcional)");
  $("removerCamiseta").hidden=$("avisoCamiseta").hidden=!camiseta;
}

function atualizar() {
  fotos=[...new Set(jogadores.map(j=>j.foto).filter(Boolean))];
  const fragment=document.createDocumentFragment();
  jogadores.forEach((j,i)=>{
    const linha=$("linha").content.firstElementChild.cloneNode(true);
    const input=linha.querySelector("input"), menu=linha.querySelector(".menu");
    const foto=linha.querySelector(".retrato"), aviso=linha.querySelector(".ruim");
    const numero=i+1;
    input.placeholder="Nome do jogador "+numero;
    input.setAttribute("aria-label",input.placeholder);
    input.value=j.name;
    input.oninput=()=>{j.name=input.value;input.setCustomValidity("");mensagem("alerta");};
    input.onkeydown=e=>{
      if(e.key!=="Enter" || e.isComposing)return;
      e.preventDefault();
      const proximo=campos()[i+1];
      if(proximo) proximo.focus();
      else input.blur();
    };
    if(j.foto){
      const img=foto.querySelector("img");
      img.src=j.vista;
      img.hidden=false;
      foto.querySelector("span").hidden=true;
      foto.classList.add("comFoto");
      foto.setAttribute("aria-label","Ajustar foto do jogador "+numero);
      foto.onclick=()=>editor(j.foto,j);
      aviso.hidden=!j.pendente && !j.ruim;
      aviso.textContent=j.pendente?"Marcar rosto na foto":"Rosto pouco visível · Trocar foto";
      aviso.onclick=()=>j.pendente?editor(j.foto,j):substituir(j);
    } else {
      foto.setAttribute("aria-label","Adicionar foto do jogador "+numero);
      foto.onclick=()=>{alvo=j;$("escolherFotos").click();};
    }
    menu.hidden=!j.foto && jogadores.length<=2;
    menu.setAttribute("aria-label","Opções do jogador "+numero);
    menu.onclick=()=>{
      selecionado=j;
      $("nomeAtual").textContent=j.name.trim()||"Jogador "+numero;
      const acao=nome=>$("opcoes").querySelector('[data-acao="'+nome+'"]');
      acao("editar").hidden=acao("trocar").hidden=!j.foto;
      acao("mais").hidden=!j.foto || j.pendente || !jogadores.some(a=>!a.foto) && jogadores.length>=MAXIMO;
      acao("subir").hidden=i===0;
      acao("descer").hidden=i===jogadores.length-1;
      $("opcoes").showModal();
    };
    fragment.append(linha);
  });
  $("lista").replaceChildren(fragment);
  botoes();
}

$("botaoLogo").onclick=()=>$("escolherLogo").click();
$("botaoCamiseta").onclick=()=>$("escolherCamiseta").click();
$("removerCamiseta").onclick=()=>{camiseta=null;topo();$("botaoCamiseta").focus();};
$("maisJogador").onclick=()=>{
  if(ocupado || jogadores.length>=MAXIMO)return;
  jogadores.push(vazio());
  atualizar();
  $("lista").lastElementChild.scrollIntoView({block:"nearest"});
  $("lista").lastElementChild.querySelector(".retrato").focus({preventScroll:true});
};
$("escolherLogo").onchange=e=>adicionar(e.target,"logo");
$("escolherCamiseta").onchange=e=>adicionar(e.target,"camiseta");
$("escolherFotos").onchange=e=>adicionar(e.target,"fotos");
$("troca").onchange=e=>adicionar(e.target,"troca");
function substituir(j){ alvo=j;$("troca").click(); }
function substituirPor(j,novo) {
  Object.assign(j,{pendente:false},novo,{name:j.name});
}
function livre(inicio=0) {
  return jogadores.find((j,i)=>i>=inicio&&!j.foto) || jogadores.find(j=>!j.foto);
}
function incluir(novo,linha){
  if(linha){
    substituirPor(linha,novo);
    return linha;
  }
  if(jogadores.length>=MAXIMO)throw new Error(limite);
  jogadores.push(novo);
  return novo;
}
async function adicionar(input,tipo) {
  const arquivos=Array.from(input.files);
  input.value="";
  if(ocupado || !arquivos.length)return;
  let destino=alvo;
  alvo=null;
  bloquear(true);
  mensagem("alerta");
  const falhas=[];
  let abrirEditor;
  const andamento=txt=>mensagem("progresso",txt);
  try {
    for(const [idx,file] of arquivos.entries()){
      const restantes=MAXIMO-jogadores.filter(j=>j.foto).length;
      if(tipo==="fotos" && !restantes){falhas.push(limite);break;}
      try {
        if(tipo==="logo" || tipo==="camiseta"){
          andamento(tipo==="logo"?"Abrindo logo…":"Abrindo camiseta…");
          const r=await processar(file,"logo");
          if(tipo==="logo") logo=r.foto;
          else camiseta=r.foto;
          topo();
          break;
        }
        andamento(arquivos.length===1?"Analisando foto…":"Analisando foto "+(idx+1)+" de "+arquivos.length+"…");
        const r=await processar(file,tipo,tipo==="troca"?2:restantes,andamento);
        if(tipo==="troca"){
          if(r.jogadores.length===1) substituirPor(destino,r.jogadores[0]);
          else abrirEditor=()=>editor(r.foto,destino,true);
          break;
        }
        // Uma foto coletiva pode preencher mais de uma linha. Nunca sobrescrever outra foto.
        const encontrados=r.jogadores.length?r.jogadores:[{foto:r.foto,vista:r.foto.vista,name:"",pendente:true}];
        for(const novo of encontrados){
          const linha=incluir(novo,destino || livre());
          destino=livre(jogadores.indexOf(linha)+1);
        }
        if(r.excedeu){falhas.push(limite);break;}
      } catch(e){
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
  const j=selecionado,i=jogadores.indexOf(j);
  if(i<0)return;
  if(acao==="editar")return editor(j.foto,j);
  if(acao==="mais")return editor(j.foto);
  if(acao==="trocar")return substituir(j);
  if(acao==="excluir"){
    jogadores.splice(i,1);
    if(jogadores.length<2)jogadores.push(vazio());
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
  if(!j && jogadores.length>=MAXIMO && !livre())return mostrarErro(limite);
  const trocaFoto=!!j && nova;
  $("tituloEditor").textContent=trocaFoto?"Escolha o jogador":j?"Ajustar foto":"Marcar jogador";
  $("salvar").textContent=j?"Salvar":"Adicionar jogador";
  $("galeria").hidden=!!j||fotos.length<2;
  edicao={j,foto,nova};
  fotoEditor(foto);
  $("editor").showModal();
}
function fotoEditor(foto) {
  const j=edicao.nova||edicao.j?.pendente?null:edicao.j;
  const curta=Math.min(foto.width,foto.height);
  edicao.foto=foto;
  const compartilhada=jogadores.some(p=>p.foto===foto && p!==edicao.j);
  $("opcaoInteira").hidden=compartilhada;
  $("inteira").checked=!compartilhada && !foto.group;
  edicao.cx=j?j.x+j.w/2:.5;
  edicao.cy=j?j.y+j.h/2:.45;
  const base=j||jogadores.find(p=>p.foto===foto&&!p.pendente);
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
  if(!j && jogadores.length>=MAXIMO && !livre())return mostrarErro(limite);
  $("salvar").disabled=true;
  try {
    const novo=await ajustar(foto,box);
    foto.group=coletiva;
    if(!j || j.pendente || edicao.nova) foto.marcacoes.push({...box});
    if(j)substituirPor(j,novo);
    else incluir({...novo,name:""},livre());
    $("editor").close();
    atualizar();
    mensagem("alerta");
    if(!j)campos()[jogadores.findIndex(p=>p.foto===foto&&!p.name)]?.focus();
  } catch(e){$("editor").close();mostrarErro(e.message);}
  finally {$("salvar").disabled=false;}
};
atualizar();

$("formTime").onsubmit=async e=>{
  e.preventDefault();
  if(ocupado||enviado)return;
  if(!logo)return mostrarErro("Adicione o logo do time.");
  const elenco=jogadores.filter(j=>j.foto);
  for(const [i,j] of jogadores.entries()){
    if(!j.foto && !j.name.trim())continue;
    if(!j.foto || j.pendente){
      mostrarErro((j.pendente?"Marque o rosto na foto":"Adicione a foto")+" do jogador "+(i+1)+".");
      $("lista").children[i].querySelector(".retrato").focus();
      return;
    }
    if(!j.name.trim()){
      const input=campos()[i];
      input.focus();
      input.setCustomValidity("Preencha o nome deste jogador.");
      input.reportValidity();
      return;
    }
  }
  if(!elenco.length)return mostrarErro("Adicione pelo menos um jogador.");
  const marcas=pat.lista;
  mensagem("alerta");
  bloquear(true);
  $("formTime").inert=true;
  const texto=$("enviar").querySelector("span");
  try {
    const r=await enviarArquivos(logo,elenco,(i,total,etapa)=>{
      texto.textContent=etapa+"… "+Math.floor(100*(i-1)/total)+"%";
    },marcas,camiseta);
    enviado=true;
    $("codigo").textContent=r.code;
    if(marcas.length) {
      const n=marcas.length;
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
