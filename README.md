<h1 align="center">BMW 330e Themes</h1>

<p align="center">Instrument cluster and head-up display themes for the BMW 330e plug-in hybrid with iDrive 7 (MGU).<br>A fork of <a href="https://github.com/bimmer-lab/apps">bimmer-lab/apps</a>.</p>

<p align="center"><img src="docs/images/330e-modes-horizon.png" width="900" alt="The Horizonte theme in Electric, Hybrid, Sport and Charging"></p>

> **Not run in a car yet.** Everything here has only been tested on the Mac test bench. The pictures are from the bench, with made-up values.

## What this fork adds

- **21 cluster themes for a plug-in hybrid**, each with its own Electric, Hybrid, Sport and Charging screens. They change with the car's drive mode, and when you plug in.
- **18 matching HUD layouts.** The four tile themes share one.
- **Both motors:** electric and petrol power, total power, battery charge, electric range and recovered energy.
- **The song's title and artist** on nearly every theme and on every HUD layout.
- **Tiles you can change:** in the tile themes, you pick what each tile shows, separately for each mode.
- **Waze map window** in most themes, in some or all modes. While there is no map, it shows where the power is going.
- **Portuguese, English and Spanish.** Portuguese is the default. Theme names in the menus are in Portuguese.

The original themes (GT3, M, Dyno, Rally and the others) are still here. The holiday editions were removed.

## The 330e theme

This is the default. One arc covers both motors: charging, electric power up to the electric motor's limit at the top, then full power.

<p align="center"><img src="docs/images/330e-theme.png" width="900" alt="The 330e theme in Electric, Hybrid, Sport and Charging"></p>

## All the other themes

| In the menu | In English | What it looks like |
| --- | --- | --- |
| Blocos | Tiles | Tiles with trend lines, and a large gear tile in Sport |
| Blocos com mapa | Tiles with map | The same style around the Waze map |
| Blocos completo | Full tiles | A full wall of tiles, with a G-meter in Sport |
| Blocos com música | Tiles with music | Tiles around the song |
| Dois mostradores | Two dials | Classic round dials; Sport puts a large rev counter in the middle |
| Luzes de troca | Shift lights | A wide segmented arc |
| Horizonte | Horizon | Thin lines; in Sport the rev counter rises like a sun |
| Viagem | Trip | A calm blue for long drives, with a G-meter in Sport |
| Pista | Race track | A race dash, with a 0-100 km/h (or 0-60 mph) timer in Sport |
| Fluxo | Flow | Battery, wheels and engine; in Sport both motors meet in the middle |
| Música | Music | The song first; Sport turns the revs into an equalizer |
| Noite | Night | Red and amber only while driving |
| Calma | Calm | As little as possible |
| Anos 80 | The 80s | Seven-segment digits and a stepped rev curve |
| Lâminas | Blades | Two curved blades that fill with power |
| Vinil | Vinyl | A record that turns with your speed |
| Estrada | Road | A road whose edges fill with power |
| Fita | Tape | Number tapes that slide past a mark |
| Eclipse | Eclipse | A glowing ring that gets brighter with power |
| Meu carro | My car | The car from above, with its motors, battery and tyres |

The road and the car are drawings. Nothing around the car is measured, so no driving assistance is needed.

<details>
<summary><b>See all 20 in every mode</b></summary>
<br>
<p align="center"><img src="docs/images/330e-all-themes.png" width="900" alt="Twenty themes in Electric, Hybrid, Sport and Charging"></p>
</details>

## Head-up display

Each theme below is shown in Hybrid (left) and Sport (right). In Sport the gear is much larger, next to the revs and the total power. BMW's own speed and signs keep their place.

<p align="center"><img src="docs/images/330e-huds.png" width="900" alt="Seventeen HUD layouts in Hybrid and Sport"></p>

## What still needs a car

- **Electric power (kW)** has not been confirmed on a 330e. The method has been seen working on an X5 45e. If the car doesn't answer, the reading shows `--`, and so does total power.
- **Electric range** is an estimate: the battery charge times the "electric range when full" setting (40 km by default).
- **Tyre pressure and temperature** have not been checked on a 330e.
- **Turn arrows on the HUD** come from BMW's own navigation, not from Waze.
- **Album covers** are not available. A music note is shown instead.

## Install

You need an iDrive 7 (MGU) head unit with the community MGU Store.

1. Install **cluster-render** first, from the `robertnisipeanu/idrive-apps` Store source. The apps draw through it. Use version 0.8.2 or newer for the Waze map window.
2. In the Store, go to **Settings, Add source** and enter **`ghidorsi/bmw-330e-themes`**.
3. Install **Cluster Themes** and **HUD Widgets** from this source. They use the same app ids as the bimmer-lab originals, so use one version or the other, not both.
4. For Waze on the cluster, also install robertnisipeanu's **Maps on cluster**.
5. Open each app from the center screen's apps menu to choose a theme. A theme is saved for each drive mode, so to use the same one everywhere, pick it for Comfort, Sport and Eco Pro.
6. Set your time zone, language and "electric range when full" in **Settings**.

Installing from this fork has not been tried yet.

## Try it on a Mac

```sh
node bench/server.js cluster_themes    # the cluster; open http://localhost:8078
node bench/server.js                   # the HUD
```

See [docs/DEVELOPING.md](docs/DEVELOPING.md) for how the project works.

| To change | Edit | Then run |
| --- | --- | --- |
| Cluster layouts | `tools/gen_themes.py` | `python3 tools/gen_themes.py` |
| HUD layouts | `tools/gen_themes_hud.py` | `python3 tools/gen_themes_hud.py` |
| The 330e theme | `tools/gen_e330.py`, `tools/gen_e330_hud.py` | the same file, with `python3` |
| Colours | `shared/phev_themes.js` | |
| Gauges | `shared/pieces.js` | |
| Words | `shared/lang.js` | |
| Hybrid readings | `shared/ev.js` | |

More about each app: [Cluster Themes](apps/cluster_themes/README.md) and [HUD Widgets](apps/idrive_hud_widgets/README.md). Version history is in [CHANGELOG.md](CHANGELOG.md).

## Use at your own risk

These are unofficial hobby apps. They are not made, approved or supported by BMW, and the people who wrote them are not responsible for anything that happens to your car or to you while using them.

- Installing apps that don't come from BMW is at your own risk and may affect your warranty.
- The apps only read data from the car. They never write to or change any control unit.
- Themes draw over BMW's own displays. Don't rely on them for safety, and always follow BMW's own warnings. If anything looks wrong, pick Off and BMW's display comes back.
- Don't set up or change the apps while driving. Keep your eyes on the road.
- The apps are provided as is, without any warranty, under the MIT licence.

## Credits

- [bimmer-lab/apps](https://github.com/bimmer-lab/apps): the project this is built on, including the drawing engine, the test bench and the original themes.
- [cauliflowermossgrape/idrive7-apps](https://github.com/cauliflowermossgrape/idrive7-apps): the MGU App Kit (MIT) the apps are built on, and the Redline app that the shift scoring and the hybrid battery's power reading (`shared/ev.js`) come from (Redline's HUD by [@biscotit](https://github.com/biscotit)).
- [robertnisipeanu/idrive-apps](https://github.com/robertnisipeanu/idrive-apps): cluster-render, which draws on the HUD and the cluster, and Maps on cluster.
- Typefaces: Barlow, Michroma, Orbitron, Outfit and DSEG (SIL Open Font License).

## Licence

MIT, see [LICENSE](LICENSE). Third-party parts are listed in each app's `NOTICE`.
