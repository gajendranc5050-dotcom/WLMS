import fs from 'node:fs';
import path from 'node:path';

const manifestPath = path.resolve('android/app/src/main/AndroidManifest.xml');
let manifest = fs.readFileSync(manifestPath, 'utf8');

if (!manifest.includes('android:usesCleartextTraffic')) {
  manifest = manifest.replace(
    '<application',
    '<application\n        android:usesCleartextTraffic="true"'
  );
}

const permissions = [
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.ACCESS_WIFI_STATE',
];

for (const perm of permissions) {
  const tag = `<uses-permission android:name="${perm}" />`;
  if (!manifest.includes(perm)) {
    manifest = manifest.replace('</manifest>', `    ${tag}\n</manifest>`);
  }
}

fs.writeFileSync(manifestPath, manifest, 'utf8');
console.log('Patched AndroidManifest.xml with cleartext traffic and network permissions.');

const gradlePath = path.resolve('android/app/build.gradle');
if (fs.existsSync(gradlePath)) {
  let gradle = fs.readFileSync(gradlePath, 'utf8');
  gradle = gradle.replace(/versionName\s+"[^"]*"/, 'versionName "1.0"');
  fs.writeFileSync(gradlePath, gradle, 'utf8');
  console.log('Updated Android app versionName to 1.0.');
}
