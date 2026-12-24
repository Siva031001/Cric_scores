import { friendlyOtpError } from '../otpErrors';

describe('friendlyOtpError', () => {
  it('maps known codes and hides unknown ones', () => {
    expect(friendlyOtpError({ code: 'auth/too-many-requests' })).toMatch(/Too many/);
    expect(friendlyOtpError({ code: 'auth/network-request-failed' })).toMatch(/internet/);
    expect(friendlyOtpError({ code: 'auth/missing-client-identifier' })).toMatch(/update/);
    expect(friendlyOtpError({ code: 'weird', message: '+919876543210 secret' })).not.toMatch(/9876/);
  });
});
