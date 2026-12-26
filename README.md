# <img src="extension/icons/ride-48.png" width="36" height="36" alt=""> Zwift in NY

Ride through [Bike Around NYC](https://bikenyc.netlify.app/) on a Wahoo KICKR CORE with Zwift Ride handlebars. Pedal to accelerate, use the paddles to turn or brake, and race between bike stations.

![Ride display showing 180 watts, 27 km/h, 17 mph, a 2.6 percent climb and a timed challenge](docs/ride-display.png)

*Example with simulated power. The center display shows ride data. Connection status and controls sit at the top right on wider screens.*

**Unofficial beta for Google Chrome on macOS.** The extension runs only on `https://bikenyc.netlify.app/`. The game stays online. No Zwift subscription, Strava connection or local game server is required by the extension.

## Try it without a bike

1. Download the source from **Code → Download ZIP**, unzip it and put the folder somewhere permanent.
2. Open `chrome://extensions` in Chrome. Turn on **Developer mode**, choose **Load unpacked** and select the **`extension/`** folder inside the project.
3. Open Chrome’s **Extensions** menu (puzzle piece) and pin **Zwift in NY** to show the bike icon in the toolbar.
4. Click the bike icon in Chrome to open [Bike Around NYC](https://bikenyc.netlify.app/), or reload an existing game tab. Enter a street and get on a bike in the game.
5. Click **Test 6 s**. The extension simulates 75 W for three seconds, then 200 W for three seconds. **Stop** ends the demo early. The grade stays blank during the demo. This test never opens Bluetooth.

## Connect your bike

| Part | What you need |
| --- | --- |
| Computer | Mac with Bluetooth, current Google Chrome and Apple Command Line Tools for the native bridge |
| Trainer | Wahoo KICKR CORE or CORE 2 broadcasting Cycling Power. Grade simulation also requires FTMS simulation support. |
| Steering | Zwift Ride handlebar controllers. The Mac bridge expects a shared Zwift Ride connection. |
| Game | Bike Around NYC on the linked site, with its tab in focus |

The original setup used a KICKR CORE and Zwift Ride. CORE 2 discovery is supported by model name. The public build has been tested with simulated devices. Physical grade changes and every firmware combination remain unverified.

### 1. Install the Mac bridge once

The bridge is a small Swift program that Chrome launches on demand. It reads Bluetooth devices and can control the KICKR if you enable grade simulation. Installation builds the program locally. No administrator access or package manager is required.

1. If your Mac does not have the Apple Command Line Tools, run `xcode-select --install` in Terminal and finish the Apple installer.
2. In `chrome://extensions`, copy the 32-letter **ID** on the **Zwift in NY** card.
3. Open Terminal in the project root, the folder containing `scripts/`. Replace `YOUR_EXTENSION_ID` with the ID you copied and run the following command.

```sh
./scripts/bridge.sh install YOUR_EXTENSION_ID
```

The installer registers one Chrome extension ID for your macOS user. If you move the extension folder, check the ID again and rerun the installer. If the bridge is missing, the setup page also shows the command with your ID filled in.

### 2. Pair and ride

1. Close other cycling apps that control the trainer. Pedal briefly and press **Z** on each controller.
2. In the game, click **Connect**. On the setup page choose **Scan for devices** and allow Bluetooth access if macOS asks.
3. Select your trainer and click **Connect** next to it. Do the same for the handlebars. If multiple devices look identical, switch off nearby units before pairing. Signal strength alone cannot identify your bike.
4. Check that the watts and paddle directions respond. Click **Back to game** and leave the setup tab open.
5. Pedal to move. Push the left or right paddle outward to steer and inward to brake. Switching away from the game releases the virtual controls.

**Without the bridge** you can try **Alternative · Chrome Bluetooth**. Select each device through Chrome. This mode supports power and steering only. If Chrome cannot see your devices, use the Mac bridge.

### 3. Read the display

| Display | Meaning |
| --- | --- |
| Power | Trainer watts averaged over three seconds by default. Choose **Instant** to show the latest reading. Throttle always uses the latest reading. |
| Speed | Game speed in km/h with the original mph value underneath. For example, 11 mph displays as 18 km/h. The game reports whole mph, so km/h may jump by two. |
| Grade | Estimated road slope in your direction of travel. A dash means there is no reliable estimate yet. |
| Status | The separate control panel shows the connection, braking and steering state. The power icon disconnects the session. |

**Road** mode uses your weight, a 9 kg bike, rolling resistance and aerodynamic drag to estimate throttle. Its speed target is capped at 40 km/h. The game handles collisions, hills and coasting. **Direct** mode scales throttle against a wattage threshold. At a 250 W threshold, 125 W gives half throttle.

## Optional grade simulation

**This feature changes physical pedal resistance.** It starts off every session. First check that power and steering work with grade simulation off.

- Open **Grade simulation** in the setup tab. Start with **25%** for a gentler first ride, or choose 50% (default) or 100%. Click **Enable grade** and return to the game.
- At 50%, a 4% road climb requests 2% on the trainer. The setup page shows the last grade acknowledged by the trainer. The game overlay shows only the road grade.
- The bridge limits requests to −2% through +3%. Increases are capped at 0.25 percentage points per half second. Braking, coasting below 10 W, pausing, leaving the game tab or losing valid terrain data requests flat terrain. A flat request still allows rolling and air resistance.
- **Before leaving**, click **Stop grade**. Wait for **Grade off**, then use the power icon to disconnect. A lost Bluetooth connection can prevent confirmation. If you see a reset warning, stop pedaling and check the trainer before resuming.

## Beat the clock

Open **Point-to-point challenge** in the setup tab. Keep **My location** or choose a start station, then pick a finish at least 80 m away. Try **Broadway & W 48 St** in **20 minutes**. Click **Set challenge**, then **Back to game**.

The timer starts when you return to your bike or ride within 25 m of the selected start. The arrow shows the straight-line bearing and distance. Choose your own streets and ride within 25 m of the finish before time runs out. Pauses count. Large position jumps can invalidate a challenge. Use **Clear challenge** to start over. You can also play with the keyboard.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| No display | Reload the game after loading the extension. Check the exact site address and disable older copies of the extension in this profile. |
| “Extension context invalidated” or **Reload game** | Chrome updated the extension while the game was open. Stop riding and check the trainer if grade simulation was active. Reload the game tab with **⌘R**, then reconnect. |
| Bridge unavailable | Verify the extension ID and rerun the installer as your regular user. Check **System Settings → Privacy & Security → Bluetooth**. |
| Empty device list | Wake the trainer and both controllers. Disconnect other cycling apps. Scan again. Renamed or differently advertised devices may be filtered out. |
| No response to power | Return focus to the game. Check for fresh watts in setup. After three seconds without power the extension releases throttle. |
| Grade unavailable | Check that the Mac bridge is connected, the trainer sends power and supports the required FTMS controls. Leave simulation off if in doubt. |
| Missing speed, grade or stations | These come from undocumented game data. A game update may break them. Report the game state and your extension version, with device identifiers removed. |

## Update or uninstall

End the ride first. To update, replace the source in place, rerun the installer for the current extension ID, click **Reload** in `chrome://extensions` and reload the game.

To uninstall, run `./scripts/bridge.sh uninstall` from the project root. Remove **Zwift in NY** in `chrome://extensions` and reload the game. See [Privacy](PRIVACY.md) for local files and settings.

## Project

- [Contributing and tests](CONTRIBUTING.md) · [Security and trainer safety](SECURITY.md) · [Privacy](PRIVACY.md)
- [MIT license](LICENSE) for this extension and its bridge. The game, its assets and third-party products remain separate.
- Independent community project. No affiliation with Zwift, Wahoo or the creators of Bike Around NYC.
