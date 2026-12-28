import stytchClient from './_shared/stytch-client.cjs';

const { createStytchClient, hasVerifiedEmail } = stytchClient;
const reviewPath = '/patient/intake-sign-in-review';
const previewHost = /^deploy-preview-\d+--bhw-care-connect\.netlify\.app$/;
const purpose = 'mybhw-intake-contact-review';
const pendingCookie = '__Host-mybhw-review-challenge';
const verifiedCookie = '__Host-mybhw-review-contact';
const fiveMinutes = 300;
const fifteenMinutes = 900;
const intakeOrigin = 'https://bhw-mybhw-intake-test-871579374343.us-east4.run.app';
const handoffPath = reviewPath+'/bridge.js';
const handoffPurpose = 'mybhw-intake-contact-handoff';
const validNonce = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const emailPattern = /^[^\s@]+@bhwmedical\.org$/;
const readEmail = value => String(value || '').trim().toLowerCase();
const escape = value => String(value || '').replace(/[&<>'"]/g, char =>
  ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', "'":'&#39;', '"':'&quot;' })[char]);
const headers = {
  'Cache-Control': 'private, no-store',
  'Content-Type': 'text/html; charset=utf-8',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  'Referrer-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
};

function form(action, content, label, secondary = false) {
  return `<form method="post" action="${reviewPath}"><input type="hidden" name="action" value="${action}">
    ${content}<button type="submit"${secondary ? ' class="secondary"' : ''}>${label}</button></form>`;
}

function page(title, content = '', { status = 200, cookies = [], error = '' } = {}) {
  const responseHeaders = new Headers(headers);
  for (const cookie of cookies) responseHeaders.append('Set-Cookie', cookie);
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)} | myBHW</title>
  <link rel="stylesheet" href="/patient/styles.css"><style>
  body{margin:0;background:#f4ede4;color:#253732}main{max-width:38rem;margin:clamp(1rem,5vw,4rem) auto;padding:1rem}
  .reviewCard{padding:clamp(1.15rem,4vw,2rem);background:#fff;border:1px solid #d8cfc0;border-radius:1rem}
  h1{line-height:1.16;margin:.5rem 0 1rem}p{line-height:1.55;margin:.8rem 0}.brandline{font-weight:750;color:#315854}
  .note{font-size:.9rem;color:#4b5854}button{font:inherit;background:#315854;color:white;border:0;border-radius:.4rem;padding:.65rem .9rem;margin:.65rem 0;cursor:pointer}
  button.secondary{background:#efebe2;color:#283f3b}label{font-weight:650;display:block;margin-top:.75rem}
  input:not([type=hidden]){width:100%;display:block;margin:.3rem 0 .35rem}a{color:#315854;font-weight:700}.error{border-left:4px solid #965039;padding:.65rem;background:#f9e8df}
  </style></head><body><main><div class="reviewCard"><p class="brandline">myBHW · Private sign-in review</p>
  <h1>${escape(title)}</h1>${error ? `<p class="error" role="alert">${escape(error)}</p>` : ''}${content}
  <p class="note">This review is for staff. The public new-patient intake is closed.</p></div></main></body></html>`,
  { status, headers: responseHeaders });
}

const start = (email, options) => page('Sign in to myBHW',
  '<p>We’ll email you a one-time code. Enter it to verify your email address.</p>' +
  form('send', `<label for="review-email">Email address</label><input id="review-email" name="email" type="email"
  value="${escape(email)}" autocomplete="email" readonly required>`, 'Email me a code'),
  options);

const challenge = (email, options) => page('Check your email',
  `<p>Enter the six-digit code sent to <strong>${escape(email)}</strong>. It expires in five minutes.</p>` +
  form('verify','<label for="review-code">Verification code</label><input id="review-code" name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required>', 'Verify email') +
  form('restart', '', 'Start over', true), options);

const complete = (email, options) => page('Your email is verified',
  `<p>You’ve confirmed <strong>${escape(email)}</strong>. Continue to the full intake with the fake patient.</p>
  <button id="continue-intake" type="button">Continue to the full intake</button>
  <p id="intake-handoff-status" role="status"></p><script src="${handoffPath}" defer></script>` +
  form('sign-out','','End this review',true),
  options);

const handoffBrowser = `
const intakeOrigin = ${JSON.stringify(intakeOrigin)};
const status = document.getElementById('intake-handoff-status');
const continueButton = document.getElementById('continue-intake');
let popup;
continueButton.addEventListener('click', () => {
  if (popup && !popup.closed) { popup.focus(); return; }
  popup = window.open(intakeOrigin + '/patient/intake/contact/start', '_blank');
  status.textContent = popup ? 'Opening the private intake…' : 'Allow the intake window to open, then try again.';
});
window.addEventListener('message', async event => {
  if (event.origin !== intakeOrigin || event.source !== popup ||
      event.data?.type !== 'mybhw-contact-ready' || !/^[a-f0-9]{64}$/.test(event.data.nonce || '')) return;
  const nonce = event.data.nonce;
  try {
    const result = await fetch(${JSON.stringify(reviewPath)}, {
      method: 'POST',
      body: new URLSearchParams({action:'handoff',nonce}),
      cache: 'no-store',
    });
    const response = await result.json();
    if (!result.ok || typeof response.proof !== 'string') throw new Error('Review session expired');
    popup.postMessage({type:'mybhw-contact-proof',nonce,proof:response.proof},intakeOrigin);
    status.textContent = 'Your verified email was passed to the private intake.';
  } catch {
    status.textContent = 'Refresh this review. If prompted, verify your email again, then reopen the intake.';
  }
});
`;

function json(body,status = 200) {
  return Response.json(body,{status,headers:{...headers,'Content-Type':'application/json'}});
}

function cookie(name, value, age) {
  return `${name}=${encodeURIComponent(value)}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${age}`;
}

function readCookie(request, name) {
  const entry = request.headers.get('cookie')?.split(';').map(part=>part.trim())
    .find(part=>part.startsWith(name+'='));
  try { return decodeURIComponent(entry?.slice(name.length+1) || '').slice(0,2048); }
  catch { return ''; }
}

function validSession(data, email) {
  return data?.session?.custom_claims?.mybhw_flow === purpose && hasVerifiedEmail(data.user,email);
}

async function readForm(request) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/x-www-form-urlencoded' ||
      Number(request.headers.get('content-length')) > 2048) return null;
  const body = await request.text();
  return Buffer.byteLength(body) <= 2048 ? new URLSearchParams(body) : null;
}

export function createReviewHandler(environment = process.env, fetchImpl) {
  const email = readEmail(environment.MYBHW_SIGNIN_REVIEW_EMAIL);
  const provider = createStytchClient(environment,fetchImpl);
  return async (request, context) => {
    const url = new URL(request.url);
    if (!previewHost.test(url.hostname) || context?.deploy?.context !== 'deploy-preview') {
      return new Response('Page not found.', { status:404, headers });
    }
    if (!emailPattern.test(email) || !provider) {
      return page('Sign-in review unavailable','<p>The review email and code provider must be configured first.</p>',{status:503});
    }
    if (!context.user?.id || readEmail(context.user.email) !== email) {
      return page('Work-account sign-in required','<p>Open this review with the approved BHW work account.</p>',{status:403});
    }
    if (request.method === 'GET' && url.pathname === handoffPath) {
      return new Response(handoffBrowser,{headers:{...headers,'Content-Type':'text/javascript; charset=utf-8'}});
    }
    const methodId = readCookie(request,pendingCookie);
    const sessionToken = readCookie(request,verifiedCookie);
    try {
      if (request.method === 'GET') {
        if (sessionToken) {
          const result = await provider('/sessions/authenticate',{session_token:sessionToken});
          if (result.ok && validSession(result.data,email)) return complete(email);
          return start(email,{cookies:[cookie(verifiedCookie,'',0)]});
        }
        return methodId ? challenge(email) : start(email);
      }
      if (request.method !== 'POST') return new Response('Method not allowed.', {status:405,headers});
      if (request.headers.get('origin') !== url.origin) return new Response('Open the review to continue.',{status:403,headers});
      const data = await readForm(request);
      switch (data?.get('action')) {
        case 'handoff': {
          const nonce = data.get('nonce');
          if (!sessionToken || !validNonce(nonce)) return json({ok:false},401);
          const review = await provider('/sessions/authenticate',{session_token:sessionToken});
          if (!review.ok || !validSession(review.data,email)) return json({ok:false},401);
          const result = await provider('/sessions/authenticate',{
            session_token:sessionToken,
            session_duration_minutes:5,
            session_custom_claims:{mybhw_flow:purpose,mybhw_intake_handoff:{
              purpose:handoffPurpose, nonce, email, audience:intakeOrigin,
            }},
          });
          if (!result.ok || !validSession(result.data,email) || typeof result.data.session_jwt !== 'string') {
            return json({ok:false},502);
          }
          return json({ok:true,proof:result.data.session_jwt});
        }
        case 'send': {
          if (readEmail(data.get('email')) !== email) return start(email,{status:400,error:'Use your approved work email.'});
          if (methodId) return challenge(email);
          const result = await provider('/otps/email/login_or_create',{email,expiration_minutes:5});
          if (!result.ok || !/^[\w-]{12,160}$/.test(result.data.email_id || '')) {
            return start(email,{status:502,error:'The code could not be sent. Try again shortly.'});
          }
          return challenge(email,{cookies:[cookie(pendingCookie,result.data.email_id,fiveMinutes)]});
        }
        case 'verify': {
          if (!methodId) return start(email,{status:401,error:'Request a new code to continue.'});
          const code = data.get('code') || '';
          if (!/^\d{6}$/.test(code)) return challenge(email,{status:400,error:'Enter the six-digit code.'});
          const result = await provider('/otps/authenticate',{
            method_id:methodId,code,session_duration_minutes:fifteenMinutes/60,session_custom_claims:{mybhw_flow:purpose},
          });
          if (!result.ok || result.data.method_id !== methodId || !result.data.session_token ||
              !validSession(result.data,email) || !hasVerifiedEmail(result.data.user,email,methodId)) {
            return challenge(email,{status:401,error:'That code did not verify. Check the code or start over.'});
          }
          return complete(email,{cookies:[cookie(pendingCookie,'',0),cookie(verifiedCookie,result.data.session_token,fifteenMinutes)]});
        }
        case 'restart':
          return start(email,{cookies:[cookie(pendingCookie,'',0)]});
        case 'sign-out': {
          if (sessionToken) {
            const result = await provider('/sessions/authenticate',{session_token:sessionToken});
            if (result.ok && validSession(result.data,email)) await provider('/sessions/revoke',{session_token:sessionToken});
          }
          return start(email,{cookies:[cookie(pendingCookie,'',0),cookie(verifiedCookie,'',0)]});
        }
        default:
          return new Response('Invalid review action.',{status:400,headers});
      }
    } catch {
      return page('Sign-in review temporarily unavailable',
        '<p>Return to the review and try again.</p>',{status:503});
    }
  };
}

export default createReviewHandler();
export const config = {
  path: ['/patient/intake-sign-in-review','/patient/intake-sign-in-review/','/patient/intake-sign-in-review/bridge.js'],
  rateLimit: { windowLimit: 15, windowSize: 60, aggregateBy: ['ip'], action:'rate_limit' },
};
