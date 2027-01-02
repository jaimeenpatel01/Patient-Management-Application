import {
  ANDROID_PACKAGE,
  IOS_APP_ID,
  storeListing,
} from '@/lib/storeLink';

describe('storeListing', () => {
  it('sends Android to the Play Store listing for this package', () => {
    const { appUrl, webUrl } = storeListing('android');
    expect(appUrl).toBe(`market://details?id=${ANDROID_PACKAGE}`);
    expect(webUrl).toBe(`https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`);
  });

  // The bug this replaced: iOS got the Play Store, so an iPhone user tapping
  // "Update now" landed on a page that could not install the app.
  it('sends iOS to the App Store, not the Play Store', () => {
    const { appUrl, webUrl } = storeListing('ios');
    expect(appUrl).toBe(`itms-apps://apps.apple.com/app/id${IOS_APP_ID}`);
    expect(webUrl).toBe(`https://apps.apple.com/app/id${IOS_APP_ID}`);
    expect(`${appUrl} ${webUrl}`).not.toContain('play.google.com');
  });

  // App Store links are by numeric id. Built from the bundle identifier — which
  // is the same string as the Android package here — they resolve to nothing.
  it('identifies the iOS app by its numeric id, never the bundle id', () => {
    const { appUrl, webUrl } = storeListing('ios');
    expect(`${appUrl} ${webUrl}`).not.toContain(ANDROID_PACKAGE);
    expect(IOS_APP_ID).toMatch(/^\d+$/);
  });

  it('falls back to Play Store for any other platform', () => {
    expect(storeListing('web')).toEqual(storeListing('android'));
  });

  it('always offers an https fallback, because the native scheme can fail to resolve', () => {
    for (const platform of ['android', 'ios', 'web']) {
      expect(storeListing(platform).webUrl).toMatch(/^https:\/\//);
    }
  });
});
