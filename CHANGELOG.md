# Changelog

## Unreleased
- Add HomeKit BioFreshPlus mode switches using only the modes reported as supported by the appliance
- Keep BioFreshPlus out of Matter because no accurate device type represents its compartment temperature modes

## Unreleased
- Persist BottleTimer deadline and completion notification in the Homebridge accessory context and restore them after a restart

## 0.4.0
- Add a native Matter dimmable light for PresentationLightControl
- Add a native Matter fan for HydroBreeze with off, low, medium and high modes
- Keep the existing Matter temperature sensors and all HomeKit services unchanged
- Deliberately keep generic appliance modes in HomeKit because Matter has no accurate stateful generic on/off device type for them

## 0.3.0
- Add optional native Matter temperature sensors for each reported appliance zone (Homebridge 2.x with Matter enabled)
- Keep refrigerator setpoints and appliance controls in the existing HomeKit integration; do not misrepresent them as room thermostats

## 0.2.3
- Reset alarm state when relevant control values are missing or disappear from an API response
- Clear BottleTimer timeouts on shutdown and when the timer is cancelled
- Keep the existing accessory and configuration structure

## 0.2.2
- Show "No Response" after 10 minutes without new values

## 0.2.1
- Temperature alarm is a leak sensor so it can send critical alerts

## 0.2.0
- Temperature alarm, door alarm (AutoDoor) and BottleTimer

## 0.1.1
- Detailed documentation in English and German

## 0.1.0
- First version
