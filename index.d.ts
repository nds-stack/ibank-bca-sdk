// ============================================
// Type definitions for @nds-stack/ibank-bca-sdk
// ============================================

// ============================================
// Outlet Mapper
// ============================================

export class OutletMapper {
  constructor();
  
  /** Tambah outlet pattern */
  add(type: 'QRIS' | 'EDC', outlet: string, mid: string, pattern?: RegExp | string): OutletMapper;
  
  /** Tambah multiple outlets sekaligus */
  addAll(outlets: Array<{
    type: 'QRIS' | 'EDC';
    outlet: string;
    mid: string;
    pattern?: RegExp | string;
  }>): OutletMapper;
  
  /** Identifikasi sumber dari deskripsi transaksi */
  identify(description: string): {
    sourceType: 'QRIS' | 'EDC' | 'TRANSFER';
    outlet: string | null;
    mid: string | null;
  };
  
  /** Clear all patterns */
  clear(): void;
}

/** Set outlet mapper global */
export function setOutletMapper(mapper: OutletMapper): void;

/** Get outlet mapper */
export function getOutletMapper(): OutletMapper;

// ============================================
// Main API
// ============================================

export class IBank {
  constructor(options?: {
    outlets?: Array<{
      type: 'QRIS' | 'EDC';
      outlet: string;
      mid: string;
      pattern?: RegExp | string;
    }>;
  });
  
  login(userId: string, pin: string): Promise<LoginResult>;
  getBalance(): Promise<BalanceResult>;
  getMutations(startDate: Date, endDate: Date): Promise<MutationResult>;
  logout(): Promise<{ success: boolean }>;
  
  /** Tutup session tanpa logout (cookies tetap valid) */
  closeSession(): Promise<{ success: boolean }>;
  
  /** Simpan session ke object */
  saveSession(): SessionData;
  
  /** Restore session dari object */
  restoreSession(session: SessionData): boolean;
  
  cookieJar: CookieJar;
  isLoggedIn: boolean;
}

// ============================================
// Cookie Jar
// ============================================

export class CookieJar {
  set(name: string, value: string): void;
  get(name: string): string | undefined;
  setFromResponse(setCookieArray: string[]): void;
  toString(): string;
  toJSON(): Record<string, string>;
  fromJSON(json: Record<string, string>): void;
  clear(): void;
  entries(): IterableIterator<[string, string]>;
  readonly size: number;
}

// ============================================
// Session
// ============================================

export interface SessionData {
  cookies: Record<string, string>;
  isLoggedIn: boolean;
  savedAt?: string;
}

// ============================================
// Results
// ============================================

export interface LoginResult {
  success: boolean;
  error?: string;
  code?: string;
  message?: string;
  viaCookies?: boolean;
}

export interface BalanceResult {
  success: boolean;
  error?: string;
  code?: string;
  message?: string;
  account?: {
    accountNumber: string;
    currency: string;
    balance: number;
    balanceFormatted: string;
  };
}

export interface MutationResult {
  success: boolean;
  error?: string;
  html?: string;
  accountInfo?: {
    name: string;
    accountNumber: string;
    period: string;
  };
  summary?: {
    beginningBalance: number;
    totalCredit: number;
    totalDebit: number;
    endingBalance: number;
  };
  transactions?: Transaction[];
}

export interface Transaction {
  date: string;
  description: string;
  type: 'CR' | 'DB';
  amount: number;
  credit: number;
  debit: number;
  sourceType: 'QRIS' | 'EDC' | 'TRANSFER';
  outlet: string | null;
  mid: string | null;
  gross?: number;
  fee?: number;
  feeRate?: number;
}

// ============================================
// Crypto
// ============================================

export function encryptPin(pin: string): string;
export const BCA_PUBLIC_KEY: string;

// ============================================
// Parsers
// ============================================

export function parseBalance(html: string): Array<{
  accountNumber: string;
  currency: string;
  balance: number;
  balanceFormatted: string;
}>;

export function parseMutation(html: string): {
  accountInfo: Record<string, string>;
  summary: {
    beginningBalance: number;
    totalCredit: number;
    totalDebit: number;
    endingBalance: number;
  };
  transactions: Transaction[];
};

// ============================================
// HTTP
// ============================================

export function httpRequest(
  cookieJar: CookieJar,
  url: string,
  options?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  }
): Promise<{
  status: number;
  headers: Record<string, string>;
  body: string;
}>;

export const DEFAULT_HEADERS: Record<string, string>;