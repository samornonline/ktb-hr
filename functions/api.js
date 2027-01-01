// Cloudflare Pages Function: /api -> Google Apps Script JSON RPC
export async function onRequest(context) {
  const { request, env } = context;

  if (request.method !== "POST") {
    return new Response(JSON.stringify({ success: false, message: "Method Not Allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Allow": "POST" }
    });
  }

  if (!env.GAS_WEB_APP_URL || !env.API_SHARED_SECRET) {
    return new Response(JSON.stringify({ success: false, message: "Cloudflare ยังไม่ได้ตั้งค่า GAS_WEB_APP_URL หรือ API_SHARED_SECRET" }), {
      status: 500,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
    });
  }

  let incoming;
  try {
    incoming = await request.json();
  } catch (_error) {
    return new Response(JSON.stringify({ success: false, message: "รูปแบบคำขอไม่ถูกต้อง" }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
    });
  }

  if (!incoming || typeof incoming.action !== "string" || !Array.isArray(incoming.args)) {
    return new Response(JSON.stringify({ success: false, message: "ข้อมูลคำขอไม่ครบถ้วน" }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
    });
  }

  try {
    const upstream = await fetch(env.GAS_WEB_APP_URL, {
      method: "POST",
      redirect: "follow",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        apiKey: env.API_SHARED_SECRET,
        action: incoming.action,
        args: incoming.args
      })
    });

    const body = await upstream.text();
    return new Response(body, {
      status: upstream.ok ? 200 : upstream.status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store, no-cache, must-revalidate",
        "Pragma": "no-cache",
        "X-Content-Type-Options": "nosniff"
      }
    });
  } catch (error) {
    return new Response(JSON.stringify({ success: false, message: "เชื่อมต่อ Google Apps Script ไม่สำเร็จ: " + String(error.message || error) }), {
      status: 502,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
    });
  }
}
