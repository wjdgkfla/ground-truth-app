import {handbookPassages} from './handbook.mjs';

export const handbookTypes = '.pdf,.docx,.txt,.md';
export const handbookLimits = 'PDF or DOCX up to 10 MB, text or Markdown up to 50 KB';

async function readWord(file) {
  const {unzipSync} = await import('fflate');
  const path = 'word/document.xml';
  const entries = unzipSync(new Uint8Array(await file.arrayBuffer()), {filter(entry) {
    if (entry.name !== path) return false;
    if (entry.originalSize > 20_000_000) throw new Error('The Word document is too large.');
    return true;
  }});
  if (!entries[path]) throw new Error('Choose a valid DOCX document.');
  const xml = new DOMParser().parseFromString(new TextDecoder().decode(entries[path]), 'application/xml');
  if (xml.querySelector('parsererror')) throw new Error('The Word document could not be read.');
  const namespace = xml.documentElement.namespaceURI;
  const paragraphs = Array.from(xml.getElementsByTagNameNS(namespace, 'p'), paragraph =>
    Array.from(paragraph.getElementsByTagNameNS(namespace, '*')).filter(node =>
      ['t','tab','br'].includes(node.localName) && node.closest('*|p') === paragraph
    ).map(node => node.localName === 't' ? node.textContent : ' ').join('')
  );
  return handbookPassages(paragraphs.join('\n\n'), file.name);
}

async function readPdf(file) {
  const pdfjs = await import('pdfjs-dist/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
  const task = pdfjs.getDocument({data:await file.arrayBuffer(), isEvalSupported:false, useSystemFonts:true});
  try {
    const pdf = await task.promise;
    const passages = [];
    for (let page = 1; page <= pdf.numPages; page++) {
      const sheet = await pdf.getPage(page);
      const content = await sheet.getTextContent();
      const text = content.items.filter(item => 'str' in item)
        .map(item => item.str + (item.hasEOL ? '\n' : ' ')).join('');
      passages.push(...handbookPassages(text, file.name).map(p => ({...p,page,pdfPage:true})));
      sheet.cleanup();
    }
    if (!passages.length) throw new Error('No readable text found. For scanned PDFs, run OCR and upload the searchable copy.');
    return passages;
  } catch (error) {
    if (error.name === 'PasswordException') throw new Error('Upload an unlocked copy of this PDF.');
    if (error.name === 'InvalidPDFException') throw new Error('Could not read this PDF. Check that the file opens, then try again.');
    throw error;
  } finally {
    await task.destroy();
  }
}

export async function readHandbook(file) {
  const extension = file.name.toLowerCase().split('.').at(-1);
  if (!handbookTypes.split(',').includes('.'+extension)) throw new Error('Choose a PDF, DOCX, text, or Markdown file.');
  const binary = ['pdf','docx'].includes(extension);
  if (file.size > (binary ? 10_000_000 : 50_000)) throw new Error('File limit exceeded. '+handbookLimits+'.');
  const passages = extension === 'pdf' ? await readPdf(file) : extension === 'docx' ? await readWord(file) : handbookPassages(await file.text(), file.name);
  if (!passages.length) throw new Error('This document has no readable text.');
  return passages;
}
