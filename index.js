'use strict';
const { Cloud } = require('./cloud');

const PLUGIN = 'homebridge-liebherr-smartdevice';
const PLATFORM = 'LiebherrSmartDevice';

const TEXT = {
  en: {
    missing: 'API key missing, plugin is inactive.', found: 'Found', none: 'No connected appliance found',
    fatal: 'No further requests. Create a new API key and restart Homebridge.', retry: 'retrying in 5 minutes',
    appliance: 'Appliance', temperature: 'Temperature', superfrost: 'SuperFrost', supercool: 'SuperCool',
    partymode: 'Party mode', nightmode: 'Night mode', icemaker: 'Ice maker', maxice: 'Max ice', autodoor: 'Open door',
    presentationlight: 'Light', hydrobreeze: 'HydroBreeze', top: 'top', middle: 'middle', bottom: 'bottom',
  },
  de: {
    missing: 'API-Schlüssel fehlt, Plugin ist inaktiv.', found: 'Gefunden', none: 'Kein verbundenes Gerät gefunden',
    fatal: 'Keine weiteren Anfragen, bitte neuen API-Schlüssel erzeugen und Homebridge neu starten.', retry: 'neuer Versuch in 5 Minuten',
    appliance: 'Kühlgerät', temperature: 'Temperatur', superfrost: 'SuperFrost', supercool: 'SuperCool',
    partymode: 'Partymodus', nightmode: 'Nachtmodus', icemaker: 'Eiswürfelbereiter', maxice: 'MaxIce', autodoor: 'Tür öffnen',
    presentationlight: 'Licht', hydrobreeze: 'HydroBreeze', top: 'oben', middle: 'mitte', bottom: 'unten',
  },
};
// Ohne neue Werte seit dieser Zeit zeigt Home „Keine Antwort“.
const STALE_MS = 600000;
const BREEZE = ['OFF', 'LOW', 'MEDIUM', 'HIGH'];

const celsius = (v, unit) => (unit === '°F' ? Math.round(((v - 32) * 5) / 9 * 10) / 10 : v);
const native = (c, unit) => Math.round(unit === '°F' ? (c * 9) / 5 + 32 : c);

class Platform {
  constructor(log, config, api) {
    this.log = log;
    this.config = config || {};
    this.api = api;
    this.cached = new Map();
    this.units = new Map();
    this.seen = new Map();
    this.diagnosedControls = new Set();
    this.t = TEXT[this.config.language] || TEXT.en;
    if (!this.config.apiKey) {
      log.warn(this.t.missing);
      return;
    }
    this.cloud = new Cloud(String(this.config.apiKey).trim());
    api.on('didFinishLaunching', () => {
      this.started = Date.now();
      this.watchdog = setInterval(() => this.checkStale(), 30000);
      this.run();
    });
    api.on('shutdown', () => {
      clearTimeout(this.timer);
      clearInterval(this.watchdog);
    });
  }

  configureAccessory(accessory) {
    this.cached.set(accessory.UUID, accessory);
  }

  // Eine gemeinsame Schleife: hält das Abfragelimit der Beta-API ein.
  async run() {
    let wait = 300;
    try {
      // Die API liefert nur verbundene Geräte: jede Runde neu lesen, nichts löschen.
      this.devices = await this.cloud.api('devices');
      if (!this.devices.length && !this.warned) this.log.warn(this.t.none);
      this.warned = !this.devices.length;
      for (const device of this.devices) await this.poll(device);
      if (this.devices.length) wait = Math.max(Number(this.config.pollSeconds) || 30, 30, (this.devices.length + 1) * 5);
    } catch (err) {
      if (err.fatal) {
        this.log.error(`${err.message}. ${this.t.fatal}`);
        return;
      }
      this.log.warn(`${err.message} (${this.t.retry})`);
    }
    this.timer = setTimeout(() => this.run(), wait * 1000);
  }

  async poll(device) {
    try {
      const controls = await this.cloud.api(`devices/${device.deviceId}/controls`);
      const unit = this.units.get(device.deviceId) || this.setup(device);
      this.revive(unit.acc);
      this.seen.set(unit.acc.UUID, Date.now());
      for (const control of controls) {
        this.logControlDiagnostics(unit, control);
        const key = `${control.name}-${control.zoneId ?? 0}`;
        if (!unit.items.has(key)) unit.items.set(key, this.add(unit, key, control, controls));
        const item = unit.items.get(key);
        // Kurz nach dem Schalten meldet die Cloud oft noch den alten Wert.
        if (item && Date.now() > (item.hold || 0)) item.update(control);
      }
    } catch (err) {
      // Zu viele Anfragen oder abgelehnter Schlüssel: ganze Runde abbrechen. Offline-Gerät: weiter.
      if (err.fatal || [401, 403, 429].includes(err.status)) throw err;
      this.log.warn(`${device.nickname || device.deviceId}: ${err.message}`);
    }
  }

  // Beta diagnostics: log control metadata once, without credentials or arbitrary payloads.
  logControlDiagnostics(unit, control) {
    const id = `${unit.id}:${control.name}:${control.type}:${control.zoneId ?? ''}`;
    if (this.diagnosedControls.has(id)) return;
    this.diagnosedControls.add(id);

    const hidden = /token|key|auth|secret|password|serial|device.?id/i;
    const fields = Object.keys(control).filter((key) => !hidden.test(key)).sort();
    const safeFields = {};
    for (const key of ['value', 'state', 'status', 'active', 'enabled', 'alarm', 'doorState',
      'doorStatus', 'isOpen', 'open', 'delay', 'zoneId', 'zonePosition', 'currentMode',
      'iceMakerMode', 'unit', 'target']) {
      const value = control[key];
      if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) {
        if (value !== undefined) safeFields[key] = value;
      }
    }
    this.log.info(`[Beta-Diagnose] ${unit.name}: ${control.name} (${control.type}); Felder: ${fields.join(', ')}; Status: ${JSON.stringify(safeFields)}`);
  }

  // Veraltete Werte als „Keine Antwort“ melden, auch für Geräte, die seit dem Start fehlen.
  checkStale() {
    const { Characteristic: C, HapStatusError, HAPStatus } = this.api.hap;
    const accessories = new Map(this.cached);
    for (const { acc } of this.units.values()) accessories.set(acc.UUID, acc);
    // Bei langem Abfrageintervall nicht zwischen zwei Abfragen auslösen
    const limit = Math.max(STALE_MS, (Number(this.config.pollSeconds) || 30) * 3000);
    for (const [uuid, acc] of accessories) {
      if (Date.now() - (this.seen.get(uuid) || this.started) < limit) continue;
      for (const service of acc.services) {
        if (service.UUID === this.api.hap.Service.AccessoryInformation.UUID) continue;
        for (const char of service.characteristics) {
          if (char.UUID === C.Name.UUID || char.UUID === C.ConfiguredName.UUID) continue;
          char.updateValue(new HapStatusError(HAPStatus.SERVICE_COMMUNICATION_FAILURE));
        }
      }
    }
  }

  // Nach einem Ausfall alle Fehlerzustände aufheben, die neuen Werte folgen direkt danach.
  revive(acc) {
    for (const service of acc.services) {
      for (const char of service.characteristics) {
        if (char.statusCode) char.updateValue(char.value);
      }
    }
  }

  setup(device) {
    const { Service, Characteristic } = this.api.hap;
    const uuid = this.api.hap.uuid.generate(`liebherr-${device.deviceId}`);
    const name = device.nickname || device.deviceName || this.t.appliance;
    let acc = this.cached.get(uuid);
    if (!acc) {
      acc = new this.api.platformAccessory(name, uuid);
      this.api.registerPlatformAccessories(PLUGIN, PLATFORM, [acc]);
    }
    acc.getService(Service.AccessoryInformation)
      .setCharacteristic(Characteristic.Manufacturer, 'Liebherr')
      .setCharacteristic(Characteristic.Model, device.deviceName || device.deviceType || 'SmartDevice')
      .setCharacteristic(Characteristic.SerialNumber, device.deviceId);
    this.log.info(`${this.t.found}: ${name} (${device.deviceId})`);
    const unit = { id: device.deviceId, name, acc, items: new Map() };
    this.units.set(device.deviceId, unit);
    return unit;
  }

  service(unit, type, key, name) {
    const { Characteristic } = this.api.hap;
    const service = unit.acc.getServiceById(type, key) || unit.acc.addService(type, name, key);
    // Name nur beim ersten Anlegen setzen, sonst gehen Umbenennungen in der Home-App verloren
    if (!service.testCharacteristic(Characteristic.ConfiguredName)) {
      service.addOptionalCharacteristic(Characteristic.ConfiguredName);
      service.setCharacteristic(Characteristic.ConfiguredName, name);
    }
    return service;
  }

  async send(unit, item, control, data) {
    try {
      const body = control.zoneId === undefined || control.zoneId === null ? data : { zoneId: control.zoneId, ...data };
      await this.cloud.api(`devices/${unit.id}/controls/${control.name}`, body);
      item.hold = Date.now() + 20000;
    } catch (err) {
      this.log.error(`${unit.name}: ${err.message}`);
      throw new this.api.hap.HapStatusError(this.api.hap.HAPStatus.SERVICE_COMMUNICATION_FAILURE);
    }
  }

  add(unit, key, control, all) {
    const { Service, Characteristic: C } = this.api.hap;
    const zones = new Set(all.filter((c) => c.name === 'temperature').map((c) => c.zoneId));
    const zone = zones.size > 1 && control.zoneId != null ? ` ${this.t[String(control.zonePosition).toLowerCase()] || control.zoneId + 1}` : '';
    const label = (id) => (this.t[id] || id) + zone;
    let latest = control;
    const item = {};
    const set = (char, handler) => char.onSet((value) => handler(value));
    const follow = (apply) => {
      item.update = (c) => {
        latest = c;
        apply(c);
      };
      return item;
    };
    const toggle = (service, read, data) => {
      const on = service.getCharacteristic(C.On);
      set(on, (v) => this.send(unit, item, latest, data(v)));
      return follow((c) => on.updateValue(read(c)));
    };

    switch (control.type) {
      case 'TemperatureControl': {
        const service = this.service(unit, Service.Thermostat, key, label('temperature'));
        const cool = C.TargetHeatingCoolingState.COOL;
        service.getCharacteristic(C.TargetHeatingCoolingState).updateValue(cool).setProps({ validValues: [cool] });
        const { unit: u, min, max } = control;
        const target = service.getCharacteristic(C.TargetTemperature);
        const low = Math.floor(celsius(min ?? -28, min == null ? '°C' : u));
        const high = Math.ceil(celsius(max ?? 20, max == null ? '°C' : u));
        target.value = Math.min(high, Math.max(low, celsius(control.target ?? min ?? 5, u)));
        target.setProps({ minValue: low, maxValue: high, minStep: 1 });
        set(target, (v) => {
          let value = native(v, latest.unit);
          const steps = latest.setTemperatureStepsEnabled ? latest.setTemperatureSteps || [] : [];
          if (steps.length) value = steps.reduce((a, b) => (Math.abs(b - value) < Math.abs(a - value) ? b : a));
          return this.send(unit, item, latest, { target: value, unit: latest.unit });
        });
        return follow((c) => {
          if (c.value != null) {
            service.updateCharacteristic(C.CurrentTemperature, celsius(c.value, c.unit));
            service.updateCharacteristic(C.CurrentHeatingCoolingState, C.CurrentHeatingCoolingState.COOL);
          }
          if (c.target != null) target.updateValue(Math.min(high, Math.max(low, celsius(c.target, c.unit))));
        });
      }
      case 'ToggleControl':
        return toggle(this.service(unit, Service.Switch, key, label(control.name)), (c) => !!c.value, (v) => ({ value: !!v }));
      case 'AutoDoorControl':
        return toggle(this.service(unit, Service.Switch, key, label('autodoor')),
          (c) => String(c.value).toLowerCase() !== 'closed', (v) => ({ value: !!v }));
      case 'IceMakerControl': {
        const mode = (c) => String(c.iceMakerMode).toUpperCase();
        const ice = toggle(this.service(unit, Service.Switch, key, label('icemaker')),
          (c) => mode(c) !== 'OFF', (v) => ({ iceMakerMode: v ? 'ON' : 'OFF' }));
        if (!control.hasMaxIce) return ice;
        const max = this.service(unit, Service.Switch, `${key}-max`, label('maxice')).getCharacteristic(C.On);
        set(max, (v) => this.send(unit, ice, latest, { iceMakerMode: v ? 'MAX_ICE' : 'ON' }));
        const base = ice.update;
        ice.update = (c) => {
          base(c);
          max.updateValue(mode(c) === 'MAX_ICE');
        };
        return ice;
      }
      case 'HydroBreezeControl': {
        const service = this.service(unit, Service.Fanv2, key, label('hydrobreeze'));
        const active = service.getCharacteristic(C.Active);
        const speed = service.getCharacteristic(C.RotationSpeed);
        const send = (level) => this.send(unit, item, latest, { hydroBreezeMode: BREEZE[level] });
        set(speed, (v) => send(Math.min(3, Math.ceil(v / 33.4))));
        set(active, (v) => {
          const on = String(latest.currentMode).toUpperCase() !== 'OFF';
          // Beim Einschalten eine bereits laufende Stufe nicht überschreiben
          if (!v) return send(0);
          return on ? undefined : send(2);
        });
        return follow((c) => {
          const level = Math.max(0, BREEZE.indexOf(String(c.currentMode).toUpperCase()));
          active.updateValue(level ? 1 : 0);
          speed.updateValue(Math.round((level * 100) / 3));
        });
      }
      case 'PresentationLightControl': {
        const service = this.service(unit, Service.Lightbulb, key, label('presentationlight'));
        const on = service.getCharacteristic(C.On);
        const level = service.getCharacteristic(C.Brightness);
        const max = () => latest.max || 5;
        const send = (target) => this.send(unit, item, latest, { target });
        set(level, (v) => send(Math.ceil((v / 100) * max())));
        set(on, (v) => {
          if (!v) return send(0);
          return latest.value > 0 ? undefined : send(max());
        });
        return follow((c) => {
          on.updateValue(c.value > 0);
          level.updateValue(Math.min(100, Math.round(((c.value || 0) / max()) * 100)));
        });
      }
      default:
        this.log.debug(`${unit.name}: ${control.name} (${control.type}) not supported`);
        return null;
    }
  }
}

module.exports = (api) => api.registerPlatform(PLATFORM, Platform);
