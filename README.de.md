# homebridge-liebherr-smartdevice

[![certified-by-homebridge](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/homebridge/plugins/latest/assets/badges/homebridge-liebherr-smartdevice.json&style=flat&logo=homebridge&logoColor=white&label=)](https://github.com/homebridge/plugins/wiki/Certified-by-Homebridge)

[English](README.md) | **Deutsch**

Inoffizielles Homebridge-Plugin, das Liebherr-SmartDevice-Kühlschränke, -Gefriergeräte und -Weinschränke in Apple Home einbindet, über die Liebherr SmartDevice HomeAPI (Beta, Cloud).

## Voraussetzungen
- Liebherr-Gerät ist in der SmartDevice-App eingerichtet und im WLAN
- Ein HomeAPI-Schlüssel
- Homebridge 1.8 oder neuer (auch 2.x), Node.js 22, 24 oder 26
- Internetverbindung

## Installation
In der Homebridge-Oberfläche unter **Plugins** nach `homebridge-liebherr-smartdevice` suchen und auf **Installieren** klicken.

## API-Schlüssel holen
In der SmartDevice-App in den Einstellungen die HomeAPI (Beta) aktivieren, den Schlüssel erzeugen und kopieren. Er wird nur einmal angezeigt. Ein neuer Schlüssel macht den alten ungültig.

## Einstellungen
| Feld | Schlüssel | Bedeutung |
|---|---|---|
| Name | `name` | Name der Plattform (Standard: Liebherr) |
| API-Schlüssel | `apiKey` | Pflichtfeld |
| Abfrageintervall | `pollSeconds` | Sekunden zwischen Aktualisierungen, mindestens 30 (Standard) |
| Sprache | `language` | `en` (Standard) oder `de`: Namen und Log-Meldungen |

Manueller Eintrag in der `config.json`:

```json
{ "platform": "LiebherrSmartDevice", "apiKey": "DEIN-SCHLUESSEL", "pollSeconds": 30, "language": "de" }
```

## Beta-Test: Diagnose des Türalarms

Diese Vorabversion protokolliert einmalig je Steuerung die Namen, Typen und ausgewählte nicht-sensible Statusfelder, die von der HomeAPI geliefert werden. Sie legt noch keinen Türsensor an. Bitte stelle zum Testen die relevanten Logzeilen mit `[Beta-Diagnose]` bereit. API-Schlüssel und Zugangsdaten werden nicht protokolliert.

Dies ist eine Diagnose-Beta zur Ermittlung der vom Gerät bereitgestellten Tür-/Alarmdaten und noch nicht die stabile Funktionsversion 0.1.3.

## Das siehst du in der Home-App
Jedes Gerät ist ein Zubehör. Angelegt werden nur die Funktionen, die dein Gerät meldet.

| Funktion | Typ in Home | Hinweis |
|---|---|---|
| Temperatur je Zone | Thermostat (nur Kühlen) | Zeigt und setzt die Solltemperatur |
| SuperCool, SuperFrost | Schalter | |
| Partymodus, Nachtmodus | Schalter | |
| Eiswürfelbereiter, MaxIce | Schalter | MaxIce nur, falls unterstützt |
| Tür öffnen | Schalter | Geräte mit automatischer Türöffnung |
| Präsentationslicht | Lampe | Helligkeit einstellbar |
| HydroBreeze | Ventilator | Aus, niedrig, mittel, hoch |

Dienste können in der Home-App umbenannt werden, die Namen bleiben nach einem Neustart erhalten. Ein späterer Sprachwechsel benennt vorhandene Dienste nicht um.

## Einschränkungen
- BioFreshPlus wird noch nicht unterstützt.
- Keine Tür- oder Temperaturalarme.
- Die Werte werden abgefragt, Änderungen von außen erscheinen verzögert.
- Die HomeAPI ist eine Beta und kann sich ändern.

## Fehlersuche
- **Kein Gerät gefunden:** In der SmartDevice-App prüfen, ob das Gerät online ist. Nur verbundene Geräte werden geliefert.
- **API-Schlüssel abgelehnt:** Nach drei Ablehnungen in Folge stoppt das Plugin. Neuen Schlüssel erzeugen, eintragen und Homebridge neu starten.
- **HTTP 429:** Zu viele Anfragen. Das Plugin wartet 5 Minuten. Andere Programme mit demselben Konto können beitragen; Abfrageintervall erhöhen.

Gibt es 10 Minuten keine neuen Werte (Gerät oder Cloud offline), zeigt die Home-App „Keine Antwort“.

## Datenschutz
Das Plugin verbindet sich nur mit `home-api.smartdevice.liebherr.com`. Der API-Schlüssel steht im Klartext in der `config.json`.

## Unterstützung
Freiwillig: [PayPal](https://paypal.me/FrancescoFerme). Probleme: [GitHub-Issues](https://github.com/Fezzo78/homebridge-liebherr-smartdevice/issues)

## Haftungsausschluss
Keine Verbindung zu Liebherr. Liebherr und SmartDevice sind Marken ihrer Inhaber. Nutzung auf eigene Gefahr.
