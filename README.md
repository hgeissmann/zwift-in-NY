# <img src="extension/icons/ride-48.png" width="36" height="36" alt=""> Zwift in NY

Ride through [Bike Around NYC](https://bikenyc.netlify.app/) on a Wahoo KICKR CORE with Zwift Ride handlebars. Pedal to accelerate, use the paddles to turn or brake, follow street directions and race between bike stations.

![Ride display showing 180 watts, 27 km/h, 17 mph, a 2.6 percent climb and a timed challenge](docs/ride-display.png)

*Example with simulated power. The center display shows ride data. Connection status and controls sit at the top right on wider screens.*

**Unofficial beta for Google Chrome on macOS.** The extension runs only on `https://bikenyc.netlify.app/`. The game stays online. No Zwift subscription, Strava connection or local game server is required by the extension.

[Try it without a bike](#try-it-without-a-bike) · [Ride setup](#ride-setup) · [Connect your bike](#connect-your-bike) · [Virtual gears](#shift-on-the-handlebars) · [Troubleshooting](#troubleshooting)

## Privacy

**Zwift in NY processes your ride on your Mac.** The extension and Mac bridge use live power and handlebar inputs to control the game. Neither keeps a ride history, runs analytics or uploads ride data to a server.

Changing any ride preference saves your rider weight, ride mode, power threshold and power display setting in your local Chrome profile. To clear all four, choose **Ride setup → Ride preferences → Reset ride preferences**.

**Bike Around NYC is a separate online game.** Scripts on its page can read your virtual controls and the overlay, including displayed watts and GPS search text. The game manages its own network requests and storage. [Read the full privacy notice](PRIVACY.md).

## Try it without a bike

1. Download the source from **Code → Download ZIP**, unzip it and put the folder somewhere permanent.
2. Open `chrome://extensions` in Chrome. Turn on **Developer mode**, choose **Load unpacked** and select the **`extension/`** folder inside the project.
3. Open Chrome’s **Extensions** menu (puzzle piece) and pin **Zwift in NY** to show the bike icon in the toolbar.
4. Click the bike icon in Chrome to open [Bike Around NYC](https://bikenyc.netlify.app/), or reload an existing game tab. Enter a street and get on a bike in the game.
5. Click **Test 6 s**. The extension simulates 75 W for three seconds, then 200 W for three seconds. **Stop** ends the demo early. The grade stays blank during the demo. This test never opens Bluetooth.

## Ride setup

Click **Connect** in the game to open **Ride setup**. Start in **Devices** and keep the tab open while you ride. You can switch sections without losing your connection. **Back to game** stays in the header, along with **Stop grade** whenever resistance is active.

These screenshots use simulated devices and sample readings. Select an image to see it at full size.

| Pair your devices | Check the connection |
| --- | --- |
| [![Devices with the KICKR CORE and Zwift Ride selected and separate Connect buttons](docs/setup-pairing.png)](docs/setup-pairing.png) | [![Devices showing both devices connected, 180 W from the trainer and centered handlebars](docs/setup-devices.png)](docs/setup-devices.png) |
| **Controls** | **Resistance & gears** |
| [![Controls showing the left paddle pushed halfway out, the right at rest and Light steering selected](docs/setup-controls.png)](docs/setup-controls.png) | [![Resistance and gears with a 25% grade share, gear 12 of 24 and Stop grade in the header](docs/setup-resistance.png)](docs/setup-resistance.png) |
| **Ride preferences** | **Challenge** |
| [![Ride preferences in Road mode with the default 75 kg rider weight and a three-second power average](docs/setup-preferences.png)](docs/setup-preferences.png) | [![Challenge from the current location to Broadway and West 48th Street in 20 minutes](docs/setup-challenge.png)](docs/setup-challenge.png) |

**Ride preferences** are saved on this Mac. Steering sensitivity, resistance, virtual gears and the challenge apply only to the current session.

## Find your way around New York

Get on a bike in the game. The **GPS** opens on the left with your street, neighborhood and riding direction. You can use it with the keyboard before connecting a trainer.

1. Click **Where to?** Choose a landmark such as Times Square, type a neighborhood or street, or search for a bike station by intersection. Use the arrow keys and **Enter** to choose, or **Esc** to cancel. Search distances are straight-line estimates.
2. Follow the green line. The arrow shows the next maneuver and the distance to it. The bottom row shows the estimated distance left along the route. If you miss a turn, the GPS updates the route from the street you are on. You steer the bike yourself.
3. Click **N** to switch between north up and heading up, **+** or **−** to zoom, or the four corners to see the whole route. Click **×** to end navigation. The chevron minimizes the GPS and restores the game's small map. Click **GPS** to reopen it.

A street search picks the nearest block. Neighborhoods use a center point. Some landmarks use a nearby station indicated in the results. The GPS follows the game's street network and favors bike lanes. If the destination is off the network or there is no connected route, **Direct bearing** points toward the marker. An orange dotted line indicates a direct gap. Obstacles and temporary closures can still block a route.

Routes are for the game only. No device location, map key or separate routing service is needed. The map uses data already loaded by Bike Around NYC, including [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and [Overture Maps Foundation](https://overturemaps.org/). Bike station names come from the game.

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

In the game, click **Connect** to open **Ride setup**. The sidebar shows the current settings and connection status.

1. Close other cycling apps that control the trainer. Pedal briefly and press **Z** on each controller.
2. In **Devices**, click **Scan for devices** and allow Bluetooth access if macOS asks.
3. Select your trainer and click **Connect** next to it. Do the same for the handlebars. If multiple devices look identical, switch off nearby units before pairing. Signal strength alone cannot identify your bike.
4. Check the watts as you pedal. Stop and open **Controls**. Move each paddle independently and check its reading and **Last input**. Push outward to steer and inward to brake.
5. Click **Back to game** and leave the setup tab open. Pedal to move. Switching away from the game releases the virtual controls.

In **Controls**, choose **Steering sensitivity** for this session. **Light** (10%) is the default. Choose **Very light** (5%) to steer with less paddle travel or **Standard** (20%) to require more. Braking stays the same.

**Without the bridge**, expand **Use Chrome Bluetooth instead** in **Devices** and select each device through Chrome. This supports power and steering. Grade simulation and virtual gears require the Mac bridge.

### 3. Read the display

| Display | Meaning |
| --- | --- |
| Power | Trainer watts averaged over three seconds by default. Choose **Instant** to show the latest reading. Throttle always uses the latest reading. |
| Speed | Game speed in km/h with the original mph value underneath. For example, 11 mph displays as 18 km/h. The game reports whole mph, so km/h may jump by two. |
| Grade | Estimated road slope in your direction of travel. A dash means there is no reliable estimate yet. |
| Gear | Visible only with virtual gears enabled. 1 is easiest, 12 is the starting gear and 24 is hardest. |
| Status | The separate control panel shows the connection, braking and steering state. The power icon disconnects the session. |

### 4. Adjust ride preferences

In **Ride preferences**, choose **Road** and set your weight or choose **Direct** and set the power needed for full throttle. The extension saves the mode, both slider values and **Power display** automatically. **Reset ride preferences** restores only these four settings.

**Road** mode uses your weight, a 9 kg bike, rolling resistance and aerodynamic drag to estimate throttle. Its speed target is capped at 40 km/h. The game handles collisions, hills and coasting. **Direct** mode scales throttle against a wattage threshold. At a 250 W threshold, 125 W gives half throttle.

## Optional grade simulation and virtual gears

**This feature changes physical pedal resistance.** It starts off every session. First check that power and steering work with grade simulation off.

- Open **Resistance & gears** in the setup tab. Set **Share of road grade** to **25%** for a gentler first ride, or choose 50% (default) or 100%. Click **Enable grade** and return to the game.
- At 50%, a 4% road climb requests 2% on the trainer. The setup page shows the last grade acknowledged by the trainer. The game overlay shows only the road grade.
- The bridge limits requests to −2% through +3%. Increases are capped at 0.25 percentage points per half second, except that a return to flat can be immediate. Braking, coasting below 10 W, pausing, leaving the game tab or losing valid terrain data requests flat terrain. A flat request still allows rolling and air resistance.
- **Before leaving**, click **Stop grade** from any setup section. Wait for **Grade off**, then use the power icon to disconnect. A lost Bluetooth connection can prevent confirmation. Trainer warnings stay visible across sections. If you see a reset warning, stop pedaling and check the trainer before resuming.

### Shift on the handlebars

1. While stopped, connect the KICKR and handlebars through the Mac bridge. In **Controls**, tap the four shifters one at a time. **Last input** should show **Left shifter −** for either left button and **Right shifter +** for either right button.
2. In **Resistance & gears**, check **Virtual gears** while grade control is off. Choose **0% · Gears only** for consistent terrain or **25%** to start with gentle hills. Click **Enable grade**, then **Back to game**.
3. Start in gear 12. Tap either **left shifter** for an easier gear (−) or either **right shifter** for a harder gear (+). In the game tab use the **+** (or **=**) and **−** keys. Holding a button does not repeat the shift. The setup page also has two shift buttons.
4. Use **Stop grade** to end both resistance features. Enabling virtual gears again starts at 12.

The 24 steps simulate shifting by changing the KICKR's FTMS resistance. Each step adds or subtracts 0.125 percentage points of grade compensation after the road setting, rounded to hundredths and limited to the same −2% to +3% range. At the limits you may feel no further change. The effect requires fresh power and valid terrain while riding, even at 0%. Measured watts still drive game speed. This is an independent simulation with no Zwift connection or direct gear-ratio control.

## Beat the clock

Open **Challenge** in the setup tab. Keep **My location** or choose a start station, then pick a finish at least 80 m away. Try **Broadway & W 48 St** in **20 minutes**. Click **Set challenge**, then **Back to game**.

The timer starts when you return to your bike or ride within 25 m of the selected start. The GPS takes over from free navigation and guides you to the start, then the finish. Minimize it to see the straight-line direction and distance in the timer bar. Ride within 25 m of the finish before time runs out. Pauses count. Large position jumps can invalidate a challenge. Use **Clear challenge** to start over. You can also play with the keyboard.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| No display | Reload the game after loading the extension. Check the exact site address and disable older copies of the extension in this profile. |
| “Extension context invalidated” or **Reload game** | Chrome updated the extension while the game was open. Stop riding and check the trainer if grade simulation was active. Reload the game tab with **⌘R**, then reconnect. |
| Bridge unavailable | Verify the extension ID and rerun the installer as your regular user. Check **System Settings → Privacy & Security → Bluetooth**. |
| Empty device list | Wake the trainer and both controllers. Disconnect other cycling apps. Scan again. Renamed or differently advertised devices may be filtered out. |
| One paddle does not steer | In **Controls**, push each paddle outward, then release. If the percentage moves slightly, try **Very light**. A dash means no reading. If a paddle stays at zero or shows a dash, try the directional pad to steer. Wake both controls with Z and reconnect. |
| No gear indicator | Use the Mac bridge, select **Virtual gears** before enabling grade and wait for trainer confirmation. If the shift buttons do not register, try **+** and **−** in the focused game tab. |
| No response to power | Return focus to the game. Check for fresh watts in setup. After three seconds without power the extension releases throttle. |
| Grade unavailable | Check that the Mac bridge is connected, the trainer sends power and supports the required FTMS controls. Leave simulation off if in doubt. |
| Missing GPS or streets | Get on a bike, unpause the game and look for the **GPS** button. Reload the tab if needed. If the street data is unavailable, you can still select a station for a direct bearing. |
| Missing speed, grade or stations | These come from undocumented game data. A game update may break them. Report the game state and your extension version, with device identifiers removed. |

## Update or uninstall

End the ride first. To update, replace the source in place, rerun the installer if the bridge or extension ID changed, click **Reload** in `chrome://extensions` and reload the game.

To uninstall, run `./scripts/bridge.sh uninstall` from the project root. Remove **Zwift in NY** in `chrome://extensions` and reload the game. See [Privacy](PRIVACY.md) for local files and settings.

## Project

- [Contributing and tests](CONTRIBUTING.md) · [Security and trainer safety](SECURITY.md) · [Privacy](PRIVACY.md)
- [MIT license](LICENSE) for this extension and its bridge. The game, its assets and third-party products remain separate.
- Independent community project. No affiliation with Zwift, Wahoo or the creators of Bike Around NYC.
