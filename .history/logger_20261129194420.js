const axios = require('axios');

async function sendLog(level, message, extra = {}) {
  try {
    const payload = {
      stream: 'app_logs',
      logs: [{
        timestamp: new Date().toISOString(),
        level,
        message,
        service: 'proyecto-parcial-2',
        ...extra,
      }],
    };

    await axios.post(
      process.env.OO_LOGS_URL || 'http://openobserve:5080/api/default/_json',
      payload,
      {
        headers: {
          Authorization: process.env.OTEL_AUTH || 'Basic YWRtaW5AcGFyY2lhbDIuY29tOkFkbWluMTIzIQ==',
          'Content-Type': 'application/json',
        },
        timeout: 3000,
      }
    );
  } catch (err) {
    // No rompe la app si OpenObserve no responde
  }
}

module.exports = { sendLog };
