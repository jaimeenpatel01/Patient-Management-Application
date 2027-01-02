import * as Updates from 'expo-updates';

import { APP_VERSION } from '@/constants/options';
import { formatVersionLabel } from '@/lib/otaUpdates';

/**
 * What build is actually running, as one line for the About screen.
 *
 * Needed because of how `runtimeVersion: { policy: "appVersion" }` works: an
 * over-the-air fix is published WITHOUT bumping `app.json`'s version, since
 * bumping it would move the runtime version and the update would reach no one.
 * So two phones can both say "2.5.2" while running different JavaScript, and
 * the update id is the only thing that tells them apart when a doctor rings up
 * about something that is already fixed.
 *
 * The formatting itself lives in `@/lib/otaUpdates` so it can be unit-tested;
 * this function is only the part that has to read `expo-updates`.
 */
export function getVersionLabel(): string {
  return formatVersionLabel({
    version: APP_VERSION,
    updateId: Updates.updateId,
    isEmbedded: Updates.isEmbeddedLaunch,
  });
}
