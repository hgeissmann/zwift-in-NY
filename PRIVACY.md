# Privacy

Zwift in NY processes live ride data on your Mac. The extension and Mac bridge do not require an account, record a ride history, run analytics, send remote logs or upload ride data to a server. This notice covers the code in this repository. Bike Around NYC is a separate online game with its own network requests, cookies, cache and storage.

## How the extension handles data locally

- **Ride preferences.** Changing any ride preference saves four values in the extension’s own local storage in your Chrome profile. These are rider weight, ride mode, the power needed for full throttle and the choice of instant or averaged watts. The extension does not sync them. Choose **Ride setup → Ride preferences → Reset ride preferences** to remove all four.
- **Session settings.** The setup tab holds device choices, paddle readings, steering sensitivity, grade control and the current gear in memory. Grade control is off at the start of every session.
- **Bluetooth.** When you scan, the Mac bridge looks for compatible devices. The picker can show a short device suffix, a discovery number and signal strength. The bridge keeps device references in memory and assigns random selection tokens for the session. It sends watts and controller data to the extension over Chrome’s local [Native Messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging) channel. If you enable grade control, the bridge sends resistance commands to the KICKR over Bluetooth. The bridge opens no network listener.
- **Chrome Bluetooth alternative.** If you connect without the bridge, Chrome shows its own device picker. Chrome and macOS can retain permissions or pairing records independently. You can revoke them in the browser or macOS settings.

## What the game page can read

The extension gives the game a virtual gamepad and sends throttle, steering and braking events to the page. Scripts on the page can also read the overlay, including displayed watts, speed, grade, gear, challenge results, GPS search text and directions. Device selection tokens stay in the bridge and setup tab. The [isolated extension script](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts#work_in_isolated_worlds) uses the weight setting to calculate acceleration in Road mode. The extension does not include that setting in the overlay or control events.

Disconnecting releases the virtual controls. The last readings can remain in the open tabs, even when the overlay is hidden. To clear those views, close the setup tab and reload or close the game. This does not clear saved ride preferences or the game’s own storage.

## GPS and challenges

The extension uses the in-game position, speed, terrain, stations and street data that the game already loads. It calculates routes and challenge progress in the tab, including during keyboard rides. It never requests your real-world location or sends searches or routes to a routing service. The GPS holds your free-ride destination in memory. It clears that destination when you end navigation, start a challenge, reload the game or close the tab.

## Manual update checks

**Check for updates** opens the latest GitHub Release in your browser when you click it. **Update.command** contacts the public GitHub Releases API only when you run it. It compares versions on your Mac and asks before downloading the ZIP. GitHub and its download service receive ordinary request information such as your IP address. The script does not send your extension ID, installed version, preferences or ride data.

The updater backs up the previous project files in a sibling folder. Anything you add inside the managed project directories can end up in that backup. If the project sits in a folder synced by iCloud Drive or another service, that service may also copy the project and its backups to the cloud. Choose a folder outside sync to keep those files local.

## Installation and removal

Downloading the ZIP contacts GitHub. If you install Apple’s Command Line Tools, macOS downloads them from Apple. The bridge installer builds the bundled Swift code locally. There are no automatic update checks.

The installer writes the locally compiled program, its ownership marker and a local `.extension-path` file identifying the folder to update in `~/Library/Application Support/ZwiftInNY/`. It registers `~/Library/Application Support/Google/Chrome/NativeMessagingHosts/org.zwiftinny.bridge.json` with the program’s absolute path and a single allowed Chrome extension ID. These local paths can include your macOS username. These files stay outside the source tree.

To uninstall, stop grade simulation. Choose **Reset ride preferences** if you want to clear the four saved settings. Disconnect, run `./scripts/bridge.sh uninstall` to remove the bridge, then remove the extension in Chrome.

Do not post unredacted screenshots, Bluetooth traces, home directory paths, device suffixes or generated host files in a public issue.
