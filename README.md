# homebridge-liebherr-smartdevice

[![certified-by-homebridge](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/homebridge/plugins/latest/assets/badges/homebridge-liebherr-smartdevice.json&style=flat&logo=homebridge&logoColor=white&label=)](https://github.com/homebridge/homebridge/wiki/Certified-Plugins)

> Version 0.4.0: Adds native Matter support for reported appliance temperatures, the dimmable presentation light and HydroBreeze fan. Existing HomeKit services remain unchanged.


**English** | [Deutsch](README.de.md)

Unofficial Homebridge plugin that brings Liebherr SmartDevice refrigerators, freezers and wine cabinets into Apple Home, using the Liebherr SmartDevice HomeAPI (beta, cloud).

## Requirements
- A Liebherr appliance set up in the SmartDevice app and connected to Wi-Fi
- A HomeAPI key
- Homebridge 1.8 or newer (including 2.x) and Node.js 22, 24 or 26
- An internet connection

## Installation
In the Homebridge UI open **Plugins**, search for `homebridge-liebherr-smartdevice` and click **Install**.

## Getting the API key
In the SmartDevice app open the settings and activate the HomeAPI (beta), then generate and copy the key. It is shown only once. Creating a new key invalidates the old one.

## Settings
| Field | Key | Meaning |
|---|---|---|
| Name | `name` | Platform name (default: Liebherr) |
| HomeAPI key | `apiKey` | Required |
| Polling interval | `pollSeconds` | Seconds between updates, at least 30 (default) |
| Language | `language` | `en` (default) or `de`: names and log messages |

Manual `config.json` entry:

```json
{ "platform": "LiebherrSmartDevice", "apiKey": "YOUR-KEY", "pollSeconds": 30, "language": "en" }
```

## What you see in the Home app
Each appliance is one accessory. Only the functions your appliance reports are created.

| Function | Type in Home | Notes |
|---|---|---|
| Temperature per zone | Thermostat (cooling only) | Shows and sets the target temperature |
| SuperCool, SuperFrost | Switch | |
| Party mode, Night mode | Switch | |
| Ice maker, MaxIce | Switch | MaxIce only if supported |
| Open door | Switch | Appliances with automatic door opening |
| Presentation light | Light | Brightness adjustable |
| HydroBreeze | Fan | Off, low, medium, high |
| BioFreshPlus | Mode switches | Only modes reported as supported by the appliance; the active mode is shown as on |

You can rename services in the Home app; names are kept after a restart. Changing the language later does not rename existing services.

## Matter (Homebridge 2.x)
When Matter is enabled for the bridge hosting this platform, each reported appliance temperature zone is published as a read-only Matter Temperature Sensor. PresentationLightControl is exposed as a dimmable Matter light, and HydroBreezeControl as a Matter fan with off, low, medium and high modes. Only controls actually reported by the appliance are created. The refrigerator target temperature is not exposed as a room thermostat. On/off appliance modes such as SuperCool and SuperFrost remain in HomeKit because Matter has no suitable stateful generic on/off device type for these functions; the plugin deliberately avoids publishing them under a misleading light-switch or outlet type. Matter is optional and does not affect Homebridge 1.8 installations or bridges without Matter enabled.

## Alarms and BottleTimer
The temperature alarm is a leak sensor, because Apple allows critical alerts only for safety sensors; the message therefore mentions a leak. Door alarm and BottleTimer are motion sensors. Enable notifications (and critical alerts) in the Home app.

| Key | Default | Meaning |
|---|---|---|
| `temperatureAlarmMargin` | 3 | Degrees Celsius above target, 0 = off |
| `temperatureAlarmMinutes` | 30 | Delay |
| `doorAlarmMinutes` | 5 | AutoDoor only, 0 = off |
| `bottleTimerMinutes` | 30 | The switch starts the timer, 0 = off |

## Limitations
- BioFreshPlus is exposed as selectable HomeKit mode switches when the API reports a BioFreshPlusControl and its supported modes. No generic Matter device is created for this function.
- The API reports no alarms. The plugin calculates them, so they do not replace the warnings of the appliance and the SmartDevice app. The door alarm works with AutoDoor only.
- The BottleTimer runs inside the plugin and is not synchronised with the appliance. Its remaining time and short completion notification are stored with the Homebridge accessory and restored after a Homebridge restart.
- Values are polled, so changes made elsewhere appear after a delay.
- The HomeAPI is in beta and may change.

## Troubleshooting
- **No appliance found:** check in the SmartDevice app that the appliance is online. Only connected appliances are returned.
- **API key rejected:** after three rejections in a row the plugin stops. Create a new key, enter it and restart Homebridge.
- **HTTP 429:** too many requests. The plugin waits 5 minutes. Other tools using the same account can contribute; increase the polling interval.

If there are no new values for 10 minutes (appliance or cloud offline), the Home app shows "No Response".

## Privacy
The plugin only contacts `home-api.smartdevice.liebherr.com`. The API key is stored in plain text in `config.json`.

## Support
Voluntary: [PayPal](https://paypal.me/FrancescoFerme). Problems: [GitHub issues](https://github.com/Fezzo78/homebridge-liebherr-smartdevice/issues)

## Disclaimer
Not affiliated with Liebherr. Liebherr and SmartDevice are trademarks of their owners. Use at your own risk.
