// ============================================
// iBank BCA SDK - Main API Class
// ============================================

import { CookieJar, httpRequest } from './core/http.js';
import { encryptPin } from './core/crypto.js';
import { parseBalance, parseMutation, OutletMapper, setOutletMapper } from './core/parsers.js';

export class IBank {
  /**
   * @param {Object} options
   * @param {Array} [options.outlets] - Daftar outlet untuk deteksi QRIS/EDC
   */
  constructor(options = {}) {
    this.cookieJar = new CookieJar();
    this.isLoggedIn = false;
    
    // Setup outlet mapper jika disediakan
    if (options.outlets && options.outlets.length > 0) {
      const mapper = new OutletMapper();
      mapper.addAll(options.outlets);
      setOutletMapper(mapper);
    }
  }
  
  /**
   * Login ke iBank BCA
   * @param {string} userId - User ID (8 huruf + 4 angka)
   * @param {string} pin - 6 digit PIN
   * @returns {Promise<{success: boolean, error?: string, viaCookies?: boolean}>}
   */
  async login(userId, pin) {
    // 1. GET login page untuk dapat cookies awal
    await httpRequest(this.cookieJar, 'https://m.klikbca.com/login.jsp');
    
    // 2. Enkripsi PIN
    const encryptedPin = encryptPin(pin);
    
    // 3. POST login
    const loginBody = new URLSearchParams({
      'value(actions)': 'login',
      'value(user_id)': userId,
      'value(pswd)': encryptedPin,
      'value(Submit)': 'LOGIN',
      'value(mobile)': 'true',
      'mobile': 'true'
    }).toString();
    
    const result = await httpRequest(this.cookieJar,
      'https://m.klikbca.com/authentication.do', {
      method: 'POST',
      headers: { 'Referer': 'https://m.klikbca.com/login.jsp' },
      body: loginBody
    });
    
    if (result.body.includes('MENU UTAMA')) {
      this.isLoggedIn = true;
      return { success: true };
    }
    
    return { success: false, error: this._detectError(result.body) };
  }
  
  /**
   * Cek saldo
   * @returns {Promise<{success: boolean, error?: string, account?: Object}>}
   */
  async getBalance() {
    this._checkLogin();
    
    // Step 1: Akses menu informasi rekening
    await httpRequest(this.cookieJar,
      'https://m.klikbca.com/menu.do?value(actions)=acctinfo', {
      method: 'POST',
      headers: { 'Referer': 'https://m.klikbca.com/authentication.do' }
    });
    
    // Step 2: Cek saldo
    const result = await httpRequest(this.cookieJar,
      'https://m.klikbca.com/balanceinquiry.do', {
      method: 'POST',
      headers: { 'Referer': 'https://m.klikbca.com/menu.do?value(actions)=acctinfo' }
    });
    
    const accounts = parseBalance(result.body);
    
    if (accounts.length === 0) {
      return { success: false, error: 'No accounts found' };
    }
    
    return { success: true, account: accounts[0] };
  }
  
  /**
   * Cek mutasi
   * @param {Date} startDate
   * @param {Date} endDate
   * @returns {Promise<{success: boolean, error?: string, transactions?: Array, summary?: Object}>}
   */
  async getMutations(startDate, endDate) {
    this._checkLogin();
    
    const formData = new URLSearchParams({
      'value(r1)': '1',
      'value(D1)': '0',
      'value(startDt)': String(startDate.getDate()).padStart(2, '0'),
      'value(startMt)': String(startDate.getMonth() + 1).padStart(2, '0'),
      'value(startYr)': startDate.getFullYear(),
      'value(endDt)': String(endDate.getDate()).padStart(2, '0'),
      'value(endMt)': String(endDate.getMonth() + 1).padStart(2, '0'),
      'value(endYr)': endDate.getFullYear()
    }).toString();
    
    const result = await httpRequest(this.cookieJar,
      'https://m.klikbca.com/accountstmt.do?value(actions)=acctstmtview', {
      method: 'POST',
      headers: { 'Referer': 'https://m.klikbca.com/accountstmt.do?value(actions)=acct_stmt' },
      body: formData
    });
    
    if (result.body.includes('login.jsp')) {
      return { success: false, error: 'Session expired' };
    }
    
    return { 
      success: true, 
      html: result.body,
      ...parseMutation(result.body) 
    };
  }
  
  /**
   * Logout - Hapus session di server
   * @returns {Promise<{success: boolean}>}
   */
  async logout() {
    await httpRequest(this.cookieJar,
      'https://m.klikbca.com/authentication.do?value(actions)=logout', {
      method: 'POST',
      headers: { 'Referer': 'https://m.klikbca.com/' }
    });
    this.isLoggedIn = false;
    this.cookieJar.clear();
    return { success: true };
  }
  
  /**
   * Close session tanpa logout (session tetap valid)
   * @returns {Promise<{success: boolean}>}
   */
  async closeSession() {
    this.isLoggedIn = false;
    this.cookieJar.clear();
    return { success: true };
  }
  
  /**
   * Simpan session ke object (untuk disimpan ke file/DB)
   * @returns {Object} Session data
   */
  saveSession() {
    return {
      cookies: this.cookieJar.toJSON(),
      isLoggedIn: this.isLoggedIn,
      savedAt: new Date().toISOString()
    };
  }
  
  /**
   * Restore session dari object
   * @param {Object} session - Data dari saveSession()
   * @returns {boolean} Berhasil/tidak
   */
  restoreSession(session) {
    if (!session?.cookies) return false;
    
    this.cookieJar.fromJSON(session.cookies);
    this.isLoggedIn = session.isLoggedIn ?? true;
    return true;
  }
  
  // ============================================
  // Private Methods
  // ============================================
  
  _checkLogin() {
    if (!this.isLoggedIn) {
      throw new Error('Not logged in. Call login() first.');
    }
  }
  
  _detectError(html) {
    if (html.includes('salah') || html.includes('wrong')) {
      return 'INVALID_CREDENTIALS';
    }
    if (html.includes('5 menit')) {
      return 'ALREADY_LOGGED_IN';
    }
    if (html.includes('blokir') || html.includes('locked')) {
      return 'ACCOUNT_LOCKED';
    }
    return 'UNKNOWN_ERROR';
  }
}