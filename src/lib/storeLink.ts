/**
 * storeLink.ts
 *
 * Where "Update now" sends the user, per platform.
 *
 * Kept free of React and react-native so it can be unit-tested — `Platform.OS`
 * is passed in rather than read here, which is the only thing that made this
 * worth extracting from `UpdateRequiredModal`.
 *
 * Each platform gets two URLs, and both are needed:
 *
 * - `appUrl` is the scheme the native store app registers. It opens the
 *   listing directly, with no browser in between.
 * - `webUrl` is the https fallback. `Linking.openURL` rejects when nothing is
 *   registered for a scheme, which is every simulator, an Android device with
 *   the Play Store removed, and a Mac running the iPad build.
 *
 * This is the *store* update path — the one `min_app_version` drives, for a
 * native build that is too old. An over-the-air JS update never comes through
 * here; see `@/lib/otaUpdates`.
 */

/** Android application id, and the `?id=` in every Play Store URL. */
export const ANDROID_PACKAGE = 'com.drketuphysio.doctor';

/**
 * App Store numeric id, from `submit.production.ios.ascAppId` in `eas.json`.
 * Not the bundle identifier — App Store links are by id, and a link built
 * from `com.drketuphysio.doctor` resolves to nothing.
 */
export const IOS_APP_ID = '6853475438';

export interface StoreListing {
  /** Native store scheme. Opens the store app directly; may not resolve. */
  appUrl: string;
  /** https fallback, which always resolves. */
  webUrl: string;
}

export function storeListing(platform: string): StoreListing {
  if (platform === 'ios') {
    return {
      appUrl: `itms-apps://apps.apple.com/app/id${IOS_APP_ID}`,
      webUrl: `https://apps.apple.com/app/id${IOS_APP_ID}`,
    };
  }

  // Android, and anything else. Play Store is the only place this app ships,
  // so it is the sensible fallback for web or an unknown platform.
  return {
    appUrl: `market://details?id=${ANDROID_PACKAGE}`,
    webUrl: `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`,
  };
}
