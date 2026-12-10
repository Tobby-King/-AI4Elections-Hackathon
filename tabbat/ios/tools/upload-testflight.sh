#!/bin/sh
# Builds Tabbat and uploads it to App Store Connect for internal TestFlight testing only.
# Needs: the app record com.tenxbrains.tabbat in App Store Connect, and an App Store Connect API key for team
# FKYJ4GTYMV in ASC_KEY_ID, ASC_ISSUER_ID and ASC_KEY_PATH (for example: set -a; . ~/.appstoreconnect/env; set +a).
# The key needs the Admin role: an App Manager key fails at export with "Cloud signing permission error".
set -eu
cd "$(dirname "$0")/.."
: "${ASC_KEY_ID:?set ASC_KEY_ID}" "${ASC_ISSUER_ID:?set ASC_ISSUER_ID}" "${ASC_KEY_PATH:?set ASC_KEY_PATH}"
KEY_PATH=$(eval echo "$ASC_KEY_PATH")
OUT=${TMPDIR:-/tmp}/tabbat-release
BUILD=$(date -u +%Y%m%d%H%M)
AUTH="-allowProvisioningUpdates -authenticationKeyPath $KEY_PATH -authenticationKeyID $ASC_KEY_ID -authenticationKeyIssuerID $ASC_ISSUER_ID"
rm -rf "$OUT"
# shellcheck disable=SC2086
xcodebuild archive -project Tabbat.xcodeproj -scheme Tabbat -configuration Release -destination generic/platform=iOS \
  -archivePath "$OUT/Tabbat.xcarchive" CURRENT_PROJECT_VERSION="$BUILD" $AUTH
# shellcheck disable=SC2086
xcodebuild -exportArchive -archivePath "$OUT/Tabbat.xcarchive" -exportOptionsPlist tools/ExportOptions.plist -exportPath "$OUT/export" $AUTH
echo "Uploaded build $BUILD. It appears in App Store Connect → TestFlight after Apple processes it (often 10–30 minutes)."
