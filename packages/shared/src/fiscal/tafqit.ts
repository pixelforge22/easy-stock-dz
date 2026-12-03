const AR_ONES = [
  '',
  'واحد',
  'اثنان',
  'ثلاثة',
  'أربعة',
  'خمسة',
  'ستة',
  'سبعة',
  'ثمانية',
  'تسعة',
  'عشرة',
  'أحد عشر',
  'اثنا عشر',
  'ثلاثة عشر',
  'أربعة عشر',
  'خمسة عشر',
  'ستة عشر',
  'سبعة عشر',
  'ثمانية عشر',
  'تسعة عشر',
];

const AR_TENS = [
  '',
  'عشرة',
  'عشرون',
  'ثلاثون',
  'أربعون',
  'خمسون',
  'ستون',
  'سبعون',
  'ثمانون',
  'تسعون',
];

const AR_HUNDREDS = [
  '',
  'مائة',
  'مائتان',
  'ثلاثمائة',
  'أربعمائة',
  'خمسمائة',
  'ستمائة',
  'سبعمائة',
  'ثمانمائة',
  'تسعمائة',
];

function convertBelowThousandAr(n: number): string {
  if (n === 0) return '';
  const parts: string[] = [];
  const hundreds = Math.floor(n / 100);
  const rem = n % 100;

  if (hundreds > 0) {
    parts.push(AR_HUNDREDS[hundreds]);
  }

  if (rem > 0) {
    if (rem < 20) {
      parts.push(AR_ONES[rem]);
    } else {
      const ones = rem % 10;
      const tens = Math.floor(rem / 10);
      if (ones > 0) {
        parts.push(`${AR_ONES[ones]} و${AR_TENS[tens]}`);
      } else {
        parts.push(AR_TENS[tens]);
      }
    }
  }

  return parts.join(' و');
}

export function numberToArabicWords(num: number): string {
  const n = Math.floor(Math.abs(num));
  if (n === 0) return 'صفر';

  const scales: Array<{ value: number; singular: string; dual: string; plural: string }> = [
    { value: 1_000_000_000, singular: 'مليار', dual: 'ملياران', plural: 'ملايير' },
    { value: 1_000_000, singular: 'مليون', dual: 'مليونان', plural: 'ملايين' },
    { value: 1_000, singular: 'ألف', dual: 'ألفان', plural: 'آلاف' },
  ];

  const parts: string[] = [];
  let rem = n;

  for (const scale of scales) {
    const chunk = Math.floor(rem / scale.value);
    rem %= scale.value;
    if (chunk === 0) continue;

    if (chunk === 1) {
      parts.push(scale.singular);
    } else if (chunk === 2) {
      parts.push(scale.dual);
    } else if (chunk >= 3 && chunk <= 10) {
      parts.push(`${convertBelowThousandAr(chunk)} ${scale.plural}`);
    } else {
      parts.push(`${convertBelowThousandAr(chunk)} ${scale.singular}`);
    }
  }

  if (rem > 0) {
    parts.push(convertBelowThousandAr(rem));
  }

  return parts.join(' و');
}

const FR_ONES = [
  'zéro',
  'un',
  'deux',
  'trois',
  'quatre',
  'cinq',
  'six',
  'sept',
  'huit',
  'neuf',
  'dix',
  'onze',
  'douze',
  'treize',
  'quatorze',
  'quinze',
  'seize',
  'dix-sept',
  'dix-huit',
  'dix-neuf',
];

const FR_TENS = [
  '',
  'dix',
  'vingt',
  'trente',
  'quarante',
  'cinquante',
  'soixante',
  'soixante',
  'quatre-vingt',
  'quatre-vingt',
];

function convertBelowHundredFr(n: number): string {
  if (n < 20) return FR_ONES[n];
  const tens = Math.floor(n / 10);
  const ones = n % 10;

  if (tens === 7 || tens === 9) {
    const base = FR_TENS[tens];
    const sub = 10 + ones;
    if (tens === 7 && ones === 1) return `${base} et onze`;
    return `${base}-${FR_ONES[sub]}`;
  }

  if (tens === 8) {
    if (ones === 0) return 'quatre-vingts';
    return `quatre-vingt-${FR_ONES[ones]}`;
  }

  if (ones === 0) return FR_TENS[tens];
  if (ones === 1) return `${FR_TENS[tens]} et un`;
  return `${FR_TENS[tens]}-${FR_ONES[ones]}`;
}

function convertBelowThousandFr(n: number): string {
  if (n === 0) return '';
  const hundreds = Math.floor(n / 100);
  const rem = n % 100;
  const parts: string[] = [];

  if (hundreds === 1) {
    parts.push('cent');
  } else if (hundreds > 1) {
    parts.push(rem === 0 ? `${FR_ONES[hundreds]} cents` : `${FR_ONES[hundreds]} cent`);
  }

  if (rem > 0) {
    parts.push(convertBelowHundredFr(rem));
  }

  return parts.join(' ');
}

export function numberToFrenchWords(num: number): string {
  const n = Math.floor(Math.abs(num));
  if (n === 0) return 'zéro';

  const parts: string[] = [];
  let rem = n;

  const billions = Math.floor(rem / 1_000_000_000);
  rem %= 1_000_000_000;
  if (billions > 0) {
    parts.push(
      billions === 1 ? 'un milliard' : `${convertBelowThousandFr(billions)} milliards`,
    );
  }

  const millions = Math.floor(rem / 1_000_000);
  rem %= 1_000_000;
  if (millions > 0) {
    parts.push(
      millions === 1 ? 'un million' : `${convertBelowThousandFr(millions)} millions`,
    );
  }

  const thousands = Math.floor(rem / 1_000);
  rem %= 1_000;
  if (thousands > 0) {
    parts.push(thousands === 1 ? 'mille' : `${convertBelowThousandFr(thousands)} mille`);
  }

  if (rem > 0) {
    parts.push(convertBelowThousandFr(rem));
  }

  return parts.join(' ').trim();
}

export function dzdToArabicWords(amountDzd: number): string {
  const totalCentimes = Math.round(Math.abs(amountDzd) * 100);
  const dinars = Math.floor(totalCentimes / 100);
  const centimes = totalCentimes % 100;

  const dinarLabel = dinars === 1 ? 'دينار جزائري' : dinars >= 3 && dinars <= 10 ? 'دنانير جزائرية' : 'دينار جزائري';
  let result = `${numberToArabicWords(dinars)} ${dinarLabel}`;

  if (centimes > 0) {
    const centimeLabel = centimes >= 3 && centimes <= 10 ? 'سنتيمات' : 'سنتيم';
    result += ` و${numberToArabicWords(centimes)} ${centimeLabel}`;
  }

  return result;
}

export function dzdToFrenchWords(amountDzd: number): string {
  const totalCentimes = Math.round(Math.abs(amountDzd) * 100);
  const dinars = Math.floor(totalCentimes / 100);
  const centimes = totalCentimes % 100;

  const dinarUnit = dinars <= 1 ? 'dinar algérien' : 'dinars algériens';
  let result = `${numberToFrenchWords(dinars)} ${dinarUnit}`;

  if (centimes > 0) {
    const centimeUnit = centimes === 1 ? 'centime' : 'centimes';
    result += ` et ${numberToFrenchWords(centimes)} ${centimeUnit}`;
  }

  return result.charAt(0).toUpperCase() + result.slice(1);
}
