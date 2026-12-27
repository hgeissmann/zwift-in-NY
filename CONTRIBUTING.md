# Contributing

This project connects a Wahoo KICKR CORE or CORE 2 and Zwift Ride controllers to Bike Around NYC on macOS Chrome. Keep changes focused on that setup. Use English for code, labels, comments, issues and documentation.

## Development

Load `extension/` unpacked as described in the [README](README.md). There is no JavaScript build step. To redraw the extension icons, run `swift scripts/icons.swift` from the project root on macOS. After changes, reload the extension in Chrome, then reload the game. Reinstall the bridge after Swift changes.

| Area | Entry points |
| --- | --- |
| Setup and permissions | `extension/manifest.json`, `open.js`, `connect.html`, `connect.js`, `setup.js`, `setup.css`, `bike.svg` |
| Power and steering | `sensors.js`, `ride.js`, `pad.js` |
| Game telemetry and display | `world.js`, `terrain.js`, `hud.js` |
| In-game GPS | `world.js`, `streets.js`, `navigation.js`, `places.js`, `map.js`, `gps.js` |
| Timed goals, gears and session control | `challenge.js`, `gears.js`, `trip.js` |
| Bluetooth, device picker, FTMS | `native/main.swift`, `Devices.swift`, `FTMS.swift` |
| Local installation | `Install.command` and `scripts/bridge.sh` build and register the bridge for one Chrome extension ID |
| Manual updates | `Update.command` and `scripts/update.sh` check the latest stable GitHub Release, validate the ZIP and replace files in place |

The game page adapter reads undocumented runtime fields. The isolated content script validates measurements before use. The Swift bridge separately clamps trainer commands. Keep all three boundaries intact. The game must never enable trainer control.

## Verification

Run `./scripts/test.sh` with Node.js 24 and Apple Command Line Tools on macOS. No package install is needed. The script runs shell syntax checks, JavaScript checks, Swift simulations and an installation test in a disposable home directory. The updater tests use offline fixtures for version comparisons, cancellation, invalid archives, backup and recovery. On other operating systems only the shell syntax and JavaScript checks run. The tests do not require a bike.

For UI changes, use a fresh Chrome profile and run this smoke test.

1. Enter a street and use **Test 6 s**. Check power, speed in both units and clean shutdown. Confirm mph matches the game’s bike display and the three values stay aligned in a narrow window.
2. Click **Connect**. Check that **Devices** opens first. Tab to the section list and switch between all five sections with **↑** and **↓** in a wide window or **←** and **→** in a narrow one. Test **Home** and **End**. Check visible focus, live summaries and access to **Back to game** from every section.
   - Change **Steering sensitivity** and all four settings in **Ride preferences**. Start a new session and check that only the four preferences persist. Change sensitivity again and confirm **Reset ride preferences** leaves it unchanged.
   - Open **Challenge**, set a timed challenge and return to the game. Confirm the heading, countdown and distance update. Check that the clock keeps running during a pause.
3. Switch tabs. Confirm the game releases steering and throttle. Test disconnect and reconnect.
4. With a simulated bike only, reload the unpacked extension while a game tab is open. Focus the old tab or click **Connect**. Verify that controls are released, the game waits for a **Reload game** click, and no uncaught context errors appear. Repeat with no active session. After the game reloads, **Connect** should open a new setup tab.
5. With no trainer connected, search for a landmark using **Where to?**. Check the first turn and the distance left. Miss a turn, check the updated route, switch to north up and try the route overview. End navigation. Confirm the game map still opens and typing in search does not steer.
6. Start a challenge between two stations. Check that the GPS switches from A to B and the timer bar shows the direct bearing only when the GPS is minimized. Check that the route clears on disconnect.
7. With a simulated bridge, test each left shifter (−), each right shifter (+) and the keyboard shortcuts. Check that the power-up buttons never shift. Check the opt-in, gear 12 start, no repeat while held, and reset on stop. Test simultaneous braking, steering, split reports and a return to center. Confirm that GPS search and browser zoom shortcuts never change gears.
   - With the simulated bridge, enable grade manually in **Resistance & gears**. Check that **Stop grade** is reachable in every section. Stop from **Controls** and verify **Grade off**. Repeat without a reset acknowledgment and check that the warning stays visible as you switch sections.
8. For bridge changes, simulate multiple candidates, stale tokens, trainer refusal and missing acknowledgments first. Report live hardware coverage separately. Never enable grade simulation as part of unattended tests.

## Publishing a stable release

1. Set a three-part numeric version in `extension/manifest.json`. Run the full suite and the Chrome checks above. Confirm that **Check for updates** opens GitHub only on click.
2. Commit the reviewed files. Build the user download from that commit with the following command.

   ```sh
   git archive --format=zip --prefix=Zwift-in-NY/ -o Zwift-in-NY.zip HEAD extension native scripts docs tests Install.command Update.command README.md PRIVACY.md SECURITY.md CONTRIBUTING.md LICENSE
   ```

3. Extract the ZIP and verify both launchers are executable. Test upgrading from the previous release before changing required file names or the bridge refresh interface. Existing copies use the updater shipped in their own version.
4. Draft a GitHub Release for the tested commit. Use a matching tag such as `v0.8.1`, attach **Zwift-in-NY.zip** and state whether the bridge changed. Verify the [asset digest](https://github.blog/changelog/2025-06-03-releases-now-expose-digests-for-release-assets/) against the local archive. Publish it as the latest stable release.
5. Test the public ZIP and run **Update.command** from an extracted copy. It should report that no update is needed.

## Pull requests

Explain the rider-visible change and the tests you ran. Include a regression test for behavior changes. Review your staged diff and Git author metadata before pushing. Use synthetic fixtures. Exclude machine-specific configuration, identifiers, private keys, signed binaries, ride traces and game assets. See [Privacy](PRIVACY.md) and [Security](SECURITY.md).

## Protocol references

The controller decoder implements the subset of messages used for steering and braking. Useful background includes the [Zwift Ride protocol notes](https://www.makinolo.com/blog/2024/07/26/zwift-ride-protocol/), [BikeControl](https://github.com/OpenBikeControl/bikecontrol) and the [Bluetooth Fitness Machine Service](https://www.bluetooth.com/specifications/specs/fitness-machine-service-1-0/).
