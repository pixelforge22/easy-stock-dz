import { describe, expect, it } from 'vitest';
import { dzdToArabicWords, dzdToFrenchWords } from '../src/fiscal/tafqit.js';

describe('Tafqit DZD Amount in Words', () => {
  it('formats Arabic and French amounts including centimes', () => {
    const ar = dzdToArabicWords(12500.5);
    const fr = dzdToFrenchWords(12500.5);

    expect(ar).toContain('اثنا عشر ألف');
    expect(ar).toContain('دينار جزائري');
    expect(ar).toContain('خمسون سنتيم');

    expect(fr).toContain('Douze mille cinq cents dinars algériens');
    expect(fr).toContain('cinquante centimes');
  });

  it('handles zero cleanly', () => {
    expect(dzdToArabicWords(0)).toBe('صفر دينار جزائري');
    expect(dzdToFrenchWords(0)).toBe('Zéro dinar algérien');
  });
});
