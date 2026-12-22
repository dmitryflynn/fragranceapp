# KOLONE iPhone client

On macOS with Xcode and XcodeGen, run `xcodegen generate` in ios. Set KOLONE_HOST to the private site hostname, without the scheme or path, in the target build settings. Choose the signing team and a registered bundle ID. Keep the host outside version control. Run on an iPhone with iOS 17 or later. The current shell uses the hosted site and requires a connection for initial authentication. Native storage and Safari are separate.

Before archiving, test private sign-in redirects, selection feedback, camera, export via the share sheet, import cancellation, conflicting edits, scroll dismissal, text scaling and launch after a network interruption. Test both dark and light modes. Check Apple crash reports in Organizer after a signed test. Do not upload until the content rights, privacy disclosures and real-device tests are complete.
