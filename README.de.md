# homebridge-liebherr-smartdevice

[![certified-by-homebridge](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/homebridge/plugins/latest/assets/badges/homebridge-liebherr-smartdevice.json&style=flat&logo=homebridge&logoColor=white&label=)](https://github.com/homebridge/homebridge/wiki/Certified-Plugins)

> Version 0.4.0: Ergänzt native Matter-Unterstützung für gemeldete Gerätetemperaturen, das dimmbare Präsentationslicht und den HydroBreeze-Ventilator. Die vorhandenen HomeKit-Dienste bleiben unverändert.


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
| BioFreshPlus | Modusschalter | Nur vom Gerät gemeldete Modi; der aktive Modus wird als eingeschaltet angezeigt |

Dienste können in der Home-App umbenannt werden, die Namen bleiben nach einem Neustart erhalten. Ein späterer Sprachwechsel benennt vorhandene Dienste nicht um.

## Matter (Homebridge 2.x)
Wenn Matter für die Bridge aktiviert ist, auf der diese Plattform läuft, wird jede gemeldete Temperaturzone als schreibgeschützter Matter-Temperatursensor bereitgestellt. PresentationLightControl wird als dimmbares Matter-Licht und HydroBreezeControl als Matter-Ventilator mit Aus, niedrig, mittel und hoch bereitgestellt. Es werden nur Funktionen angelegt, die das Gerät tatsächlich meldet. Die Solltemperatur wird nicht als Raumthermostat ausgegeben. Ein/Aus-Gerätemodi wie SuperCool und SuperFrost bleiben in HomeKit, da Matter keinen passenden zustandsbehafteten generischen Ein/Aus-Gerätetyp für solche Funktionen bietet. Das Plugin vermeidet bewusst, sie fälschlich als Lichtschalter oder Steckdose darzustellen. Matter ist optional und hat keinen Einfluss auf Homebridge 1.8 oder Bridges ohne aktiviertes Matter.

## Alarme und BottleTimer
Der Temperaturalarm ist ein Wassersensor, weil Apple kritische Meldungen nur für Sicherheitssensoren erlaubt; die Meldung spricht deshalb von einem Leck. Türalarm und BottleTimer sind Bewegungssensoren. Aktiviere in der Home-App die Mitteilungen (und kritischen Hinweise).

| Schlüssel | Standard | Bedeutung |
|---|---|---|
| `temperatureAlarmMargin` | 3 | Grad Celsius über Soll, 0 = aus |
| `temperatureAlarmMinutes` | 30 | Verzögerung |
| `doorAlarmMinutes` | 5 | Nur AutoDoor, 0 = aus |
| `bottleTimerMinutes` | 30 | Schalter startet den Timer, 0 = aus |

## Einschränkungen
- BioFreshPlus wird als auswählbare HomeKit-Modi angezeigt, wenn die API BioFreshPlusControl samt unterstützten Modi meldet. Dafür wird kein unpassender Matter-Gerätetyp erzeugt.
- Die API meldet keine Alarme. Das Plugin berechnet sie selbst, sie ersetzen nicht die Warnungen am Gerät und in der SmartDevice-App. Der Türalarm geht nur mit AutoDoor.
- Der BottleTimer läuft im Plugin und ist nicht mit dem Gerät abgeglichen. Restlaufzeit und kurze Fertigmeldung werden beim Homebridge-Zubehör gespeichert und nach einem Neustart wiederhergestellt.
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
