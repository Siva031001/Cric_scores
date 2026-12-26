import { friendlyOtpError, withTimeout } from '../otpErrors';

describe('friendlyOtpError', () => {
  it('maps known codes and hides unknown ones', () => {
    expect(friendlyOtpError({ code: 'auth/too-many-requests' })).toMatch(/Too many/);
    expect(friendlyOtpError({ code: 'auth/network-request-failed' })).toMatch(/internet/);
    expect(friendlyOtpError({ code: 'auth/missing-client-identifier' })).toMatch(/update/);
    expect(friendlyOtpError({ code: 'weird', message: '+919876543210 secret' })).not.toMatch(/9876/);
  });
});

describe('withTimeout', () => {
  it('passes the result through when the request is quick', async () => {
    await expect(withTimeout(Promise.resolve(5), 50)).resolves.toBe(5);
  });
  it('rejects with otp-timeout when the request hangs', async () => {
    const hang = new Promise(() => {});
    await expect(withTimeout(hang, 20)).rejects.toMatchObject({ code: 'otp-timeout' });
    expect(friendlyOtpError({ code: 'otp-timeout' })).toMatch(/too long/);
  });
  it('passes the original error through', async () => {
    await expect(withTimeout(Promise.reject(Object.assign(new Error('x'), { code: 'auth/too-many-requests' })), 50)).rejects.toMatchObject({ code: 'auth/too-many-requests' });
  });
});
