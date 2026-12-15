// BlazeFace Full Range. Apenas os pesos e o runtime são baixados.
// Nenhuma foto sai do aparelho por este módulo.
let carregando;

async function iniciar() {
  // O SDK ainda precisa de WebGL para mover os pixels, mesmo usando a CPU.
  // Não baixar o modelo se for necessário seguir pelo ajuste manual.
  const canvas = document.createElement('canvas');
  if (!canvas.getContext('webgl2') && !canvas.getContext('webgl')) {
    throw new Error('O navegador não oferece suporte à detecção local.');
  }
  canvas.addEventListener('webglcontextlost', () => { carregando = undefined; });
  const { FaceDetector, FilesetResolver } = await import('./mediapipe/vision_bundle.mjs');
  // O próprio MediaPipe escolhe o binário sem SIMD em aparelhos antigos.
  const wasm = await FilesetResolver.forVisionTasks(
    new URL('./mediapipe/wasm', import.meta.url).href
  );
  return FaceDetector.createFromOptions(wasm, {
    canvas,
    baseOptions: {
      delegate: 'CPU',
      modelAssetPath: new URL('./blaze_face_full_range.tflite', import.meta.url).href
    },
    runningMode: 'IMAGE',
    minDetectionConfidence: 0.5,
    minSuppressionThreshold: 0.3
  });
}

function modelo() {
  if (!carregando) {
    carregando = iniciar().catch(erro => {
      carregando = undefined;
      throw erro;
    });
  }
  return carregando;
}

function mesmaCaixa(a, b) {
  const dx = Math.abs((a.x + a.w / 2) - (b.x + b.w / 2));
  const dy = Math.abs((a.y + a.h / 2) - (b.y + b.h / 2));
  return dx < 0.45 * Math.max(a.w, b.w) && dy < 0.45 * Math.max(a.h, b.h);
}

// Agrupa centros em linhas antes de ordenar por coluna. Duas fotos distintas
// do mesmo atleta continuam independentes para o cliente poder escolher.
function porLinha(caixas) {
  const centro = c => c.y + c.h / 2;
  const linhas = [];
  for (const caixa of caixas.sort((a, b) => centro(a) - centro(b))) {
    const linha = linhas[linhas.length - 1];
    if (linha && centro(caixa) - centro(linha[0]) < 0.68 * Math.min(linha[0].h, caixa.h)) {
      linha.push(caixa);
    } else {
      linhas.push([caixa]);
    }
  }
  return linhas.flatMap(linha => linha.sort((a, b) => a.x - b.x));
}

function juntar(candidatos, largura, altura) {
  const unicos = [];
  for (const caixa of candidatos.sort((a, b) => b.score - a.score)) {
    const outra = unicos.find(c => mesmaCaixa(c, caixa));
    if (outra) outra.votos++;
    else unicos.push({ ...caixa, votos: 1 });
  }
  return porLinha(unicos).map(({x, y, w, h, score, votos}) => ({
    x: x / largura, y: y / altura, w: w / largura, h: h / altura, score,
    // A confiança mede a presença de um rosto, não a nitidez da fotografia.
    duvidoso: Math.min(w, h) < 25 || score < (votos > 1 ? 0.57 : 0.65)
  }));
}

// A sobreposição evita perder o atleta que cai na divisão de dois blocos.
function posicoes(extensao, lado) {
  if (lado >= extensao) return [0];
  const passos = Math.min(6, Math.ceil((extensao - lado) / (lado * 0.7)));
  return Array.from({ length: passos + 1 }, (_, i) =>
    Math.round(i * (extensao - lado) / passos));
}

/**
 * Recebe um ImageBitmap já orientado e pertencente ao chamador.
 * Retorna somente as caixas dos rostos, normalizadas na foto de origem.
 * Uma falha do runtime rejeita a Promise, distinguindo-a de uma foto vazia.
 */
export async function detectar(bitmap) {
  const { width: largura, height: altura } = bitmap;
  if (!largura || !altura) throw new Error('Foto inválida para detecção.');
  const detector = await modelo();
  const canvas = document.createElement('canvas');
  const desenho = canvas.getContext('2d', { alpha: false });
  if (!desenho) throw new Error('Sem espaço para analisar a foto.');
  const maior = Math.max(largura, altura);
  const candidatos = [];
  let inicio = performance.now();

  function analisar(x, y, w, h) {
    // As coordenadas sempre voltam para os pixels originais. Não submeter
    // fotos de vários megapixels como texturas ao WebGL dos celulares.
    const escala = Math.min(1, 960 / Math.max(w, h));
    const cw = Math.max(1, Math.round(w * escala)), ch = Math.max(1, Math.round(h * escala));
    if (canvas.width !== cw) canvas.width = cw;
    if (canvas.height !== ch) canvas.height = ch;
    desenho.drawImage(bitmap, x, y, w, h, 0, 0, cw, ch);
    for (const det of detector.detect(canvas).detections) {
      const caixa = det.boundingBox;
      const score = det.categories[0]?.score;
      if (!caixa || !Number.isFinite(score)) continue;
      const esq = x + caixa.originX * w / cw;
      const topo = y + caixa.originY * h / ch;
      const dir = esq + caixa.width * w / cw;
      const base = topo + caixa.height * h / ch;
      // Só rejeitar cortes internos. Um rosto na borda real ainda interessa.
      if ((x > 0 && esq <= x) || (y > 0 && topo <= y) ||
          (x + w < largura && dir >= x + w) || (y + h < altura && base >= y + h)) continue;
      const px = Math.max(0, esq), py = Math.max(0, topo);
      const pw = Math.min(largura, dir) - px, ph = Math.min(altura, base) - py;
      if (pw > 1 && ph > 1) candidatos.push({ x: px, y: py, w: pw, h: ph, score });
    }
  }

  try {
    analisar(0, 0, largura, altura);
    const pequeno = candidatos.some(c => c.w < maior * 0.09);
    const fraco = candidatos.some(c => c.score < 0.65);
    if (maior >= 450 && (!candidatos.length || pequeno || fraco || candidatos.length >= 4)) {
      const denso = !candidatos.length || candidatos.length >= 6 ||
        candidatos.some(c => c.w < maior * 0.055);
      const lado = Math.max(280, Math.round(maior * (denso ? 0.215 : 0.53)));
      const w = Math.min(largura, lado), h = Math.min(altura, lado);
      for (const y of posicoes(altura, h)) {
        for (const x of posicoes(largura, w)) {
          if (performance.now() - inicio > 24) {
            await new Promise(resolve => setTimeout(resolve, 0));
            inicio = performance.now();
          }
          analisar(x, y, w, h);
        }
      }
    }
    return juntar(candidatos, largura, altura);
  } finally {
    canvas.width = canvas.height = 1;
  }
}
