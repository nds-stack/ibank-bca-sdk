// ============================================
// Contoh Penggunaan Dasar
// ============================================

import { IBank } from '@nds-stack/ibank-bca-sdk';

const ibank = new IBank();

// Login
const login = await ibank.login('USERID1234', '123456');

if (login.success) {
  // Cek saldo
  const balance = await ibank.getBalance();
  console.log(`Saldo: Rp ${balance.account.balanceFormatted}`);
  
  // Cek mutasi 7 hari
  const end = new Date();
  const start = new Date();
  start.setDate(start.getDate() - 7);
  
  const mutations = await ibank.getMutations(start, end);
  console.log(`Transaksi: ${mutations.transactions.length} items`);
  
  // Logout
  await ibank.logout();
}