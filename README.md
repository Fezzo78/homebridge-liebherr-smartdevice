# homebridge-liebherr-smartdevice

[![certified-by-homebridge](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/homebridge/plugins/latest/assets/badges/homebridge-liebherr-smartdevice.json&style=flat&logo=homebridge&logoColor=white&label=)](https://github.com/homebridge/plugins/wiki/Certified-by-Homebridge)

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

## Beta testing: door-alarm diagnostics

This pre-release logs the names, types and selected non-sensitive status fields of controls returned by the HomeAPI, once per control. It does not create a door sensor yet. Please share the relevant `[Beta-Diagnose]` log lines when testing. API keys and credential-like fields are never logged.

This is a diagnostic beta for identifying the door/alarm data exposed by your appliance. It is not the stable 0.1.3 feature release.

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

You can rename services in the Home app; names are kept after a restart. Changing the language later does not rename existing services.

## Limitations
- BioFreshPlus is not supported yet.
- No door or temperature alarms.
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
