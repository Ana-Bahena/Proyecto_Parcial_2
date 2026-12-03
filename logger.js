const fetch = require('node-fetch');

async function sendLog(level, message, extra = {}) {
  const url = process.env.OO_LOGS_URL || 'http://openobserve:5080/api/default/app/_json';
  const auth = process.env.OTEL_AUTH || 'Basic YWRtaW5AcGFyY2lhbDIuY29tOkFkbWluMTIzIQ==';

  try {
    //const res = await fetch(url, {
    await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': auth,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([{
        timestamp: new Date().toISOString(),
        level,
        message,
        ...extra,
      }]),
    });
    } catch (err) {
    console.error('Error enviando log:', err.message);
  }

  /*
    if (!res.ok) {
      console.error('Error enviando log:', res.status, await res.text());
    }
  } catch (err) {
    console.error('Error enviando log:', err.message);
  }
    */
}

module.exports = { sendLog };