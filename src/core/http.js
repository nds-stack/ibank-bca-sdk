// ============================================
// iBank BCA SDK - HTTP Client + CookieJar (with Debug)
// Runtime Agnostic (Bun, Node.js 18+, Deno, Browser)
// ============================================

/**
 * Cookie Jar sederhana
 */
export class CookieJar {
  constructor() {
    this.cookies = new Map();
  }
  
  set(name, value) {
    this.cookies.set(name, value);
  }
  
  get(name) {
    return this.cookies.get(name);
  }
  
  setFromResponse(setCookieArray) {
    if (!setCookieArray || setCookieArray.length === 0) return;
    
    for (const cookieStr of setCookieArray) {
      const match = cookieStr.match(/^([^=]+)=([^;]+)/);
      if (match) {
        this.set(match[1].trim(), match[2].trim());
      }
    }
  }
  
  toString() {
    return Array.from(this.cookies.entries())
      .map(([name, value]) => `${name}=${value}`)
      .join('; ');
  }
  
  toJSON() {
    return Object.fromEntries(this.cookies);
  }
  
  fromJSON(json) {
    if (!json) return;
    this.cookies = new Map(Object.entries(json));
  }
  
  clear() {
    this.cookies.clear();
  }
  
  get size() {
    return this.cookies.size;
  }
  
  entries() {
    return this.cookies.entries();
  }
}

/**
 * Default headers - browser-like
 */
export const DEFAULT_HEADERS = {
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
  'Accept-Language': 'id-ID,id;q=0.6',
  'Cache-Control': 'no-cache',
  'Connection': 'keep-alive',
  'Content-Type': 'application/x-www-form-urlencoded',
  'Origin': 'https://m.klikbca.com',
  'Pragma': 'no-cache',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'same-origin',
  'Sec-Fetch-User': '?1',
  'Sec-GPC': '1',
  'Upgrade-Insecure-Requests': '1',
  'User-Agent': 'Mozilla/5.0 (iPhone17,2; CPU iPhone OS 18_3_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Resorts/4.5.2',
  'sec-ch-ua': '"Brave";v="147", "Not.A/Brand";v="8", "Chromium";v="147"',
  'sec-ch-ua-mobile': '?0',
  'sec-ch-ua-platform': '"Windows"'
};

/**
 * HTTP Request helper
 * @param {CookieJar} cookieJar
 * @param {string} url
 * @param {Object} options
 * @returns {Promise<{status: number, headers: Object, body: string}>}
 */
export async function httpRequest(cookieJar, url, options = {}) {
  // Gunakan new Headers() agar TIDAK di-override runtime
  const headers = new Headers(DEFAULT_HEADERS);
  
  // Tambahkan custom headers
  if (options.headers) {
    for (const [key, value] of Object.entries(options.headers)) {
      headers.set(key, value);
    }
  }
  
  // Tambahkan cookies
  if (cookieJar && cookieJar.size > 0) {
    headers.set('Cookie', cookieJar.toString());
  }
  
  const fetchOptions = {
    method: options.method || 'GET',
    headers,
    redirect: 'manual',
    signal: AbortSignal.timeout(15000)
  };
  
  if (options.body !== undefined && options.method !== 'GET') {
    fetchOptions.body = options.body;
  }
  
  // ============================================
  // DEBUG LOG
  // ============================================
  // const method = fetchOptions.method;
  // const urlShort = url.replace(/^https?:\/\/[^\/]+/, '');
  // console.log(`\n📡 ${method} ${urlShort}`);
  // console.log(`   Cookies: ${cookieJar?.size || 0} items`);
  // if (fetchOptions.body) {
  //   console.log(`   Body: ${String(fetchOptions.body).substring(0, 100)}...`);
  // }
  
  const startTime = Date.now();
  
  try {
    const response = await fetch(url, fetchOptions);
    const elapsed = Date.now() - startTime;
    
    // console.log(`   ⏱️  Response: ${response.status} (${elapsed}ms)`);
    // console.log(`   Content-Type: ${response.headers.get('content-type')}`);
    // console.log(`   Location: ${response.headers.get('location') || 'none'}`);
    
    // Update cookies
    if (cookieJar) {
      const setCookie = response.headers.getSetCookie?.() || [];
      if (setCookie.length > 0) {
        // console.log(`   Set-Cookie: ${setCookie.length} items`);
        cookieJar.setFromResponse(setCookie);
      }
    }
    
    const text = await response.text();
    // console.log(`   Body: ${text.length} chars`);
    // console.log(`   Preview: ${text.substring(0, 150).replace(/\n/g, ' ')}`);
    
    return {
      status: response.status,
      headers: Object.fromEntries(response.headers.entries()),
      body: text
    };
    
  } catch (error) {
    const elapsed = Date.now() - startTime;
    console.error(`   ❌ Error (${elapsed}ms): ${error.message}`);
    
    if (error.name === 'TimeoutError') {
      console.error('   ⚠️ REQUEST TIMEOUT - Server tidak merespons!');
    }
    
    throw error;
  }
}