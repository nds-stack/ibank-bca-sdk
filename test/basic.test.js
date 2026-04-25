// ============================================
// iBank BCA SDK - Basic Test (With Session Persistence)
// ============================================

import { IBank, OutletMapper, setOutletMapper } from '../index.js';
import { readFile, writeFile, mkdir, unlink } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import dotenv from 'dotenv';

const __dirname = dirname(fileURLToPath(import.meta.url));

// ============================================
// ENVIRONMENT CONFIG
// ============================================
dotenv.config({ path: join(__dirname, '../../.env') });

const CONFIG = {
  userId: process.env.BCA_USERID || 'ABCDEF1234',
  pin: process.env.BCA_PIN || '111111'
};

// ============================================
// OUTLET CONFIG (Opsional - untuk deteksi QRIS/EDC)
//
// Ini aku gunakan untuk mendeteksi pencairan / settle
// dari merchant bca (Qris dan EDC), jadi saat cek mutasi
// kita bisa mengetahui ada pencairan dari merchant bca,
// kebetulan saya menggunakan merchant bca untuk Qris dan EDC
// ============================================
const OUTLETS = [
  { type: 'QRIS', outlet: 'Nama Outlet ke 1', mid: '001234567' },
  { type: 'QRIS', outlet: 'Nama Outlet ke 2', mid: '002345678' },
  { type: 'EDC', outlet: 'Nama Outlet ke 3', mid: '00323456789' }
];

const SESSION_FILE = join(__dirname, 'session.json');

// ============================================
// HELPERS
// ============================================
function formatCurrency(amount) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0
  }).format(amount);
}

async function saveSessionToFile(session) {
  await mkdir(dirname(SESSION_FILE), { recursive: true });
  await writeFile(SESSION_FILE, JSON.stringify(session, null, 2));
  console.log(`💾 Session saved to: ${SESSION_FILE}`);
}

async function loadSessionFromFile() {
  if (!existsSync(SESSION_FILE)) {
    return null;
  }
  
  const data = await readFile(SESSION_FILE, 'utf-8');
  const session = JSON.parse(data);
  
  const savedAt = new Date(session.savedAt);
  
  // Skip invalid date
  if (isNaN(savedAt.getTime())) {
    console.log('   ⚠️ Invalid session date, need fresh login');
    return null;
  }
  
  const elapsed = Date.now() - savedAt.getTime();
  const elapsedMinutes = Math.floor(elapsed / 60000);
  
  console.log(`   📋 Session saved ${elapsedMinutes} min ago`);
  
  // Cek expiry (4.5 menit - lebih aman)
  if (elapsed > 4.5 * 60 * 1000) {
    console.log('   ⚠️ Session expired, need fresh login');
    return null;
  }
  
  return session;
}

// ============================================
// MAIN TEST
// ============================================
async function test() {
  console.log('\n' + '='.repeat(60));
  console.log('  iBank BCA SDK - Test (Session Persistence)');
  console.log('='.repeat(60) + '\n');
  
  // Setup outlet mapper untuk deteksi QRIS/EDC
  const mapper = new OutletMapper();
  mapper.addAll(OUTLETS);
  setOutletMapper(mapper);
  console.log('✅ Outlet mapper configured\n');
  
  const ibank = new IBank();
  let restored = false;
  
  try {
    // ============================================
    // STEP 1: Coba Restore Session
    // ============================================
    console.log('🔍 STEP 1: Check Saved Session');
    
    const savedSession = await loadSessionFromFile();
    
    if (savedSession) {
      ibank.restoreSession(savedSession);
      
      // Test session valid dengan cek saldo cepat
      try {
        const quickBalance = await ibank.getBalance();
        
        if (quickBalance.success) {
          restored = true;
          console.log(`   ✅ Session restored! Balance: ${formatCurrency(quickBalance.account.balance)}\n`);
        } else {
          console.log('   ⚠️ Session invalid, need fresh login\n');
          ibank.cookieJar.clear();
        }
      } catch (e) {
        console.log('   ⚠️ Session error, need fresh login\n');
        ibank.cookieJar.clear();
      }
    } else {
      console.log('   📭 No saved session found\n');
    }
    
    // ============================================
    // STEP 2: Login (jika perlu)
    // ============================================
    if (!restored) {
      console.log('🔐 STEP 2: Fresh Login');
      console.log(`   User ID: ${CONFIG.userId}\n`);
      
      const loginResult = await ibank.login(CONFIG.userId, CONFIG.pin);
      
      if (!loginResult.success) {
        console.error('❌ Login failed:', loginResult.error);
        
        // Hapus session file yang invalid
        if (existsSync(SESSION_FILE)) {
          await unlink(SESSION_FILE);
          console.log('   🗑️ Invalid session file deleted');
        }
        return;
      }
      
      console.log('✅ Login successful!\n');
    }
    
    // ============================================
    // STEP 3: Cek Saldo
    // ============================================
    console.log('💰 STEP 3: Check Balance');
    
    const balanceResult = await ibank.getBalance();
    
    if (!balanceResult.success) {
      console.error('❌ Balance failed:', balanceResult.error);
      await saveAndClose(ibank);
      return;
    }
    
    const { account } = balanceResult;
    console.log(`   Account: ${account.accountNumber}`);
    console.log(`   Balance: ${formatCurrency(account.balance)}\n`);
    
    // ============================================
    // STEP 4: Cek Mutasi (7 hari terakhir)
    // ============================================
    console.log('📊 STEP 4: Check Mutations');
    
    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - 7);
    
    console.log(`   Period: ${start.toLocaleDateString('id-ID')} - ${end.toLocaleDateString('id-ID')}\n`);
    
    const mutationResult = await ibank.getMutations(start, end);
    
    if (!mutationResult.success) {
      console.error('❌ Mutation failed:', mutationResult.error);
      await saveAndClose(ibank);
      return;
    }
    
    const { summary, transactions } = mutationResult;
    
    // Filter QRIS/EDC transactions
    const qrisTransactions = transactions.filter(t => t.sourceType === 'QRIS');
    const edcTransactions = transactions.filter(t => t.sourceType === 'EDC');
    
    console.log('   Summary:');
    console.log(`      Saldo Awal   : ${formatCurrency(summary.beginningBalance)}`);
    console.log(`      Mutasi Kredit: ${formatCurrency(summary.totalCredit)}`);
    console.log(`      Mutasi Debet : ${formatCurrency(summary.totalDebit)}`);
    console.log(`      Saldo Akhir  : ${formatCurrency(summary.endingBalance)}`);
    console.log(`      Transactions : ${transactions.length} items`);
    console.log(`      QRIS         : ${qrisTransactions.length} items`);
    console.log(`      EDC          : ${edcTransactions.length} items\n`);
    
    // Tampilkan 5 transaksi terakhir
    if (transactions.length > 0) {
      console.log('   Recent transactions:');
      transactions.slice(-5).reverse().forEach((t, i) => {
        const symbol = t.type === 'CR' ? '➕' : '➖';
        const label = t.sourceType !== 'TRANSFER' ? ` [${t.sourceType}: ${t.outlet}]` : '';
        console.log(`      ${i + 1}. ${t.date} ${symbol} ${formatCurrency(t.amount)}${label}`);
      });
      console.log('');
    }
    
    // Tampilkan QRIS/EDC detail
    if (qrisTransactions.length > 0) {
      console.log('   QRIS Transactions:');
      qrisTransactions.forEach((t, i) => {
        const feeInfo = t.fee ? ` (Fee: ${formatCurrency(t.fee)})` : '';
        console.log(`      ${i + 1}. ${t.outlet} - ${formatCurrency(t.gross || t.amount)}${feeInfo}`);
      });
      console.log('');
    }
    
    // ============================================
    // STEP 5: Save Session (TANPA LOGOUT)
    // ============================================
    await saveAndClose(ibank);
    
  } catch (error) {
    console.error('\n❌ Error:', error.message);
    await saveAndClose(ibank);
  }
}

async function saveAndClose(ibank) {
  // Simpan session
  console.log('💾 STEP 5: Save Session');
  const session = ibank.saveSession();
  await saveSessionToFile(session);
  console.log(`   Cookies: ${Object.keys(session.cookies).length} items`);
  console.log(`   Session valid until: ${new Date(Date.now() + 4.5 * 60 * 1000).toLocaleTimeString('id-ID')}\n`);
  
  // JANGAN LOGOUT - biarkan session tetap hidup
  console.log('👋 Session closed (without logout)');
  console.log('   Next run can restore this session.\n');
  
  console.log('='.repeat(60));
  console.log('  ✅ Test Complete!');
  console.log('='.repeat(60) + '\n');
}

// ============================================
// RUN
// ============================================
test().catch(console.error);