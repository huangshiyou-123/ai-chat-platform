/**
 * SMS service.
 * In DEVELOPMENT, just logs the code to console.
 * In PRODUCTION, replace with Aliyun/Tencent SMS API.
 */
export async function sendSms(phone, code) {
  if (process.env.NODE_ENV === 'production') {
    // TODO: Integrate Aliyun SMS API
    // const res = await fetch('https://dysmsapi.aliyuncs.com/...');
    // return res.json();
    console.log(`[SMS PROD] Sending code ${code} to ${phone}`);
  } else {
    console.log(`\n========================================`);
    console.log(`📱 SMS to ${phone}: Your verification code is ${code}`);
    console.log(`========================================\n`);
  }
  return { ok: true };
}

/**
 * Generate a random 6-digit verification code.
 */
export function generateCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}
