# Security and trainer safety

The extension reads data from one game origin. The game can change its own data, scripts and DOM. Treat its telemetry and display as untrusted. Only enable resistance if you trust the game page, installed extension and bridge source.

## Trainer control

Grade simulation requires a user click in the extension setup page, recent power and a compatible FTMS control point. The bridge checks the Chrome origin, accepts one selected trainer, limits grade requests and waits for trainer responses. Device names and signal strength are discovery hints, not proof of device ownership.

The bridge requests flat terrain below 10 W. It starts shutdown if no power measurement or control heartbeat arrives for 2.2 seconds. It blocks further control and disconnects the trainer after a critical communication failure. Bluetooth interruptions, sleep, force quitting or physical disconnection can prevent a reset. Stop pedaling if resistance changes unexpectedly. Use **Stop grade** and check the trainer before continuing.

Virtual gears require a separate opt-in in the setup tab before each activation. A shift changes the selected resistance level only. The setup tab still requires fresh power and valid terrain data before applying a change. The bridge enforces the same hardware limits in all modes. Steering sensitivity does not change the brake threshold.

## Downloading updates

Use the **Zwift-in-NY.zip** asset on the project's GitHub Releases page. A release can change both the Chrome code and the program that controls your trainer. Review the release notes before confirming an update. **Update.command** checks the downloaded ZIP against the SHA-256 digest returned by GitHub. This detects a mismatched download. It cannot protect against a compromised publisher account.

Stop grade simulation, disconnect the bike and close Ride setup before updating. Keep the backup until you have tested the new version. Use a separate Git checkout for development. The ZIP updater replaces the managed directories, including local edits inside them.

## Reporting a problem

For security flaws, privacy leaks or unsafe trainer behavior, use **Security → Report a vulnerability** on GitHub if available. If private reporting is unavailable, open an issue asking for a private contact channel without including sensitive details or reproduction steps. Do not test against another rider’s equipment.

Include the affected version, environment, expected behavior, observed impact and a minimal reproduction with simulated data in the private report. Remove personal identifiers, hardware suffixes and local paths. Fixes target the current main branch.
