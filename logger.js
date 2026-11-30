const fetch = require('node-fetch'); // o usa axios si prefieres

async function sendLog(level, message, extra = {}) {
  const url = process.env.OO_LOGS_URL || 'http://openobserve:5080/api/default/_json';
  const auth = process.env.OTEL_AUTH || 'Basic YWRtaW5AcGFyY2lhbDIuY29tOkFkbWluMTIzIQ==';

  try {
    await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': auth,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        stream: 'app',
        logs: [{
          timestamp: new Date().toISOString(),
          level,
          message,
          ...extra,
        }],
      }),
    });
  } catch (err) {
    console.error('Error enviando log:', err.message);
  }
}

module.exports = { sendLog };