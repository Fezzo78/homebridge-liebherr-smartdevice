# homebridge-liebherr-smartdevice

[English](README.md) | **Deutsch**

Inoffizielles Homebridge-Plugin für Liebherr-SmartDevice-Geräte über die Liebherr SmartDevice HomeAPI (Beta).

## Voraussetzungen
- Gerät ist in der Liebherr-SmartDevice-App eingerichtet und im WLAN
- Homebridge 1.8 oder neuer (auch 2.x), Node.js 22, 24 oder 26

## API-Schlüssel
In der SmartDevice-App in den Einstellungen die HomeAPI (Beta) aktivieren und den Schlüssel kopieren. Er wird nur einmal angezeigt.

## Einstellungen
`{ "platform": "LiebherrSmartDevice", "apiKey": "...", "pollSeconds": 30, "language": "de" }`

## In der Home-App
Je nach Gerät: Temperatur je Zone (Thermostat), SuperCool, SuperFrost, Party- und Nachtmodus, Eiswürfelbereiter, MaxIce, Türöffner (Schalter), Präsentationslicht (Lampe), HydroBreeze (Ventilator). BioFreshPlus wird noch nicht unterstützt.

## Gut zu wissen
- Die Werte werden abgefragt, Änderungen erscheinen erst nach etwa 30 Sekunden.
- Der API-Schlüssel steht im Klartext in der `config.json`.

## Unterstützung
Freiwillig: [PayPal](https://paypal.me/FrancescoFerme). Keine Verbindung zu Liebherr. Nutzung auf eigene Gefahr.
