<h1 align="center">PHEV Cluster + HUD</h1>

<p align="center">Instrument cluster and head-up display themes for BMWs with iDrive 7 (MGU), made first of all for the eDrive plug-in hybrids.<br>Built on <a href="https://github.com/bimmer-lab/apps">bimmer-lab/apps</a>.</p>

<p align="center"><img src="docs/images/phev-modes-horizon.png" width="900" alt="The Horizonte theme in Electric, Hybrid, Sport and Charging"></p>

> **First drive done, fixes not yet.** Version 0.1.0 ran in a 2022 330e and showed several faults: missing drawings, dark boxes, the album in place of the song's title, and air conditioning counted as the electric motor. Version 0.2.0 fixed those, but on the road bars dropped out, covers came late and the gauges were not smooth. Versions 0.2.1 and 0.2.2 are meant to fix that and have only run on the test bench. The pictures are from the bench, with made-up values.

## Which cars

| Car | What you get |
| --- | --- |
| **330e, 530e, X3 30e, 545e, 745e, X5 45e** | Everything below. Pick your car in **Settings, Car**, so the power gauges use the right scale. |
| **Other BMWs with iDrive 7** | Pick **Not a hybrid**. The hybrid themes work with the engine alone, and electric readings show `--`. The themes from the original project, such as GT3, M, Sport and Dyno, don't need a battery and suit these cars better. |

The project started with a 2022 330e. The battery's power reading has answered on that car. It may differ on other models.

## What is in it

- **One app for both displays.** The HUD goes with the cluster's theme, in every drive mode, unless you give it a layout of its own.
- **22 cluster themes for a plug-in hybrid**, each with its own Electric, Hybrid, Sport and Charging screens. They change with the car's drive mode, and when you plug in.
- **19 matching HUD layouts.** The four tile themes share one.
- **Both motors:** electric and petrol power, total power, battery charge, electric range and recovered energy.
- **The song's title and artist** on nearly every theme and every hybrid HUD layout, with the album cover on most cluster themes.
- **Tiles you can change:** in the tile themes, you pick what each tile shows, separately for each mode.
- **Waze map window** in most themes, in some or all modes. While there is no map, it shows where the power is going.
- **Portuguese, English and Spanish.** Portuguese is the default. Theme names in the menus are in Portuguese.

The original themes (GT3, M, Dyno, Rally and the others) are still here. The holiday editions were removed.

## The eDrive theme

This is the default. One arc covers both motors: charging below 0, the electric motor's share in blue, both motors up to 100%, and the eBOOST zone past that.

<p align="center"><img src="docs/images/phev-theme.png" width="900" alt="The eDrive theme in Electric, Hybrid, Sport and Charging"></p>

## Large map

The Waze map fills the panel, with the power and speed gauges over it. In Sport the rev counter moves to the middle, with a green band at the shift point. Without a map, the space shows where the power is going.

<p align="center"><img src="docs/images/phev-bigmap.png" width="900" alt="The Large map theme in Electric, eBOOST, Sport and Charging, over a drawn map"></p>

The map in these pictures is a stand-in. With Maps on cluster 0.18 or newer, this theme asks the phone for a 1632x590 map, or 900x590 in Sport, so nothing is enlarged. Connect the phone again after installing, because it only learns the new sizes when it connects. Older versions enlarge one 1088x480 picture, which looks soft. The sharper map has not been checked on a car yet.

## All the other themes

| In the menu | In English | What it looks like |
| --- | --- | --- |
| Mapa grande | Large map | The Waze map over the whole panel, with two round gauges on it |
| Blocos | Tiles | Tiles with trend lines, and a large gear tile in Sport |
| Blocos com mapa | Tiles with map | The same style around the Waze map |
| Blocos completo | Full tiles | A full wall of tiles, with a G-meter in Sport |
| Blocos com música | Tiles with music | Tiles around the song |
| Dois mostradores | Two dials | Classic dials with needles, and small battery and fuel gauges; Sport puts a cream rev counter in the middle |
| Luzes de troca | Shift lights | A wide segmented arc |
| Horizonte | Horizon | Thin lines; in Sport the rev counter rises like a sun |
| Viagem | Trip | A calm blue for long drives, with a G-meter in Sport |
| Pista | Race track | A race dash, with a 0-100 km/h (or 0-60 mph) timer in Sport |
| Fluxo | Flow | Bands of power run from the battery and the engine into the total; in Sport both motors meet in the middle |
| Música | Music | The song first, with the speed on a sound wave; Sport turns the revs into an equalizer |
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
<summary><b>See the other 20 in every mode</b></summary>
<br>
<p align="center"><img src="docs/images/phev-all-themes.png" width="900" alt="Twenty themes in Electric, Hybrid, Sport and Charging"></p>
</details>

## Drive modes

Each mode can have its own theme on the cluster. The HUD follows it. To choose the HUD's layouts yourself, tap **HUD** at the top left of the app's page and pick one. **Same theme as the cluster** goes back to following.

On a plug-in hybrid:

| Mode | Until you choose a theme for it |
| --- | --- |
| Hybrid (and Adaptive) | eDrive |
| Electric | Same as Hybrid |
| Battery Control | Same as Hybrid |
| Sport | eDrive |
| XtraBoost (the car's Sport Plus signal) | Same as Sport |
| Eco Pro (Hybrid Eco Pro) | eDrive |
| Charging (plugged in, in P) | Same as the mode |

There is no Comfort on a hybrid: Hybrid is the everyday mode. With **Not a hybrid** set, the modes are Comfort (and Adaptive), Sport, Sport Plus and Eco Pro.

Even with one theme everywhere, the hybrid themes redraw themselves for Electric, Hybrid, Sport and Charging. XtraBoost uses the Sport screen, and Eco Pro and Battery Control use the Hybrid screen, each with its own name shown in most themes.

## eBOOST and full power

The eDrive and Mapa grande themes, and their HUD layouts, have an **eBOOST** zone past 100%, like BMW's own power gauge. It lights up while the accelerator is pressed all the way, past the click, and the electric motor is pushing together with the engine. It goes out when that extra push ends.

- **The click** is not a signal of its own, so the app reads the accelerator's position. The first time you floor it, the app learns how high your pedal goes. Until then, the zone can light a little before the click.
- **100% is your car's own full power, not BMW's figure.** It starts at BMW's figure and moves up when the car holds more than that, so a tuned car gets the right scale after a few hard pulls. The eBOOST push is left out. You can also set the figure in **Settings, Full power (100%)**, or start over with **Forget the learned full power**.
- **Prefer hp or kW?** Change **Settings, Power on the eBOOST gauges**.

## Head-up display

Each theme below is shown in Hybrid (left) and Sport (right). In Sport the gear is much larger, next to the revs and the total power. BMW's own speed and signs keep their place.

<p align="center"><img src="docs/images/phev-huds.png" width="900" alt="Seventeen HUD layouts in Hybrid and Sport"></p>

## What still needs a car

- **Electric power (kW)** answered on a 2022 330e, but came and went while two apps asked for it. One app asks now. Because the battery also feeds the air conditioning, the app learns that draw while the car stands and leaves it out. If the car doesn't answer, the reading shows `--`, and so does total power.
- **The song's title and the cover.** CarPlay's own two lines are the artist and the album, so the app now reads the title and the cover from the car's media player. Neither has been seen on a car yet. Without a cover, a music note is shown.
- **eBOOST** needs the accelerator's position and the battery's power. If either one doesn't answer, the zone never lights up. Neither has been confirmed on a car with these apps.
- **Electric range** is an estimate: the battery charge times the "electric range when full" setting (40 km by default). Set it to your car's own range.
- **Tyre pressure and temperature** have not been checked on a plug-in hybrid.
- **Charging** is noticed from the battery's power, so it needs the reading above. Whether the screens stay on while the car charges is also unknown.
- **Turn arrows on the HUD** come from BMW's own navigation, not from Waze.

## Install

You need an iDrive 7 (MGU) head unit with the community MGU Store.

1. Install **cluster-render** first, from the `robertnisipeanu/idrive-apps` Store source. The apps draw through it. Use version 0.10.0 or newer for the sharp Waze map (0.8.2 is enough for the map window).
2. In the Store, go to **Settings, Add source** and enter **`ghidorsi/bmw-330e-themes`**.
3. Install **PHEV Cluster + HUD**. If you had version 0.1.0, it updates PHEV Cluster and keeps its settings. **Remove the old PHEV HUD app**, which is now part of this one. It has its own app id, so it installs next to bimmer-lab's Cluster Themes and HUD Widgets: pick **Off** in those.
4. For Waze on the cluster, also install robertnisipeanu's **Maps on cluster**, 0.18 or newer.
5. Open the app from the center screen's apps menu. Tap a drive mode, then tap the theme you want for it (see [Drive modes](#drive-modes)).
6. Set your car, language, "electric range when full" and time zone in **Settings**.

## Try it on a Mac

```sh
node bench/server.js    # the cluster: http://localhost:8078, the HUD: http://localhost:8078/?view=hud
```

See [docs/DEVELOPING.md](docs/DEVELOPING.md) for how the project works.

| To change | Edit | Then run |
| --- | --- | --- |
| Cluster layouts | `tools/gen_themes.py` | `python3 tools/gen_themes.py` |
| HUD layouts | `tools/gen_themes_hud.py` | `python3 tools/gen_themes_hud.py` |
| The eDrive theme | `tools/gen_e330.py`, `tools/gen_e330_hud.py` | the same file, with `python3` |
| Map window sizes | "mapLayout" in the layouts | `node tools/map_layouts.js` |
| Colours | `shared/phev_themes.js` | |
| Gauges | `shared/pieces.js` | |
| Words | `shared/lang.js` | |
| Hybrid readings and each car's power | `shared/ev.js` | |

More about the app: [the cluster](apps/phev_cluster/README.md) and [the HUD](apps/phev_cluster/HUD.md). Version history is in [CHANGELOG.md](CHANGELOG.md).

## Use at your own risk

These are unofficial hobby apps. They are not made, approved or supported by BMW, and the people who wrote them are not responsible for anything that happens to your car or to you while using them.

- Installing apps that don't come from BMW is at your own risk and may affect your warranty.
- The apps only read data from the car. They never write to or change any control unit.
- Themes draw over BMW's own displays. Don't rely on them for safety, and always follow BMW's own warnings. If anything looks wrong, pick Off and BMW's display comes back.
- Don't set up or change the apps while driving. Keep your eyes on the road.
- The apps are provided as is, without any warranty, under the MIT licence.

## Credits

- [bimmer-lab/apps](https://github.com/bimmer-lab/apps): the project this one is forked from, including the drawing engine, the test bench and the original themes.
- [cauliflowermossgrape/idrive7-apps](https://github.com/cauliflowermossgrape/idrive7-apps): the MGU App Kit (MIT) the apps are built on, and the Redline app that the shift scoring and the hybrid battery's power reading (`shared/ev.js`) come from (Redline's HUD by [@biscotit](https://github.com/biscotit)).
- [robertnisipeanu/idrive-apps](https://github.com/robertnisipeanu/idrive-apps): cluster-render, which draws on the HUD and the cluster, and Maps on cluster, with the map sizes an app can ask for.
- [Hyperionism/idrive7-cockpit-plus](https://github.com/Hyperionism/idrive7-cockpit-plus) (GPL-3.0): how the car names a song's title and cover. No code was taken.
- Typefaces: Barlow, Michroma, Orbitron, Outfit and DSEG (SIL Open Font License).

## Licence

MIT, see [LICENSE](LICENSE). Third-party parts are listed in the app's `NOTICE`.
