# Privacy

Zwift in NY has no analytics, accounts, remote logging or ride uploads. The extension requires the online game. The game site handles its own traffic, cookies, cache and storage independently.

## Data flow

- **Mac bridge** scans for compatible Bluetooth services on demand. A short device suffix, a discovery number and signal strength can appear in the local picker. The bridge keeps peripheral references in memory and assigns random selection tokens for the session. It sends power and controller data to the extension over Chrome’s [Native Messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging) channel. It opens no network listener.
- **Setup tab** keeps device choices and current power in memory. Changing settings saves the rider weight, ride mode, power threshold and smoothing preference in extension-local storage. Select **Reset ride preferences** to remove those values. Grade control is never saved as enabled. The current gear, paddle readings and sensitivity stay in memory for the session.
- **Game tab** supplies virtual position, terrain, station locations, speed and game state. The extension uses these locally for the display, controls and challenges. It keeps ride measurements and challenge results in memory until the session ends. It does not request real-world location.
- **GPS** reads the game's street network, landmarks and neighborhood boundaries once per game page. The in-game position updates while the tab runs, including keyboard rides without a trainer. The extension searches and calculates routes in the tab. It keeps the map and any free-ride destination in memory until the game reloads or closes. Ending navigation clears the destination. Search text and route instructions appear in the page overlay, which the game can read. The extension sends no search or route data to an external service.
- **Visibility to the game** includes the virtual gamepad, steering and throttle events and the overlay, including displayed watts. Scripts on the page can read these. The extension keeps device selection tokens and the rider weight setting out of the page’s main JavaScript context.
- **Chrome Bluetooth alternative** uses Chrome’s device chooser. Chrome and macOS can retain permissions or pairing records independently. Revoke these through the browser or macOS settings.

## Files installed on macOS

The installer writes the locally compiled program and its ownership marker in `~/Library/Application Support/ZwiftInNY/`. It registers `~/Library/Application Support/Google/Chrome/NativeMessagingHosts/org.zwiftinny.bridge.json` with the absolute path and a single allowed extension origin. These machine-specific artifacts stay outside the source tree.

Stop grade simulation, disconnect, then use `./scripts/bridge.sh uninstall` to remove the bridge. Remove the extension in Chrome to delete its local storage. Do not post unredacted screenshots, Bluetooth traces, home directory paths, device suffixes or generated host files in a public issue.
