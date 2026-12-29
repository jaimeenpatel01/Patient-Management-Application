const { withPodfile } = require('@expo/config-plugins');

const MARKER = '# [withPodfilePrivacyDeploymentTargetFix]';
const ANCHOR = 'post_install do |installer|';

/**
 * react_native_post_install's updateOSDeploymentTarget only patches each
 * pod's own native target, not the separate resource-bundle targets
 * CocoaPods generates for privacy manifests (named "*_Privacy"). Those stay
 * at whatever old default the pod's podspec declared (seen as low as 9.0),
 * and newer Xcode floors (15.0 as of Xcode 26/27) reject them outright —
 * `pod install` succeeds but the Xcode build fails with:
 *   "The iOS Simulator deployment target 'IPHONEOS_DEPLOYMENT_TARGET' is
 *   set to X, but the range of supported deployment target versions is
 *   15.0 to ...".
 *
 * Fixed by inserting a second pass, over every pod project target (not
 * just the ones react_native_post_install visits), into the generated
 * Podfile's existing `post_install` block. CocoaPods only honors the last
 * `post_install do...end` in a Podfile — a second, separate block would
 * silently replace react_native_post_install's — so this patches inside
 * the existing one instead of appending a new one.
 */
function withPodfilePrivacyDeploymentTargetFix(config) {
  return withPodfile(config, (config) => {
    if (config.modResults.contents.includes(MARKER)) {
      return config;
    }

    if (!config.modResults.contents.includes(ANCHOR)) {
      throw new Error(
        `withPodfilePrivacyDeploymentTargetFix: couldn't find '${ANCHOR}' in the generated Podfile to patch.`
      );
    }

    config.modResults.contents = config.modResults.contents.replace(
      ANCHOR,
      `${ANCHOR}
    ${MARKER}
    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |build_configuration|
        current = build_configuration.build_settings['IPHONEOS_DEPLOYMENT_TARGET']
        if current && current.to_f < 15.0
          build_configuration.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '15.1'
        end
      end
    end
`
    );

    return config;
  });
}

module.exports = withPodfilePrivacyDeploymentTargetFix;
