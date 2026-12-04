/**
 * A small list of offensive words that chat hides as ***. It is a first line of defence for the
 * store rules on user content (with report, block, host delete and host mute), not a full filter.
 * Words are matched whole, ignoring case, Arabic diacritics and the different alef/ya/ta marbuta forms.
 */
const EN = [
  'fuck', 'fucking', 'fucker', 'motherfucker', 'shit', 'bullshit', 'bitch', 'bastard', 'asshole', 'dick', 'pussy',
  'cunt', 'whore', 'slut', 'fag', 'faggot', 'nigger', 'nigga', 'retard', 'wanker', 'twat', 'prick',
];
const AR = [
  'خرا', 'خره', 'زق', 'منيك', 'منيوك', 'شرموط', 'شرموطه', 'شرموطة', 'عرص', 'معرص', 'قحبه', 'قحبة',
  'كس', 'كسم', 'كسمك', 'زب', 'طيز', 'متناك', 'نيك', 'ينيك', 'خول',
];

function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/[ً-ْـ]/g, '') // Arabic diacritics and tatweel
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');
}

// Animal names (كلب, حمار…) are left out on purpose: they are game answers too.
const words = new Set([...EN, ...AR].map(norm));

/** The text with offensive words replaced by ***. A leading ال / يا / و on a word is ignored. */
export function cleanText(text: string): string {
  return text.replace(/[\p{L}\p{M}']+/gu, (w) => {
    const n = norm(w);
    return words.has(n) || words.has(n.replace(/^(ال|يا|و)(?=..)/, '')) ? '***' : w;
  });
}
