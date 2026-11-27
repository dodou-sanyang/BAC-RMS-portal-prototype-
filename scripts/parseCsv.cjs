const fs = require('fs');
const path = require('path');

const csvPath = path.join(__dirname, '../public/assets/aistudio/BAC_Value_Property_Ledger__a10b2467');
const csvContent = fs.readFileSync(csvPath, 'utf8');

function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCurrency(str) {
  if (!str) return 0;
  const cleaned = str.replace(/[^0-9.-]/g, '');
  return parseFloat(cleaned) || 0;
}

const lines = csvContent.split(/\r?\n/).filter(l => l.trim().length > 0);
console.log('Total lines:', lines.length);

const jabangRecords = [];
for (let i = 1; i < lines.length; i++) {
  const cols = parseCSVLine(lines[i]);
  const compoundId = cols[0] || '';
  const particulars = cols[1] || '';
  const careOf = cols[2] || '';
  const tel = cols[3] || '';
  const vr = parseInt(cols[4], 10) || 0;
  const cr = parseInt(cols[5], 10) || 0;
  const elPlot = parseInt(cols[6], 10) || 0;
  const plusCode = cols[7] || '';
  const invoiceDate = cols[8] || '';
  const arrearsDuration = cols[9] || '';
  const arrearsAmount = parseCurrency(cols[10]);
  const amount2026 = parseCurrency(cols[11]);
  let totalAmount = parseCurrency(cols[12]);
  if (!totalAmount && (arrearsAmount || amount2026)) {
    totalAmount = arrearsAmount + amount2026;
  }
  const amountPaid = parseCurrency(cols[13]);
  const paidDate = cols[14] || '';
  const gtrNo = cols[15] || '';
  const rawBalance = cols[16] ? parseCurrency(cols[16]) : Math.max(0, totalAmount - amountPaid);
  const balance = Math.max(0, rawBalance);
  const notes = cols[18] || '';

  // Skip trailing empty/template placeholder rows that have neither ID nor owner/careOf/tel/amounts
  if (!compoundId && !particulars && !careOf && !tel && totalAmount === 0 && amountPaid === 0) {
    continue;
  }

  let status = cols[17] ? cols[17].trim() : '';
  if (!status || status === 'Pending') {
    if (amountPaid >= totalAmount && totalAmount > 0) {
      status = 'Paid';
    } else if (amountPaid > 0 && amountPaid < totalAmount) {
      status = 'Partial';
    } else {
      status = 'Pending';
    }
  }

  jabangRecords.push({
    rowNumber: i + 1,
    compoundId,
    particulars,
    careOf,
    tel,
    vr,
    cr,
    elPlot,
    plusCode,
    invoiceDate,
    arrearsDuration,
    arrearsAmount,
    amount2026,
    totalAmount,
    amountPaid,
    paidDate,
    gtrNo,
    balance,
    status,
    notes
  });
}

console.log('Successfully parsed Jabang records:', jabangRecords.length);

// Generate sample records for other Council wards matching the exact 19-column sheet template
const generateZoneRecords = (prefix, count) => {
  const surnames = ['Jallow', 'Touray', 'Camara', 'Ceesay', 'Sanyang', 'Bah', 'Darboe', 'Njie', 'Barrow', 'Janneh', 'Colley', 'Faye', 'Bojang', 'Manneh', 'Hydara', 'Kanyi', 'Sanusi', 'Badjie'];
  const firstnames = ['Lamin', 'Bakary', 'Fatou', 'Mariama', 'Isatou', 'Alieu', 'Modou', 'Ebrima', 'Amadou', 'Ousman', 'Buba', 'Awa', 'Khadijatou', 'Sainey', 'Sulayman', 'Momodou', 'Kebba'];

  const records = [];
  for (let i = 1; i <= count; i++) {
    const fn = firstnames[i % firstnames.length];
    const sn = surnames[(i * 3) % surnames.length];
    const isCommercial = i % 7 === 0;
    const isEstate = i % 11 === 0;
    const vr = isCommercial ? 0 : 1;
    const cr = isCommercial ? 1 : 0;
    const elPlot = isEstate ? 1 : 0;
    const rate2026 = isCommercial ? 5000 : (isEstate ? 400 : 2000);
    const hasArrears = i % 3 === 0;
    const arrearsAmount = hasArrears ? (i % 2 === 0 ? 2000 : 4000) : 0;
    const arrearsDuration = hasArrears ? (i % 2 === 0 ? '2025' : '2023-2025') : '';
    const totalAmount = arrearsAmount + rate2026;

    let amountPaid = 0;
    let paidDate = '';
    let gtrNo = '';
    let status = 'Pending';
    if (i % 4 === 1) {
      amountPaid = totalAmount;
      paidDate = '02/11/26';
      gtrNo = '0000' + String(53100 + i);
      status = 'Paid';
    } else if (i % 6 === 2) {
      amountPaid = Math.floor(totalAmount / 2);
      paidDate = '05/11/26';
      gtrNo = '0000' + String(53200 + i);
      status = 'Partial';
    }

    const balance = totalAmount - amountPaid;

    records.push({
      rowNumber: i + 1,
      compoundId: `${prefix}${String(i).padStart(4, '0')}`,
      particulars: `${fn} ${sn}`,
      careOf: i % 2 === 0 ? `${firstnames[(i + 4) % firstnames.length]} ${sn}` : '',
      tel: `7${String(100000 + i * 293).slice(0, 6)} / 3${String(200000 + i * 141).slice(0, 6)}`,
      vr,
      cr,
      elPlot,
      plusCode: `97${(i % 5) + 2}W+${String.fromCharCode(65 + (i % 26))}${i % 10}${String.fromCharCode(70 + (i % 20))}`,
      invoiceDate: '15/05/26',
      arrearsDuration,
      arrearsAmount,
      amount2026: rate2026,
      totalAmount,
      amountPaid,
      paidDate,
      gtrNo,
      balance,
      status,
      notes: ''
    });
  }
  return records;
};

const fullData = {
  zones: {
    'Jabang': jabangRecords,
    'Brusubi': generateZoneRecords('BR', 45),
    'Kerr Serign': generateZoneRecords('KS', 38),
    'Bijilo': generateZoneRecords('BJ', 35),
    'Sukuta': generateZoneRecords('SK', 42)
  },
  settings: {
    residentialRate: 2000,
    commercialRate: 5000,
    estatePlotRate: 400,
    fiscalYear: '2026',
    councilName: 'Brikama Area Council',
    councilDivision: 'West Coast Region, Republic of The Gambia',
    councilAddress: 'Council Headquarters, Brikama Town, West Coast Region, The Gambia',
    councilPhone: '+220 448 4801 / +220 448 4802',
    councilEmail: 'rates-revenue@bac.gov.gm',
    gtrSequencePrefix: '0000',
    currentGtrCounter: 53265,
    demandNoteDueDate: '30th June 2026',
    bankAccounts: [
      { bank: 'Trust Bank Ltd (The Gambia)', accountName: 'Brikama Area Council - Revenue Collection', accountNo: '110-384729-01' },
      { bank: 'EcoBank Gambia Ltd', accountName: 'BAC Local Tax & Rates Account', accountNo: '0040-192837-44' },
      { bank: 'Agib Bank Ltd', accountName: 'Brikama Area Council General Revenue', accountNo: '201-994821-09' }
    ],
    mobileMoney: [
      { provider: 'QMoney', code: 'BAC-RATES (Dial *323#)', ref: 'Use Compound ID' },
      { provider: 'Africell Money', code: 'Merchant ID: 88921 (Dial *777#)', ref: 'Use Compound ID' }
    ]
  }
};

fs.mkdirSync(path.join(__dirname, '../src/data'), { recursive: true });
fs.writeFileSync(path.join(__dirname, '../src/data/seedData.json'), JSON.stringify(fullData, null, 2));
console.log('Saved src/data/seedData.json successfully.');
