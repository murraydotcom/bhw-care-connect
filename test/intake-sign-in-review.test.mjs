import assert from 'node:assert/strict';
import test from 'node:test';
import { createReviewHandler } from '../netlify/functions/intake-sign-in-review.mjs';

const email = 'review-user@bhwmedical.org';
const env = { MYBHW_SIGNIN_REVIEW_EMAIL:email, STYTCH_PROJECT_ID:'project-test-fixture', STYTCH_SECRET:'secret-test-fixture' };
const origin = 'https://deploy-preview-100--bhw-care-connect.netlify.app';
const path = '/patient/intake-sign-in-review';
const context = { deploy:{ context:'deploy-preview' }, user:{ id:'reviewer', email } };
const method = 'email-test-demo-method';
const token = 'test-private-session';
const code = '123456';
const identity = { user:{emails:[{email,email_id:method,verified:true}]},
  session:{custom_claims:{mybhw_flow:'mybhw-intake-contact-review'}},
};

function get(url = origin+path, cookie) {
  return new Request(url,{headers:cookie ? {cookie} : undefined});
}

function post(fields,{cookie,site=origin} = {}) {
  return new Request(origin+path,{method:'POST',headers:{origin:site,...(cookie ? {cookie} : {})},body:new URLSearchParams(fields)});
}

const cookiePair = (response, prefix) => response.headers.getSetCookie().find(value=>value.startsWith(prefix))?.split(';')[0];

test('production and other users cannot reach the review or send a code', async () => {
  const app = createReviewHandler(env,async()=>{throw new Error('Unexpected provider call');});
  assert.equal((await app(get('https://mybhw.com'+path),context)).status,404);
  assert.equal((await app(get(),{...context,deploy:{context:'production'}})).status,404);
  assert.equal((await app(get(),{deploy:context.deploy})).status,403);
  assert.equal((await app(post({action:'send',email}),{...context,user:{id:'other',email:'other@bhwmedical.org'}})).status,403);
  assert.equal((await app(post({action:'send',email:'someone@example.test'}),context)).status,400);
  assert.equal((await app(post({action:'send',email},{site:'https://elsewhere.example.test'}),context)).status,403);
});

test('a delivered email code establishes only a short Stytch review session',async()=>{
  let calls = 0;
  const app = createReviewHandler(env,async(url,req)=>{
    calls++;
    assert.equal(new URL(url).origin,'https://test.stytch.com');
    const input = JSON.parse(req.body);
    if (url.endsWith('/otps/email/login_or_create')) {
      assert.deepEqual(input,{email,expiration_minutes:5});
      return Response.json({email_id:method});
    }
    if (url.endsWith('/otps/authenticate')) {
      assert.equal(input.method_id,method);
      assert.equal(input.code,code);
      assert.equal(input.session_duration_minutes,15);
      assert.equal(input.session_custom_claims.mybhw_flow,'mybhw-intake-contact-review');
      return Response.json({...identity,method_id:method,session_token:token});
    }
    assert.equal(input.session_token,token);
    return Response.json(identity);
  });
  const issued = await app(post({action:'send',email}),context);
  assert.equal(issued.status,200);
  assert.match(await issued.text(),/Check your email/);
  const pending = cookiePair(issued,'__Host-mybhw-review-challenge=');
  assert.match(issued.headers.get('set-cookie'),/HttpOnly; SameSite=Strict; Max-Age=300/);
  assert.match(await (await app(post({action:'send',email},{cookie:pending}),context)).text(),/Check your email/);
  assert.equal(calls,1);
  const verified = await app(post({action:'verify',code},{cookie:pending}),context);
  const html = await verified.text();
  assert.match(html,/Your email is verified/);
  assert.doesNotMatch(html,new RegExp(token));
  const session = cookiePair(verified,'__Host-mybhw-review-contact=');
  assert.match(verified.headers.getSetCookie().join(' '),/HttpOnly; SameSite=Strict; Max-Age=900/);
  assert.match(await (await app(get(undefined,session),context)).text(),/Your email is verified/);
  assert.equal(calls,3);
});

test('another or unverified contact cannot use a successful OTP response', async()=>{
  const pending = '__Host-mybhw-review-challenge='+method;
  for (const result of [
    {...identity,method_id:'email-test-other',session_token:token},
    {...identity,user:{emails:[{email,email_id:method,verified:false}]},method_id:method,session_token:token},
    {...identity,session:{custom_claims:{}},method_id:method,session_token:token},
  ]) {
    const response=await createReviewHandler(env,async()=>Response.json(result))(post({action:'verify',code},{cookie:pending}),context);
    assert.equal(response.status,401);
    assert.equal(response.headers.getSetCookie().length,0);
  }
});

test('the verified review mints a short handoff proof tied to the requesting intake', async()=>{
  const nonce = 'a'.repeat(64);
  const boundSession = '__Host-mybhw-review-contact='+token;
  const proof = 'signed-provider-proof';
  let providerCalls = 0;
  const app = createReviewHandler(env,async(url,req)=>{
    providerCalls++;
    assert.match(url,/\/sessions\/authenticate$/);
    const payload = JSON.parse(req.body);
    assert.equal(payload.session_token,token);
    if (providerCalls === 1) return Response.json(identity);
    assert.equal(payload.session_duration_minutes,5);
    assert.deepEqual(payload.session_custom_claims.mybhw_intake_handoff,{
      purpose:'mybhw-intake-contact-handoff',nonce,email,
      audience:'https://bhw-mybhw-intake-test-871579374343.us-east4.run.app',
    });
    return Response.json({...identity,session_jwt:proof,session_token:token});
  });
  assert.equal((await app(post({action:'handoff',nonce}),context)).status,401);
  assert.equal((await app(post({action:'handoff',nonce:'random'},{cookie:boundSession}),context)).status,401);
  const response = await app(post({action:'handoff',nonce},{cookie:boundSession}),context);
  assert.deepEqual(await response.json(),{ok:true,proof});
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  assert.equal(providerCalls,2);
});
