import { processar } from "./fotos.js?v=6";

const $ = id => document.getElementById(id);
const MAXIMO = 100;

export function iniciarPatrocinadores(bloquear,mensagem) {
  const vazia=()=>({name:"",logo:null});
  const preenchida=p=>!!(p.logo||p.name.trim());
  const lista=[vazia()];
  const dialogo=$("opcoesPat");
  let selecionado, ocupado=false;
  const linhas=$("listaPat");
  const campo=i=>linhas.children[i]?.querySelector("input");
  function atualizarBotoes(valor) {
    ocupado=valor;
    if(!linhas)return;
    $("maisPat").disabled=ocupado;
    $("maisPat").hidden=lista.length>=MAXIMO || !lista.every(preenchida);
    for(const b of linhas.querySelectorAll("button")) b.disabled=ocupado;
  }
  function escolher(item) {
    selecionado=item;
    $(item.logo?"trocarPat":"logosPat").click();
  }
  function opcoes(item,i) {
    selecionado=item;
    const botao=acao=>dialogo.querySelector('[data-pat="'+acao+'"]');
    $("nomePat").textContent=item.name.trim()||"Patrocinador "+(i+1);
    botao("trocar").textContent=item.logo?"Trocar logo":"Adicionar logo";
    botao("retirar").hidden=!item.logo;
    botao("subir").hidden=i===0;
    botao("descer").hidden=i===lista.length-1;
    dialogo.showModal();
  }
  function atualizar() {
    const blocos=document.createDocumentFragment();
    lista.forEach((p,i)=>{
      const linha=$("linhaPat").content.firstElementChild.cloneNode(true);
      const logo=linha.querySelector(".logoPat"), menu=linha.querySelector(".menu");
      const img=logo.querySelector("img"), input=linha.querySelector("input");
      input.setAttribute("aria-label","Nome do patrocinador "+(i+1)+" (opcional)");
      menu.hidden=lista.length===1&&!p.logo;
      input.value=p.name;
      input.oninput=()=>{p.name=input.value;atualizarBotoes(ocupado);};
      input.onkeydown=e=>{
        if(e.key!=="Enter"||e.isComposing)return;
        e.preventDefault();
        if(campo(i+1))campo(i+1).focus();
        else input.blur();
      };
      logo.setAttribute("aria-label",(p.logo?"Trocar":"Adicionar")+" logo do patrocinador "+(i+1));
      if(p.logo){
        logo.classList.add("comFoto");
        img.src=p.logo.vista;
        img.hidden=false;
        logo.querySelector("span").hidden=true;
      }
      logo.onclick=()=>escolher(p);
      menu.setAttribute("aria-label","Opções do patrocinador "+(i+1));
      menu.onclick=()=>opcoes(p,i);
      blocos.append(linha);
    });
    linhas.replaceChildren(blocos);
    atualizarBotoes(ocupado);
  }
  function alterar(acao) {
    dialogo.close();
    const pos=lista.indexOf(selecionado);
    if(pos<0||ocupado)return;
    if(acao==="trocar")return escolher(selecionado);
    let destino=pos;
    if(acao==="excluir")lista.splice(pos,1);
    else if(acao==="retirar")selecionado.logo=null;
    else if(acao==="subir"||acao==="descer"){
      destino=pos+(acao==="subir"?-1:1);
      if(!lista[destino])return;
      [lista[pos],lista[destino]]=[lista[destino],lista[pos]];
    } else return;
    if(!lista.length)lista.push(vazia());
    mensagem("avisoPat");
    atualizar();
    (linhas.children[Math.min(destino,lista.length-1)]?.querySelector(".menu")||$("maisPat")).focus();
  }
  async function carregar(input) {
    const arquivos=Array.from(input.files);
    input.value="";
    if(ocupado||!arquivos.length)return;
    const alvo=lista.includes(selecionado)?selecionado:lista.find(p=>!p.logo);
    selecionado=null;
    const disponiveis=MAXIMO-lista.length+(alvo?1:0);
    if(arquivos.length>disponiveis) {
      return mensagem("avisoPat","Você pode incluir até 100 patrocinadores. Selecione no máximo "+
        disponiveis+" logos desta vez.");
    }
    let preenchido=false;
    const falhas=[];
    bloquear(true);
    mensagem("avisoPat");
    try {
      for(const [i,file] of arquivos.entries()) {
        mensagem("andamentoPat","Abrindo logo "+(i+1)+" de "+arquivos.length+"…");
        try {
          // O mesmo caminho do escudo preserva transparência e dispensa análise de rostos.
          const {foto}=await processar(file,"logo");
          if(!preenchido && alvo){alvo.logo=foto;preenchido=true;}
          else lista.push({name:"",logo:foto});
        } catch(e){falhas.push(file.name+" — "+e.message);}
      }
    } finally {
      bloquear(false);
      mensagem("andamentoPat");
      atualizar();
    }
    if(falhas.length) {
      mensagem("avisoPat",falhas.slice(0,2).join(" ")+(falhas.length>2?" Confira também os demais logos.":""));
      $("avisoPat").scrollIntoView({block:"nearest"});
    }
  }
  if(linhas) {
    dialogo.onclick=e=>{ if(e.target.dataset.pat)alterar(e.target.dataset.pat); };
    $("maisPat").onclick=()=>{
      if(ocupado||lista.length>=MAXIMO)return;
      mensagem("avisoPat");
      lista.push(vazia());
      atualizar();
      campo(lista.length-1).focus();
    };

    $("logosPat").onchange=e=>carregar(e.target);
    $("trocarPat").onchange=e=>carregar(e.target);
    atualizar();
  }
  return {get lista(){return lista.filter(preenchida);},atualizarBotoes};
}
