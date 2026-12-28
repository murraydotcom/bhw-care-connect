function createStytchClient(environment = process.env, fetchImpl = (...args) => fetch(...args)) {
  const projectId = environment.STYTCH_PROJECT_ID;
  const secret = environment.STYTCH_SECRET;
  if (!projectId || !secret) return null;
  const live = environment.STYTCH_ENV === 'live' || /-live-/.test(projectId) || /-live-/.test(secret);
  const base = live ? 'https://api.stytch.com/v1' : 'https://test.stytch.com/v1';
  const authorization = 'Basic ' + Buffer.from(projectId + ':' + secret).toString('base64');
  return async (path, payload) => {
    const response = await fetchImpl(base + path, {
      method: 'POST',
      headers: { Authorization: authorization, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    });
    return { ok: response.ok, status: response.status, data: await response.json().catch(() => ({})) };
  };
}

function hasVerifiedEmail(user, email, methodId) {
  return (Array.isArray(user?.emails) ? user.emails : []).filter(item =>
    item?.verified === true &&
    String(item.email || '').trim().toLowerCase() === email &&
    (!methodId || item.email_id === methodId)
  ).length === 1;
}

module.exports = { createStytchClient, hasVerifiedEmail };
