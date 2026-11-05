const generic = new Set('what which their there these those would should could about staff school principal teacher teachers needs suggest under available have that this they with from into each more when than will team'.split(' '));
function terms(text) {
  return new Set((text.toLowerCase().match(/[a-z0-9]{3,}/g) || []).filter(word => !generic.has(word)));
}

export function handbookPassages(text, title) {
  const prefix = crypto.randomUUID();
  const parts = text.split(/\r?\n\s*\r?\n/).flatMap(paragraph => paragraph.match(/[\s\S]{1,1500}/g) || []);
  return parts.map(part => part.trim()).filter(Boolean).map((part, index) => ({
    id: prefix + '-' + index, title, source: title, page: index + 1, kind: 'Uploaded document', text: part, tags: []
  }));
}

export function matchingPassages(passages, query) {
  const wanted = terms(query);
  return passages.map(passage => {
    const words = terms(passage.text);
    const score = [...wanted].filter(word => words.has(word)).length;
    return { passage, score };
  }).filter(match => match.score > 0).sort((a,b) => b.score - a.score)
    .slice(0, 5).map(match => match.passage);
}
