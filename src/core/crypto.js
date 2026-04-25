// ============================================
// iBank BCA SDK - RSA Encryption untuk PIN
// Runtime Agnostic (Bun, Node.js 18+, Deno, Browser)
// ============================================

/** BCA Public Key untuk enkripsi PIN */
export const BCA_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA1F3Tb5ME9iY7HwrNiOUM
dTDZJRs65HY+XHNJJYrI/165H9NigorOOLVrC/YV7QLyssXbZ9lUDzo4KZAZhQcS
NekK2dfV3Gwg7X4XT3Nbs18I+YqTUqhFiedPTf7sefT3nkqvV5FE3XeY6A/l0rOk
50DtRnI68fqhf50pQgy9L9DAViYvVno2B8MZyb/U0vA0PX29ruMntmGJeU9SQg7k
PjBpGScFn3CFkWn509R0iVYaNvhjvJhcGMSTldd2GQUwdh7IMTMGdKn4NliFy7oL
RnE3LiGoMVnPbwnw67EWcr+e3UMKkNk91kgiPk/vvb6UEGtFRCoE4g6kql014tvN
dwIDAQAB
-----END PUBLIC KEY-----`;

/**
 * Enkripsi PIN dengan RSA PKCS#1 v1.5
 * @param {string} pin - 6 digit PIN
 * @returns {string} Encrypted PIN (base64)
 */
export function encryptPin(pin) {
  const now = new Date();
  const timestamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
    String(now.getSeconds()).padStart(2, '0')
  ].join('');
  
  const plaintext = pin + timestamp;
  
  // Gunakan crypto built-in
  const crypto = require('crypto');
  
  const encrypted = crypto.publicEncrypt(
    {
      key: BCA_PUBLIC_KEY,
      padding: crypto.constants.RSA_PKCS1_PADDING
    },
    Buffer.from(plaintext, 'utf8')
  );
  
  return encrypted.toString('base64');
}