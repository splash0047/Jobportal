import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
GlobalWorkerOptions.workerSrc = worker;
const skills = [
  'Python',
  'Java',
  'JavaScript',
  'React',
  'Node.js',
  'Express',
  'MongoDB',
  'SQL',
  'AWS',
  'Docker',
  'Kubernetes',
  'Git',
  'Machine Learning',
  'Data Science',
  'C++',
  'HTML',
  'CSS',
  'Tailwind',
  'Redux',
  'TypeScript',
];
async function encode(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
  const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
  let binary = '';
  for (let i = 0; i < compressed.length; i += 16384)
    binary += String.fromCharCode(...compressed.subarray(i, i + 16384));
  return btoa(binary);
}
export async function resumePages(file, inspect = false) {
  if (!file || file.size > 5 * 1024 * 1024) throw Error('Use a PDF up to 5 MB.');
  const task = getDocument({
    data: await file.arrayBuffer(),
    isEvalSupported: false,
    useWasm: false,
    useSystemFonts: true,
    maxImageSize: 16000000,
  });
  const pages = [];
  let text = '',
    size = 0;
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 5) throw Error('Use a résumé with up to five pages.');
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      if (inspect) {
        const content = await page.getTextContent();
        text += content.items.map((item) => item.str + (item.hasEOL ? '\n' : ' ')).join('') + '\n';
        page.cleanup();
        continue;
      }
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: 1500 / Math.max(base.width, base.height) });
      const canvas = document.createElement('canvas');
      const width = (canvas.width = Math.ceil(viewport.width));
      const height = (canvas.height = Math.ceil(viewport.height));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      await page.render({ canvasContext: ctx, viewport }).promise;
      const data = ctx.getImageData(0, 0, width, height).data;
      const rgb = new Uint8Array(width * height * 3);
      for (let j = 0, k = 0; j < data.length; j += 4) {
        rgb[k++] = data[j];
        rgb[k++] = data[j + 1];
        rgb[k++] = data[j + 2];
      }
      const pixels = await encode(rgb);
      size += pixels.length;
      if (size > 2780000)
        throw Error('The rendered pages are too large. Try a PDF with fewer images.');
      pages.push({ width, height, pixels });
      text += ' ' + (await page.getTextContent()).items.map((item) => item.str).join(' ');
      page.cleanup();
    }
    if (inspect) return text.slice(0, 80000);
    return {
      pages,
      skills: skills.filter((s) =>
        new RegExp('(?:^|[^a-z0-9])' + s.replace(/[+.]/g, '\\$&') + '(?![a-z0-9])', 'i').test(text),
      ),
    };
  } finally {
    await task.destroy();
  }
}
