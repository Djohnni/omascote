import { detectar } from "./modulos/rostos.js";

export const api = ["localhost","127.0.0.1"].includes(location.hostname)
  ? "http://127.0.0.1:3199/time" : "https://api.omascote.com.br/time";
export const chave = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), n =>
  n.toString(16).padStart(2,"0")).join("");
const sessao = chave() + chave();
const base = { "X-Time-Key":sessao };
const MB = 1024*1024;
const pausa = ms => new Promise(resolve=>setTimeout(resolve,ms));
let consultas = 0;
let detectorIndisponivel = false;

async function post(caminho, body, headers, espera, vezes, etapa) {
  for (let i=1; i<=vezes; i++) {
    const controller = new AbortController();
    const tempo = setTimeout(()=>controller.abort(),espera);
    try {
      const resposta = await fetch(api+caminho, {
        method:"POST", headers:{...base,...headers}, body, redirect:"error",
        signal:controller.signal, credentials:"omit", cache:"no-store"
      });
      const dados = await resposta.json().catch(()=>null);
      if(resposta.ok && dados?.ok) return dados;
      const erro = new Error(dados?.error || "Não foi possível enviar. Tente novamente.");
      erro.definitivo = resposta.status < 500 && resposta.status !== 409;
      throw erro;
    } catch(e) {
      if (e.definitivo) throw e;
      if(i===vezes) {
        const falhaDeEnvio = e instanceof TypeError || e.name==="AbortError";
        if(!etapa || !falhaDeEnvio) throw e;
        const motivo = e.name==="AbortError" ? "O tempo de espera acabou." :
          navigator.onLine===false ? "O aparelho está sem conexão." : "Não recebemos a resposta do servidor.";
        throw new Error("Falha ao "+etapa+". "+motivo+" Mantenha esta página aberta e tente enviar novamente.");
      }
      await pausa(800*i);
    } finally { clearTimeout(tempo); }
  }
}

async function conferirRecursos(marcas,camiseta) {
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),12000);
  try {
    const resposta=await fetch(api+"/sistema/status",{
      cache:"no-store", credentials:"omit", redirect:"error", signal:controller.signal
    });
    if(!resposta.ok)return false;
    const info=await resposta.json();
    return (!camiseta || info.shirt===true) && (!marcas.length || info.sponsors===true) &&
      (!marcas.some(p=>!p.name.trim()) || info.sponsorNameOptional===true);
  } catch { return false; }
  finally { clearTimeout(timer); }
}

export async function enviarArquivos(logo, players, progresso, patrocinadores=[], camiseta=null) {
  const elenco = [...new Set(players.map(j=>j.foto))];
  const arquivos = [logo,...elenco];
  const grupos=elenco.filter(f=>f.group);
  if(camiseta || patrocinadores.length) {
    progresso(1,1,"Conferindo envio");
    if(!await conferirRecursos(patrocinadores,camiseta)) {
      throw new Error("Não foi possível confirmar o envio das imagens opcionais. Mantenha a página aberta e tente novamente em instantes.");
    }
    if(camiseta) arquivos.push(camiseta);
    for(const p of patrocinadores) if(p.logo) arquivos.push(p.logo);
  }
  const fichas=players.map(({name,x,y,w,h,foto})=>({name:name.trim(),photoId:foto.id,x,y,w,h}));
  const total=players.filter(j=>j.foto.group).length;
  let feitas=0;
  for (const foto of grupos) {
    const atletas=fichas.filter(p=>p.photoId===foto.id);
    progresso(feitas+1,total,"Separando jogadores");
    let img;
    try {
      const {separar}=await import("./modulos/uniformes.js?v=3");
      img=await abrir(foto.file);
      let i=0;
      await separar(img,atletas,foto.marcacoes,()=>progresso(feitas+(++i),total,"Separando jogadores"));
    } catch {
      // Se a segmentação não funcionar neste aparelho, o ZIP pedirá
      // conferência. Preservar o envio da foto e das marcações do cliente.
    } finally { img?.close?.(); }
    feitas+=atletas.length;
  }
  for(const [i,foto] of arquivos.entries()) {
    progresso(i+1,arquivos.length,"Enviando");
    const etapa = foto===logo ? "enviar o escudo do time" :
      foto===camiseta ? "enviar a camiseta do time" :
      i<=elenco.length ? "enviar a foto "+i+" do elenco" :
      "enviar a logo do patrocinador "+(patrocinadores.findIndex(p=>p.logo===foto)+1);
    const data = new FormData();
    data.append("arquivo",foto.file,"foto");
    const retorno = await post("/arquivo/"+foto.id,data,{},150000,3,etapa);
    if(retorno.concluido) break;
  }
  const headers = { "Content-Type":"application/json" };
  try {
    const token = localStorage.getItem("omascote_token");
    if(token) headers.Authorization = "Bearer "+token;
  } catch { /* Pode enviar como visitante. */ }
  const dados = {
    logo:logo.id,
    groupPhotos:grupos.map(f=>f.id),
    players:fichas
  };
  if(camiseta) dados.shirt=camiseta.id;
  if(patrocinadores.length) {
    dados.sponsors=patrocinadores.map(p=>({name:p.name.trim(),file:p.logo?.id || ""}));
  }
  return post("/concluir", JSON.stringify(dados), headers,30000,3,"confirmar o pedido");
}

function tela(img, max, caixa) {
  const sx = caixa?.x ?? 0, sy = caixa?.y ?? 0;
  const w = caixa?.w ?? img.width, h = caixa?.h ?? img.height;
  const scale = Math.min(1,max/Math.max(w,h));
  const cv = document.createElement("canvas");
  cv.width = Math.max(1, Math.round(w*scale));
  cv.height = Math.max(1, Math.round(h*scale));
  const ctx = cv.getContext("2d");
  if(!ctx) throw new Error("Sem memória para a foto. Tente uma imagem menor.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img,sx,sy,w,h,0,0,cv.width,cv.height);
  return cv;
}

function local(img,box,zoom=1.72) {
  const cx=(box.x+box.w/2)*img.width, cy=(box.y+box.h/2)*img.height;
  const lado=Math.min(img.width,img.height,zoom*Math.max(box.w*img.width,box.h*img.height));
  return {x:Math.min(img.width-lado,Math.max(0,cx-lado/2)),
    y:Math.min(img.height-lado,Math.max(0,cy-lado*.51)),w:lado,h:lado};
}
function thumb(img,box) {
  const cv=tela(img,220,local(img,box));
  const url=cv.toDataURL("image/jpeg",.91);
  cv.width=1;
  return url;
}
function jpg(cv) {
  return new Promise((resolve,reject)=>cv.toBlob(blob=>blob?resolve(blob):
    reject(new Error("Não foi possível acessar a imagem.")),"image/jpeg",.92));
}

// A galeria do Android pode substituir o arquivo ou revogar o acesso após a escolha.
// A prévia, os recortes e o envio devem usar os mesmos bytes, sem recomprimir.
async function copiarSelecao(file) {
  if(file.size>25*MB) throw new Error("Cada imagem pode ter até 25 MB.");
  try {
    const bytes=await file.arrayBuffer();
    if(!bytes.byteLength || bytes.byteLength!==file.size) throw new Error();
    return new File([bytes],file.name,{type:file.type});
  } catch {
    throw new Error("Não foi possível ler a imagem. Salve uma cópia no aparelho e selecione essa cópia.");
  }
}

async function abrir(file) {
  try {
    const bitmap = await createImageBitmap(file,{imageOrientation:"from-image"});
    if(bitmap.width*bitmap.height>60000000) {
      bitmap.close();
      throw new RangeError();
    }
    return bitmap;
  } catch(e) {
    if(e instanceof RangeError) throw new Error("A foto excede 60 megapixels. Escolha uma versão menor.");
    const url = URL.createObjectURL(file);
    try {
      const img=new Image();
      img.src=url;
      await img.decode();
      if(img.naturalWidth*img.naturalHeight>60000000) throw new Error();
      return img;
    } catch { throw new Error("Não foi possível abrir esta imagem. Use JPG, PNG, WebP ou AVIF."); }
    finally { URL.revokeObjectURL(url); }
  }
}

// Só pedir revisão de nitidez quando quase não houver bordas no rosto inteiro.
function semDetalhes(img,face) {
  const cv=tela(img,64,local(img,face,.92));
  const {width:w,height:h}=cv;
  if (w<20 || h<20) return true;
  const d=cv.getContext("2d").getImageData(0,0,w,h).data;
  cv.width=1;
  let forte=0,total=0;
  for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++) {
    const i=(w*y+x)*4+1;
    const lap=4*d[i]-d[i-4]-d[i+4]-d[i-w*4]-d[i+w*4];
    total++;
    if(Math.abs(lap)>14) forte++;
  }
  return forte/total < .006;
}
async function revisar(img, motivo, face) {
  if(consultas>=16) return null;
  consultas++;
  try {
    const cv=tela(img,face?360:1180,face?local(img,face,1.8):undefined);
    const data=new FormData();
    data.append("motivo",motivo);
    if(face) data.append("score",String(face.score));
    data.append("arquivo",await jpg(cv),"previa.jpg");
    cv.width=1;
    return (await post("/revisar",data,{},15500,1)).revisao;
  } catch { return null; }
}

export async function processar(file, tipo, limite, andamento) {
  file=await copiarSelecao(file);
  const img = await abrir(file);
  try {
    const {width,height}=img;
    if(!/^image\/(png|jpe?g|webp|avif)$/i.test(file.type)) {
      if(!/image\/(heic|heif)/i.test(file.type) && !/\.(heif|heic|jpg|jpeg|webp|png|avif)$/i.test(file.name))
        throw new Error("Use fotos em JPG, PNG, WebP ou AVIF.");
      if(/(heic|heif)/i.test(file.type+file.name)){
        const cv=tela(img,Math.max(width,height));
        file=new File([await jpg(cv)],"foto.jpg",{type:"image/jpeg"});
        cv.width=1;
        if(file.size>25*MB) throw new Error("Selecione uma foto menor.");
      }
    }
    const cv=tela(img,tipo==="logo"?420:700);
    const vista=tipo==="logo"?cv.toDataURL("image/png"):cv.toDataURL("image/jpeg",.86);
    cv.width=1;
    const foto={file,id:chave(),width,height,vista};
    if(tipo==="logo") return {foto};
    let faces=[];
    if(!detectorIndisponivel) {
      try { faces=await detectar(img); }
      catch { detectorIndisponivel=true; }
    }
    let assistido=false;
    if(!faces.length && !detectorIndisponivel){
      andamento("Conferindo uma foto sem rosto detectado…");
      const ajuda=await revisar(img,"ausente");
      if(ajuda?.resultado==="rosto" && ajuda.rostos.length) {
        faces=ajuda.rostos;
        assistido=true;
      }
    }
    const jogadores=[];
    let excedeu=false;
    for(const box of faces) {
      if(jogadores.length>=limite){excedeu=true;break;}
      let ruim=false;
      if(!assistido){
        const motivo=Math.min(box.w*width,box.h*height)<25 ? "muito_pequeno" :
          box.duvidoso ? "incerto" : semDetalhes(img,box) ? "sem_detalhes" : "";
        if(motivo) {
          andamento("Conferindo um recorte…");
          const revisao=await revisar(img,motivo,box);
          if(revisao?.resultado==="outro") continue;
          ruim=revisao?.resultado==="ilegivel";
        }
      }
      const {x,y,w,h}=box;
      jogadores.push({x,y,w,h,foto,ruim,vista:thumb(img,box),name:""});
    }
    // Mesmo que o cliente remova jogadores depois, a origem continua coletiva.
    foto.group=jogadores.length>1 || excedeu;
    foto.marcacoes=faces.map(({x,y,w,h})=>({x,y,w,h}));
    return {foto,jogadores,excedeu};
  } finally { img.close?.(); }
}

export async function ajustar(foto,box) {
  const img=await abrir(foto.file);
  try { return {...box,foto,ruim:false,vista:thumb(img,box)}; }
  finally {img.close?.();}
}
