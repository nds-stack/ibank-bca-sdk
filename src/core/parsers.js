// ============================================
// iBank BCA SDK - HTML Parsers (Balance & Mutation)
// ============================================

/**
 * Outlet Mapper - untuk identifikasi QRIS/EDC (Dinamis)
 */
export class OutletMapper {
  constructor() {
    this.patterns = [];
  }
  
  /**
   * Tambah outlet pattern
   * @param {string} type - 'QRIS' atau 'EDC'
   * @param {string} outlet - Nama outlet
   * @param {string} mid - Merchant ID asli (9 digit)
   * @param {RegExp|string} [pattern] - Pattern regex (auto-generated jika tidak ada)
   */
  add(type, outlet, mid, pattern = null) {
    const regex = pattern || new RegExp(`MID\\s*:\\s*885${mid}.*?${this._escapeRegex(outlet)}`, 'i');
    
    this.patterns.push({
      type,
      outlet,
      mid,
      pattern: typeof regex === 'string' ? new RegExp(regex, 'i') : regex
    });
    
    return this;
  }
  
  /**
   * Tambah multiple outlets sekaligus
   * @param {Array} outlets - [{ type, outlet, mid, pattern? }]
   */
  addAll(outlets) {
    for (const o of outlets) {
      this.add(o.type, o.outlet, o.mid, o.pattern);
    }
    return this;
  }
  
  /**
   * Identifikasi sumber dari deskripsi transaksi
   */
  identify(description) {
    for (const outlet of this.patterns) {
      if (outlet.pattern.test(description)) {
        return {
          sourceType: outlet.type,
          outlet: outlet.outlet,
          mid: outlet.mid
        };
      }
    }
    return { sourceType: 'TRANSFER', outlet: null, mid: null };
  }
  
  /**
   * Clear all patterns
   */
  clear() {
    this.patterns = [];
  }
  
  _escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}

// Default mapper (kosong - tidak ada deteksi outlet)
let defaultMapper = new OutletMapper();

/**
 * Set outlet mapper global
 */
export function setOutletMapper(mapper) {
  defaultMapper = mapper;
}

/**
 * Get outlet mapper
 */
export function getOutletMapper() {
  return defaultMapper;
}

/**
 * Identifikasi sumber transaksi (gunakan mapper global)
 */
function identifySource(description) {
  return defaultMapper.identify(description);
}

/**
 * Ekstrak gross dan fee dari transaksi QRIS/EDC
 */
function extractQRISDetails(description, nettAmount) {
  const qrMatch = description.match(/QR\s*:\s*([\d,\.]+)/i);
  const gross = qrMatch ? parseFloat(qrMatch[1].replace(/,/g, '')) : 0;
  
  const ddrMatch = description.match(/DDR\s*:\s*([\d,\.]+)/i);
  let fee = ddrMatch ? parseFloat(ddrMatch[1].replace(/,/g, '')) : 0;
  
  if (fee === 0 && gross > 0) {
    fee = gross - nettAmount;
  }
  
  return {
    gross,
    fee,
    nett: nettAmount,
    feeRate: gross > 0 ? (fee / gross) : 0
  };
}

/**
 * Parse saldo dari halaman Informasi Saldo
 * @param {string} html
 * @returns {Array}
 */
export function parseBalance(html) {
  const accounts = [];
  
  const accountMatch = html.match(/<b>(\d+)<\/td>/);
  const balanceMatch = html.match(/<b>([\d,\.]+)<\/td>/);
  
  if (accountMatch || balanceMatch) {
    accounts.push({
      accountNumber: accountMatch ? accountMatch[1] : '',
      currency: html.includes('<b>IDR</td>') ? 'IDR' : '',
      balance: balanceMatch ? parseFloat(balanceMatch[1].replace(/,/g, '')) : 0,
      balanceFormatted: balanceMatch ? balanceMatch[1] : '0'
    });
  }
  
  return accounts;
}

/**
 * Parse mutasi dari halaman Mutasi Rekening
 * @param {string} html
 * @returns {Object}
 */
export function parseMutation(html) {
  const result = {
    accountInfo: {},
    summary: { beginningBalance: 0, totalCredit: 0, totalDebit: 0, endingBalance: 0 },
    transactions: []
  };
  
  // Parse account info
  const nameMatch = html.match(/<td[^>]*>NAMA<\/td>\s*<td[^>]*>:<\/td>\s*<td[^>]*>([^<]+)<\/td>/i);
  const accountMatch = html.match(/<td[^>]*>NO\.\s*REK\.<\/td>\s*<td[^>]*>:<\/td>\s*<td[^>]*>(\d+)<\/td>/i);
  const periodMatch = html.match(/<td[^>]*>PERIODE<\/td>\s*<td[^>]*>:<\/td>\s*<td[^>]*>([^<]+)<\/td>/i);
  
  if (nameMatch) result.accountInfo.name = nameMatch[1].trim();
  if (accountMatch) result.accountInfo.accountNumber = accountMatch[1].trim();
  if (periodMatch) result.accountInfo.period = periodMatch[1].trim();
  
  // Parse summary
  const saldoAwal = html.match(/<td[^>]*>SALDO AWAL<\/td>\s*<td[^>]*>:<\/td>\s*<td[^>]*>([\d,\.]+)<\/td>/i);
  const mutasiKredit = html.match(/<td[^>]*>MUTASI KREDIT<\/td>\s*<td[^>]*>:<\/td>\s*<td[^>]*>([\d,\.]+)<\/td>/i);
  const mutasiDebet = html.match(/<td[^>]*>MUTASI DEBET<\/td>\s*<td[^>]*>:<\/td>\s*<td[^>]*>([\d,\.]+)<\/td>/i);
  const saldoAkhir = html.match(/<td[^>]*>SALDO AKHIR<\/td>\s*<td[^>]*>:<\/td>\s*<td[^>]*>([\d,\.]+)<\/td>/i);
  
  if (saldoAwal) result.summary.beginningBalance = parseFloat(saldoAwal[1].replace(/,/g, ''));
  if (mutasiKredit) result.summary.totalCredit = parseFloat(mutasiKredit[1].replace(/,/g, ''));
  if (mutasiDebet) result.summary.totalDebit = parseFloat(mutasiDebet[1].replace(/,/g, ''));
  if (saldoAkhir) result.summary.endingBalance = parseFloat(saldoAkhir[1].replace(/,/g, ''));
  
  // Parse transactions - support single & double quotes, tanpa </tr>
  const rowPattern = /<tr bgcolor=['"][^'"]*['"]><td valign=['"]top['"]>(PEND|\d{2}\/\d{2}\/\d{4})<\/td><td>([\s\S]*?)<td valign=['"]top['"]>(CR|DB)<\/td>/gi;
  
  const matches = [...html.matchAll(rowPattern)];
  
  for (const match of matches) {
    const dateStr = match[1];
    const descRaw = match[2];
    const type = match[3];
    
    const amountMatch = descRaw.match(/([\d,\.]+)\s*$/);
    if (!amountMatch) continue;
    
    const amount = parseFloat(amountMatch[1].replace(/,/g, ''));
    
    let description = descRaw
      .replace(amountMatch[0], '')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    
    const source = identifySource(description);
    
    const transaction = {
      date: dateStr,
      description,
      type,
      amount,
      credit: type === 'CR' ? amount : 0,
      debit: type === 'DB' ? amount : 0,
      sourceType: source.sourceType,
      outlet: source.outlet,
      mid: source.mid
    };
    
    if (source.sourceType === 'QRIS' || source.sourceType === 'EDC') {
      const details = extractQRISDetails(description, amount);
      transaction.gross = details.gross;
      transaction.fee = details.fee;
      transaction.feeRate = details.feeRate;
    }
    
    result.transactions.push(transaction);
  }
  
  return result;
}

export default { parseBalance, parseMutation, OutletMapper, setOutletMapper, getOutletMapper };