const FIELD_ALIASES = {
  date: [
    'date',
    'transaction date',
    'transaction_date',
    'value date',
    'value_date',
    'tran date',
    'tran_date',
    'txn date',
    'txn_date', 'posting date', 'posted date', 'booking date', 'book date', 'effective date'
  ],
  description: [
    'description',
    'narration',
    'remarks',
    'details',
    'transaction details',
    'transaction_details',
    'particulars',
    'notes',
    'note', 'memo', 'payee', 'merchant', 'transaction description'
  ],
  debit: [
    'debit',
    'withdrawal',
    'withdraw',
    'dr',
    'debit amount',
    'withdrawal (debit)',
    'withdrawal amount (inr)', 'withdrawal amount', 'money out', 'paid out', 'amount debited'
  ],
  credit: [
    'credit',
    'deposit',
    'cr',
    'credit amount',
    'deposit (credit)',
    'deposit amount (inr)', 'deposit amount', 'money in', 'paid in', 'amount credited'
  ],
  amount: [
    'amount',
    'transaction amount',
    'txn amount',
    'value',
    'net amount', 'amount (inr)'
  ],
  balance: [
    'balance',
    'closing balance',
    'available balance',
    'balance (inr)'
  ],
  currency: ['currency', 'currency code', 'transaction currency'],
  type: [
    'transaction type',
    'transaction_type',
    'type',
    'dr/cr',
    'debit/credit'
  ],
  category: [
    'category',
    'expense category',
    'expense_category'
  ],
  payment_mode: [
    'payment mode',
    'payment_mode',
    'payment method',
    'mode'
  ],
  location: [
    'location',
    'city',
    'merchant location'
  ]
};

function normalizeHeader(str) {
  return String(str || '')
    .trim()
    .toLowerCase()
    .replace(/^\uFEFF/, '')
    .replace(/[_\-]+/g, ' ')
    .replace(/\s+/g, ' ');
}

function parseCSV(text, delimiter) {
  text = text.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        cell += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === delimiter && !inQuotes) {
      row.push(cell.trim());
      cell = '';
    } else if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && next === '\n') {
        i += 1;
      }
      row.push(cell.trim());
      cell = '';
      if (row.some((v) => String(v).trim() !== '')) {
        rows.push(row);
      }
      row = [];
    } else {
      cell += char;
    }
  }

  if (inQuotes) throw new Error('CSV contains an unclosed quoted field.');

  if (cell !== '' || row.length > 0) {
    row.push(cell.trim());
    if (row.some((v) => String(v).trim() !== '')) {
      rows.push(row);
    }
  }

  return rows;
}

function cleanAmount(value, decimalMark = '.') {
  const input = String(value ?? '').trim();
  if (!input) return 0;
  const plain = input.replace(/(?:\u20b9|\bINR\b|\s)/gi, '')
    .replace(/^\((.+)\)$/, '-$1').replace(/^([\d.,]+)-$/, '-$1');
  const format = decimalMark === ','
    ? /^[+-]?(?:(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d+)?|,\d+)$/
    : /^[+-]?(?:(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d+)?|\.\d+)$/;
  if (!format.test(plain)) return NaN;
  const normalized = decimalMark === ',' ? plain.replace(/\./g, '').replace(',', '.') : plain.replace(/,/g, '');
  if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(normalized)) return NaN;
  return Number(normalized);
}

function parseFlexibleDate(value, dateOrder = 'auto') {
  const input = String(value ?? '').trim();
  let year, month, day;
  const yearFirst = /^(\d{4})[./-](\d{1,2})[./-](\d{1,2})(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.exec(input);
  const dayFirst = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})$/.exec(input);
  const named = /^(\d{1,2})[\s/-]([a-zA-Z]{3})[\s/-](\d{4})$/.exec(input);
  if (yearFirst) {
    [, year, month, day] = yearFirst;
  } else if (dayFirst) {
    [, day, month, year] = dayFirst;
    if (dateOrder === 'auto' && Number(day) !== Number(month) &&
        [day, month].every((part) => Number(part) >= 1 && Number(part) <= 12)) {
      throw new Error('This statement has ambiguous dates. Choose Day / month / year or Month / day / year before importing.');
    }
    if (dateOrder === 'mdy' || (dateOrder === 'auto' && Number(month) > 12 && Number(day) <= 12)) {
      [day, month] = [month, day];
    }
  } else if (named) {
    let abbreviation;
    [, day, abbreviation, year] = named;
    month = String(['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(abbreviation.toLowerCase()) + 1);
  } else {
    return '';
  }
  if (year.length === 2) year = '20' + year;
  const iso = year + '-' + month.padStart(2, '0') + '-' + day.padStart(2, '0');
  const parsed = new Date(iso + 'T00:00:00Z');
  return Number(year) > 0 && Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === iso
    ? iso : '';
}

function inferCategoryFromDescription(desc, txnType) {
  if (!desc) return txnType === 'Income' ? 'Salary' : 'Other';
  const text = desc.toLowerCase();

  if (txnType === 'Income') {
    if (text.includes('salary') || text.includes('payroll') || text.includes('wage')) return 'Salary';
    if (text.includes('dividend') || text.includes('interest') || text.includes('fd interest')) return 'Investment';
    if (text.includes('refund') || text.includes('cashback')) return 'Refund';
    return 'Income';
  }

  if (text.includes('swiggy') || text.includes('zomato') || text.includes('mcdonald') || text.includes('cafe') || text.includes('restaurant') || text.includes('starbucks') || text.includes('dine')) return 'Food';
  if (text.includes('uber') || text.includes('ola') || text.includes('metro') || text.includes('fuel') || text.includes('petrol') || text.includes('irctc') || text.includes('rail') || text.includes('flight')) return 'Travel';
  if (text.includes('blinkit') || text.includes('zepto') || text.includes('grocery') || text.includes('dmart') || text.includes('instamart') || text.includes('bigbasket') || text.includes('supermarket')) return 'Groceries';
  if (text.includes('netflix') || text.includes('prime') || text.includes('hotstar') || text.includes('spotify') || text.includes('cinema') || text.includes('movie') || text.includes('theatre') || text.includes('game')) return 'Entertainment';
  if (text.includes('bescom') || text.includes('electricity') || text.includes('water') || text.includes('wifi') || text.includes('broadband') || text.includes('airtel') || text.includes('jio') || text.includes('recharge') || text.includes('bill')) return 'Utilities';
  if (text.includes('amazon') || text.includes('flipkart') || text.includes('myntra') || text.includes('zara') || text.includes('shopping') || text.includes('mall') || text.includes('h&m')) return 'Shopping';
  if (text.includes('hospital') || text.includes('pharmacy') || text.includes('apollo') || text.includes('medical') || text.includes('clinic') || text.includes('doctor')) return 'Health';
  if (text.includes('rent') || text.includes('maintenance')) return 'Housing';

  return 'Other';
}

function columnMapping(headers) {
  const normalized = headers.map(normalizeHeader);
  return Object.fromEntries(Object.entries(FIELD_ALIASES).map(([field, aliases]) =>
    [field, normalized.findIndex((name) => aliases.includes(name))]
  ));
}

function isRecognizedHeader(mapping) {
  return mapping.date >= 0 && [mapping.amount, mapping.debit, mapping.credit].some((index) => index >= 0);
}

export function inspectStatement(csvText, { delimiter, headerRow } = {}) {
  const candidates = delimiter ? [delimiter] : [',', ';', '\t', '|'];
  let best;
  for (const separator of candidates) {
    try {
      const table = parseCSV(csvText, separator);
      const recognized = table.slice(0, 50).findIndex((row) => isRecognizedHeader(columnMapping(row)));
      const index = headerRow ?? Math.max(recognized, 0);
      const headers = table[index] ?? [];
      const matching = table.slice(index + 1, index + 11).filter((row) => row.length === headers.length).length;
      const score = (isRecognizedHeader(columnMapping(headers)) ? 100 : 0) +
        (headers.length > 1 ? 10 + matching : 0);
      if (!best || score > best.score) {
        best = { score, table, headers, headerRow: index, delimiter: separator, mapping: columnMapping(headers) };
      }
    } catch (error) {
      if (delimiter) throw error;
    }
  }
  if (!best) throw new Error('CSV contains an unclosed quoted field.');
  return best;
}

export function parseStatement(csvText, options = {}) {
  const inspected = inspectStatement(csvText, options);
  const table = inspected.table.slice(inspected.headerRow);
  if (table.length < 2) {
    throw new Error('CSV must contain a header row and at least one transaction row.');
  }

  const rawHeaders = inspected.headers;
  const mapping = { ...inspected.mapping, ...options.mapping };
  const fields = Object.keys(FIELD_ALIASES).filter((field) => !['balance', 'currency'].includes(field));
  const selected = fields.map((field) => mapping[field]).filter((index) => index !== -1);
  if (selected.some((index) => !Number.isInteger(index) || index < 0 || index >= rawHeaders.length) ||
      new Set(selected).size !== selected.length) {
    throw new Error('Choose a different CSV column for each imported field.');
  }
  if (selected.includes(mapping.balance) || selected.includes(mapping.currency)) {
    throw new Error('Balance and currency columns cannot be imported as transaction fields.');
  }

  // Validation: Must have a date column
  if (mapping.date === -1) {
    throw new Error('Could not detect a Date column (e.g., "Date", "Transaction Date", "Value Date").');
  }

  // Must have either (Debit/Credit) OR (Amount)
  const hasDualCols = mapping.debit !== -1 || mapping.credit !== -1;
  const hasSingleAmount = mapping.amount !== -1;

  if (!hasDualCols && !hasSingleAmount) {
    throw new Error('Could not find transaction amount columns (need either "Debit" & "Credit" or "Amount").');
  }

  const validTxns = [];
  const readAmount = (value) => cleanAmount(value, options.decimalMark);
  const signedAmounts = hasSingleAmount && table.slice(1).some((row) => readAmount(row[mapping.amount]) < 0);
  let skipped = 0;

  for (let i = 1; i < table.length; i += 1) {
    const row = table[i];
    const getVal = (idx) => (idx >= 0 && idx < row.length ? String(row[idx] || '').trim() : '');
    const currency = getVal(mapping.currency).toUpperCase();
    if (row.length > rawHeaders.length || (currency && currency !== 'INR' && currency !== '\u20b9')) {
      skipped += 1;
      continue;
    }

    const rawDate = getVal(mapping.date);
    const isoDate = parseFlexibleDate(rawDate, options.dateOrder);
    if (!isoDate) {
      skipped += 1;
      continue;
    }

    const desc = getVal(mapping.description) || 'Bank Transaction';
    let txnType = '';
    let txnAmount = 0;

    if (hasDualCols) {
      const debit = Math.abs(readAmount(getVal(mapping.debit)));
      const credit = Math.abs(readAmount(getVal(mapping.credit)));
      if (!Number.isFinite(debit) || !Number.isFinite(credit) || (debit > 0 && credit > 0)) {
        skipped += 1;
        continue;
      }
      txnType = debit ? 'Expense' : credit ? 'Income' : '';
      txnAmount = debit || credit;
    }

    if (!txnAmount && hasSingleAmount) {
      const original = getVal(mapping.amount);
      const amount = readAmount(original.replace(/\s*(?:CR|DR)$/i, ''));
      const rawType = (getVal(mapping.type) || original.match(/(?:CR|DR)$/i)?.[0] || '').toLowerCase();
      if (/^(c|cr|credit|income|deposit|in)$/.test(rawType)) {
        txnType = 'Income';
      } else if (/^(d|dr|debit|expense|withdrawal|out)$/.test(rawType)) {
        txnType = 'Expense';
      } else if (!rawType && Number.isFinite(amount)) {
        if (options.amountConvention === 'debit-positive') txnType = amount > 0 ? 'Expense' : 'Income';
        else if (options.amountConvention === 'credit-positive') txnType = amount > 0 ? 'Income' : 'Expense';
        else if (amount < 0) txnType = 'Expense';
        else if (signedAmounts || original.startsWith('+') || /salary|payroll|credited/i.test(desc)) txnType = 'Income';
      }
      txnAmount = txnType ? Math.abs(amount) : 0;
    }

    if (!Number.isFinite(txnAmount) || txnAmount <= 0) {
      skipped += 1;
      continue;
    }

    const explicitCategory = getVal(mapping.category);
    const category = explicitCategory || inferCategoryFromDescription(desc, txnType);
    const paymentMode = getVal(mapping.payment_mode) || 'Bank';
    const location = getVal(mapping.location) || 'Online';

    validTxns.push({
      date: isoDate,
      transaction_type: txnType,
      category,
      amount: txnAmount,
      payment_mode: paymentMode,
      location,
      notes: desc
    });
  }

  if (validTxns.length === 0) {
    throw new Error(`Found ${table.length - 1} rows, but no valid transactions could be parsed. Check column formats.`);
  }

  const detectedColumns = {
    date: rawHeaders[mapping.date] || 'Not found',
    amount: hasDualCols
      ? `Debit: ${rawHeaders[mapping.debit] || '—'}, Credit: ${rawHeaders[mapping.credit] || '—'}`
      : rawHeaders[mapping.amount],
    description: mapping.description >= 0 ? rawHeaders[mapping.description] : 'Defaulted',
    balanceIgnored: mapping.balance >= 0 ? rawHeaders[mapping.balance] : null
  };
  return { transactions: validTxns, skipped, detectedColumns };
}
