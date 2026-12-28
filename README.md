# homebridge-liebherr-smartdevice

**English** | [Deutsch](README.de.md)

Unofficial Homebridge plugin for Liebherr SmartDevice appliances, using the Liebherr SmartDevice HomeAPI (beta).

## Requirements
- An appliance connected to Wi-Fi in the Liebherr SmartDevice app
- Homebridge 1.8 or newer (including 2.x) and Node.js 22, 24 or 26

## API key
In the SmartDevice app open the settings, activate the HomeAPI (beta) and copy the key. It is shown only once.

## Settings
`{ "platform": "LiebherrSmartDevice", "apiKey": "...", "pollSeconds": 30, "language": "en" }`

## In the Home app
Depending on the appliance: temperature per zone (thermostat), SuperCool, SuperFrost, party and night mode, ice maker, MaxIce, door opener (switches), presentation light (light), HydroBreeze (fan). BioFreshPlus is not supported yet.

## Good to know
- Values are polled, so changes can take 30 seconds or more to appear.
- The API key is stored in plain text in `config.json`.

## Support
Voluntary: [PayPal](https://paypal.me/FrancescoFerme). Not affiliated with Liebherr. Use at your own risk.
