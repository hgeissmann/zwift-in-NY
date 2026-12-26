# Contributing

This project connects a Wahoo KICKR CORE or CORE 2 and Zwift Ride controllers to Bike Around NYC on macOS Chrome. Keep changes focused on that setup. Use English for code, labels, comments, issues and documentation.

## Development

Load `extension/` unpacked as described in the [README](README.md). There is no JavaScript build step. To redraw the extension icons, run `swift scripts/icons.swift` from the project root on macOS. After changes, reload the extension in Chrome, then reload the game. Reinstall the bridge after Swift changes.

| Area | Entry points |
| --- | --- |
| Setup and permissions | `extension/manifest.json`, `open.js`, `connect.html`, `connect.js` |
| Power and steering | `sensors.js`, `ride.js`, `pad.js` |
| Game telemetry and display | `world.js`, `terrain.js`, `hud.js` |
| Timed goals and session control | `challenge.js`, `trip.js` |
| Bluetooth, device picker, FTMS | `native/main.swift`, `Devices.swift`, `FTMS.swift` |
| Local installation | `scripts/bridge.sh` generates a private origin constant and Chrome manifest at install time |

The game page adapter reads undocumented runtime fields. The isolated content script validates measurements before use. The Swift bridge separately clamps trainer commands. Keep all three boundaries intact. The game must never enable trainer control.

## Verification

Run `./scripts/test.sh` with Node.js 24 and Apple Command Line Tools on macOS. No package install is needed. The script runs JavaScript checks, Swift simulations and an install/uninstall test in a disposable home directory. On other operating systems only the JavaScript checks run. The tests do not require a bike.

For UI changes, use a fresh Chrome profile and run this smoke test.

1. Enter a street and use **Test 6 s**. Check power, speed in both units and clean shutdown. Confirm mph matches the game’s bike display and the three values stay aligned in a narrow window.
2. Open **Connect**, set a timed challenge and return to the game. Confirm the heading, countdown and distance update. Check that the clock keeps running during a pause.
3. Switch tabs. Confirm the game releases steering and throttle. Test disconnect and reconnect.
4. With a simulated bike only, reload the unpacked extension while a game tab is open. Focus the old tab or click **Connect**. Verify that controls are released, the game waits for a **Reload game** click, and no uncaught context errors appear. Repeat with no active session. After the game reloads, **Connect** should open a new setup tab.
5. For bridge changes, simulate multiple candidates, stale tokens, trainer refusal and missing acknowledgments first. Report live hardware coverage separately. Never enable grade simulation as part of unattended tests.

## Pull requests

Explain the rider-visible change and the tests you ran. Include a regression test for behavior changes. Review your staged diff and Git author metadata before pushing. Use synthetic fixtures. Exclude machine-specific configuration, identifiers, private keys, signed binaries, ride traces and game assets. See [Privacy](PRIVACY.md) and [Security](SECURITY.md).

## Protocol references

The controller decoder implements the subset of messages used for steering and braking. Useful background includes the [Zwift Ride protocol notes](https://www.makinolo.com/blog/2024/07/26/zwift-ride-protocol/), [BikeControl](https://github.com/OpenBikeControl/bikecontrol) and the [Bluetooth Fitness Machine Service](https://www.bluetooth.com/specifications/specs/fitness-machine-service-1-0/).
