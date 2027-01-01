const { withXcodeProject } = require("expo/config-plugins");
const fs = require("node:fs");
const path = require("node:path");

const name = "DaysFriendsService";
function install(project, root, ios, config) {
  const directory = path.join(ios, name);
  const assets = path.join(root, "public/friends-push/v1");
  const images = fs
    .readdirSync(assets)
    .filter((file) => /^[a-z]+\.png$/.test(file))
    .sort();
  fs.mkdirSync(directory, { recursive: true });
  for (const file of ["NotificationService.swift", "Info.plist", ...images]) {
    fs.copyFileSync(
      path.join(file.endsWith(".png") ? assets : __dirname, file),
      path.join(directory, file),
    );
  }

  const objects = project.hash.project.objects;
  let target = Object.values(objects.PBXNativeTarget).find(
    (t) => t.name === name || t.name === '"' + name + '"',
  );
  if (!target) {
    objects.PBXTargetDependency ??= {};
    objects.PBXContainerItemProxy ??= {};
    const added = project.addTarget(
      name,
      "app_extension",
      name,
      config.ios.bundleIdentifier + "." + name,
    );
    target = added.pbxNativeTarget;
    project.addBuildPhase(
      [name + "/NotificationService.swift"],
      "PBXSourcesBuildPhase",
      "Sources",
      added.uuid,
    );
    project.addBuildPhase(
      images.map((file) => name + "/" + file),
      "PBXResourcesBuildPhase",
      "Resources",
      added.uuid,
    );
    project.addBuildPhase(
      [],
      "PBXFrameworksBuildPhase",
      "Frameworks",
      added.uuid,
    );
    // node-xcode defaults PNGs to unknown and writes unset attributes literally.
    const files = [
      name + "/NotificationService.swift",
      ...images.map((f) => name + "/" + f),
    ];
    const group = project.addPbxGroup(files, name, '""');
    project.addToPbxGroup(
      group.uuid,
      project.getFirstProject().firstProject.mainGroup,
    );
    for (const { value } of [
      ...group.pbxGroup.children,
      { value: target.productReference },
    ]) {
      const file = objects.PBXFileReference[value];
      if (file.path.includes(".png")) file.lastKnownFileType = "image.png";
      for (const key of Object.keys(file))
        if (file[key] === undefined) delete file[key];
    }
  }
  for (const { value } of objects.XCConfigurationList[
    target.buildConfigurationList
  ].buildConfigurations) {
    Object.assign(objects.XCBuildConfiguration[value].buildSettings, {
      APPLICATION_EXTENSION_API_ONLY: "YES",
      INFOPLIST_FILE: name + "/Info.plist",
      IPHONEOS_DEPLOYMENT_TARGET: "16.4",
      SWIFT_VERSION: "5.0",
      TARGETED_DEVICE_FAMILY: '"1,2"',
      CURRENT_PROJECT_VERSION: config.ios.buildNumber,
      MARKETING_VERSION: config.version,
    });
  }
}

module.exports = (config) => {
  const eas = config.extra.eas;
  const build = (eas.build ??= {});
  const ios = ((build.experimental ??= {}).ios ??= {});
  const extensions = (ios.appExtensions ??= []);
  if (!extensions.some((t) => t.targetName === name))
    extensions.push({
      targetName: name,
      bundleIdentifier: config.ios.bundleIdentifier + "." + name,
      entitlements: {},
    });
  return withXcodeProject(config, (mod) => {
    install(
      mod.modResults,
      mod.modRequest.projectRoot,
      mod.modRequest.platformProjectRoot,
      config,
    );
    return mod;
  });
};
module.exports.install = install;
