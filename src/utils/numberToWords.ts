/**
 * Converts a numeric Gambian Dalasi amount into formal capitalized words
 * e.g., 2000 -> "Two Thousand Gambian Dalasi Only (GMD)"
 */
export function numberToWordsGambian(amount: number): string {
  const safeAmount = Number(amount);
  const num = Number.isFinite(safeAmount) ? Math.floor(safeAmount) : 0;
  if (num <= 0) {
    return 'Zero Gambian Dalasi Only';
  }

  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen'
  ];

  const tens = [
    '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'
  ];

  function convertGroup(n: number): string {
    let str = '';
    if (n >= 100) {
      str += ones[Math.floor(n / 100)] + ' Hundred ';
      n %= 100;
    }
    if (n >= 20) {
      str += tens[Math.floor(n / 10)] + (n % 10 > 0 ? '-' + ones[n % 10] : '') + ' ';
    } else if (n > 0) {
      str += ones[n] + ' ';
    }
    return str;
  }

  let result = '';

  // Millions
  const millions = Math.floor(num / 1000000);
  if (millions > 0) {
    result += convertGroup(millions) + 'Million ';
  }

  // Thousands
  const thousands = Math.floor((num % 1000000) / 1000);
  if (thousands > 0) {
    result += convertGroup(thousands) + 'Thousand ';
  }

  // Remainder
  const remainder = num % 1000;
  if (remainder > 0) {
    result += convertGroup(remainder);
  }

  return result.trim() + ' Gambian Dalasi Only (GMD)';
}

export function formatGMD(amount: number): string {
  const safeAmount = Number(amount);
  return 'GMD ' + (Number.isFinite(safeAmount) ? safeAmount : 0).toLocaleString('en-US');
}
