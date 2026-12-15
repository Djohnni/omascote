// MagicTouch recebe um ponto no rosto, nunca o nome do atleta. Só o contorno
// da área escolhida viaja com a ficha. Os pixels virão do original no servidor.
const L = 256;
let carregando;

async function iniciar() {
  const canvas = document.createElement("canvas");
  if (!canvas.getContext("webgl2") && !canvas.getContext("webgl")) throw Error("Sem WebGL");
  const { FilesetResolver, InteractiveSegmenter } = await import("./mediapipe/vision_bundle.mjs");
  const vision = await FilesetResolver.forVisionTasks(new URL("./mediapipe/wasm", import.meta.url).href);
  const modelAssetPath = new URL("./magic_touch.tflite", import.meta.url).href;
  const criando = InteractiveSegmenter.createFromOptions(vision, {
    canvas, baseOptions: { delegate:"CPU", modelAssetPath },
    outputConfidenceMasks:true, outputCategoryMask:false
  });
  let timer;
  try {
    return await Promise.race([criando, new Promise(resolve=>{
      timer=setTimeout(()=>resolve(null),30000);
    })]);
  } finally { clearTimeout(timer); }
}

const centroX = p => p.x+p.w/2;
const centroY = p => p.y+p.h/2;
const mesmaFace = (a,b) => Math.abs(centroX(a)-centroX(b)) < .45*Math.max(a.w,b.w)
  && Math.abs(centroY(a)-centroY(b)) < .45*Math.max(a.h,b.h);

// Em fotos de muitas filas, aproximar antes de segmentar para que a cabeça
// de cada pessoa continue visível na resolução do modelo.
function regiao(img, p) {
  const x = Math.floor(Math.max(0, centroX(p)-3.6*p.w)*img.width);
  const y = Math.floor(Math.max(0, p.y-1.1*p.h)*img.height);
  const w = Math.ceil(Math.min(1, centroX(p)+3.6*p.w)*img.width)-x;
  const h = Math.ceil(Math.min(1, p.y+10*p.h)*img.height)-y;
  return {x:x/img.width,y:y/img.height,w:w/img.width,h:h/img.height};
}

// Abertura morfológica: soltar fragmentos de outro braço ou outra camisa
// ligados ao atleta por poucos pixels. Repor só bordas da seleção original.
function filtrar(bin,raio,dilatar) {
  let entrada=bin;
  for (const passo of [1,L]) {
    const saida=new Uint8Array(bin.length);
    for (let i=0;i<bin.length;i++) {
      const pos=passo===1 ? i%L : Math.floor(i/L);
      saida[i]=entrada[i];
      if (entrada[i]===dilatar) continue;
      for (let d=-Math.min(pos,raio);d<=Math.min(raio,L-1-pos);d++) {
        if (entrada[i+d*passo]===dilatar) { saida[i]=dilatar; break; }
      }
    }
    entrada=saida;
  }
  return entrada;
}

// Manter somente a região conexa que contém o centro do rosto escolhido.
function conectar(original, inicio, raio) {
  const bin=filtrar(original,raio,0);
  if (!bin[inicio]) return null;
  const fila = new Int32Array(L*L), unido=new Uint8Array(L*L);
  let n = 0;
  function manter(i) {
    if (bin[i]) {
      bin[i]=0;
      fila[n++]=i;
      unido[i]=1;
    }
  }
  manter(inicio);
  for (let k=0;k<n;k++) {
    const i=fila[k];
    if (i%L) manter(i-1);
    if (i%L<L-1) manter(i+1);
    manter(i-L);
    manter(i+L);
  }
  const final=filtrar(unido,raio,1), bits=new Uint8Array(L*L/8);
  for (let i=0;i<final.length;i++) if (original[i] && final[i]) bits[i>>3] |= 1 << (i&7);
  return btoa(String.fromCharCode(...bits));
}

function amostrar(m) {
  const pixels = m.getAsFloat32Array();
  const mapa = new Uint8ClampedArray(L*L);
  for (let y=0; y<L; y++) {
    const linha=Math.floor((y+.5)*m.height/L)*m.width;
    for (let x=0; x<L; x++) mapa[y*L+x]=pixels[linha+Math.floor((x+.5)*m.width/L)]*255;
  }
  return mapa;
}

// O modelo pode tratar a estampa no peito como fundo. Preservar os pixels
// de ilhas pequenas cercadas pela camisa, antes de excluir os vizinhos.
function preservarEstampas(bin, limite) {
  const fila=new Int32Array(L*L);
  let n;
  function incluir(i) {
    if (bin[i]===0) { bin[i]=2; fila[n++]=i; }
  }
  for (let i=0;i<bin.length;i++) {
    if (bin[i]) continue;
    let borda=false;
    n=0;
    incluir(i);
    for (let k=0;k<n;k++) {
      const j=fila[k];
      if (j<L || j>=L*(L-1) || j%L===0 || j%L===L-1) borda=true;
      if (j%L) incluir(j-1);
      if (j%L<L-1) incluir(j+1);
      incluir(j-L); incluir(j+L);
    }
    if (!borda && n<limite) for (let k=0;k<n;k++) bin[fila[k]]=1;
  }
  for (let i=0;i<bin.length;i++) if (bin[i]===2) bin[i]=0;
}

function contorno(p, outros, selecoes) {
  const {area,ponto,mapa}=selecoes.get(p);
  const bin=new Uint8Array(L*L);
  for (let i=0;i<bin.length;i++) bin[i]=mapa[i]>=147;
  const areaRosto=L*L*(p.w/area.w)*(p.h/area.h);
  preservarEstampas(bin,.35*areaRosto);
  let review=false, sobreposicao=0;
  // As duas seleções podem disputar o mesmo braço. Nas zonas de sobreposição,
  // uma seleção confiante de quem está em primeiro plano prevalece.
  for (const v of outros) {
    const segunda=selecoes.get(v);
    if (!segunda) continue;
    const a=segunda.area;
    if (a.x>=area.x+area.w || a.y>=area.y+area.h || a.x+a.w<=area.x || a.y+a.h<=area.y) continue;
    const frente=v.w>p.w*1.18;
    const x0=(area.x-a.x)*L/a.w, dx=area.w/a.w;
    const y0=(area.y-a.y)*L/a.h, dy=area.h/a.h;
    for (let y=0;y<L;y++) {
      const yy=Math.floor(y0+(y+.5)*dy);
      if (yy<0 || yy>=L) continue;
      for (let x=0;x<L;x++) {
        const i=y*L+x;
        if (!bin[i]) continue;
        const xx=Math.floor(x0+(x+.5)*dx);
        if (xx<0 || xx>=L) continue;
        const rival=segunda.mapa[yy*L+xx];
        if (rival>145 && mapa[i]>145) sobreposicao++;
        if (rival>Math.max(145,mapa[i]+15) || (frente && rival>40)) bin[i]=0;
      }
    }
  }
  for (const v of outros) {
    const cx=(centroX(v)-area.x)*L/area.w, cy=(centroY(v)-area.y)*L/area.h;
    const misturou=cx>=0 && cy>=0 && cx<L && cy<L && mapa[Math.floor(cy)*L+Math.floor(cx)]>145;
    const rx=(misturou ? .58 : .38)*v.w*L/area.w, ry=(misturou ? .72 : .50)*v.h*L/area.h;
    if (cx+rx<0 || cy+ry<0 || cx-rx>=L || cy-ry>=L) continue;
    if (misturou) review=true;
    // Proteção extra para os outros rostos, inclusive os removidos da fila.
    for (let y=Math.max(0, Math.floor(cy-ry)); y<Math.min(L,cy+ry); y++) {
      for (let x=Math.max(0,Math.floor(cx-rx)); x<Math.min(L,cx+rx); x++) {
        if (((x+.5-cx)/rx)**2 + ((y+.5-cy)/ry)**2 <= 1) bin[y*L+x]=0;
      }
    }
  }
  if (sobreposicao>.1*areaRosto) review=true;
  const raio=Math.max(1,Math.min(3,Math.round(.045*L*Math.min(p.w/area.w,p.h/area.h))));
  const mask=conectar(bin,Math.floor(ponto.y*L)*L+Math.floor(ponto.x*L),raio);
  return mask ? {...area,mask,review} : null;
}

export async function separar(img, jogadores, marcacoes, proximo) {
  carregando ??= iniciar().catch(()=>null);
  const modelo=await carregando;
  if (!modelo) return;
  const cv=document.createElement("canvas");
  const ctx=cv.getContext("2d",{alpha:false});
  if (!ctx) return;
  const pessoas=[...jogadores];
  for (const v of marcacoes) if (!pessoas.some(p=>mesmaFace(p,v))) pessoas.push(v);
  const selecoes=new Map();
  // Conservar também a máscara de quem deixou a fila mas continua na foto.
  // Limitar o trabalho extra nas arquibancadas e nas fotos muito grandes.
  const proximos=pessoas.slice(jogadores.length).filter(v=>jogadores.some(p=>
    Math.abs(centroX(p)-centroX(v))<1.8*(p.w+v.w) &&
    Math.abs(centroY(p)-centroY(v))<2*(p.h+v.h)
  )).slice(0,Math.min(4,100-jogadores.length));
  try {
    for (const p of [...jogadores,...proximos]) {
      if (jogadores.includes(p)) proximo();
      await new Promise(resolve=>setTimeout(resolve,0));
      const a=regiao(img,p);
      const w=a.w*img.width, h=a.h*img.height;
      const escala=Math.min(1,512/Math.max(w,h));
      cv.width=Math.max(1,Math.round(w*escala));
      cv.height=Math.max(1,Math.round(h*escala));
      ctx.drawImage(img,a.x*img.width,a.y*img.height,w,h,0,0,cv.width,cv.height);
      const keypoint={x:(centroX(p)-a.x)/a.w,y:(centroY(p)-a.y)/a.h};
      const resposta=modelo.segment(cv,{keypoint});
      try {
        selecoes.set(p,{area:a,ponto:keypoint,mapa:amostrar(resposta.confidenceMasks[0])});
      } finally { resposta.close(); }
    }
    for (const p of jogadores) {
      const dados=contorno(p,pessoas.filter(q=>q!==p),selecoes);
      if (dados) p.uniform=dados;
      if (jogadores.length>8) await new Promise(resolve=>setTimeout(resolve,0));
    }
  } finally { cv.width=1; }
}
