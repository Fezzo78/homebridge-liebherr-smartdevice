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
    presentationlight: 'Light', hydrobreeze: 'HydroBreeze', biofreshplus: 'BioFreshPlus', bio00: '0 °C / 0 °C', bio0m2: '0 °C / −2 °C', biom2m2: '−2 °C / −2 °C', biom20: '−2 °C / 0 °C', top: 'top', middle: 'middle', bottom: 'bottom',
    tempalarm: 'Temperature alarm', dooralarm: 'Door alarm', bottletimer: 'BottleTimer', bottledone: 'Bottle ready',
  },
  de: {
    missing: 'API-Schlüssel fehlt, Plugin ist inaktiv.', found: 'Gefunden', none: 'Kein verbundenes Gerät gefunden',
    fatal: 'Keine weiteren Anfragen, bitte neuen API-Schlüssel erzeugen und Homebridge neu starten.', retry: 'neuer Versuch in 5 Minuten',
    appliance: 'Kühlgerät', temperature: 'Temperatur', superfrost: 'SuperFrost', supercool: 'SuperCool',
    partymode: 'Partymodus', nightmode: 'Nachtmodus', icemaker: 'Eiswürfelbereiter', maxice: 'MaxIce', autodoor: 'Tür öffnen',
    presentationlight: 'Licht', hydrobreeze: 'HydroBreeze', biofreshplus: 'BioFreshPlus', bio00: '0 °C / 0 °C', bio0m2: '0 °C / −2 °C', biom2m2: '−2 °C / −2 °C', biom20: '−2 °C / 0 °C', top: 'oben', middle: 'mitte', bottom: 'unten',
    tempalarm: 'Temperaturalarm', dooralarm: 'Türalarm', bottletimer: 'BottleTimer', bottledone: 'Flasche fertig',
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
    this.matterCached = new Map();
    this.matterRegistered = new Set();
    this.units = new Map();
    this.seen = new Map();
    this.pendingTimers = new Set();
    this.stopping = false;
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
      this.stopping = true;
      clearTimeout(this.timer);
      clearInterval(this.watchdog);
      for (const timer of this.pendingTimers) clearTimeout(timer);
      this.pendingTimers.clear();
    });
  }

  configureAccessory(accessory) {
    this.cached.set(accessory.UUID, accessory);
  }

  // Matter accessories are cached separately from HAP PlatformAccessories.
  configureMatterAccessory(accessory) {
    this.matterCached.set(accessory.UUID, accessory);
  }

  // Eine gemeinsame Schleife: hält das Abfragelimit der Beta-API ein.
  async run() {
    if (this.stopping) return;
    let wait = 300;
    try {
      // Die API liefert nur verbundene Geräte: jede Runde neu lesen, nichts löschen.
      this.devices = await this.cloud.api('devices');
      if (!this.devices.length && !this.warned) this.log.warn(this.t.none);
      this.warned = !this.devices.length;
      for (const device of this.devices) {
        if (this.stopping) return;
        await this.poll(device);
      }
      if (this.devices.length) wait = Math.max(Number(this.config.pollSeconds) || 30, 30, (this.devices.length + 1) * 5);
    } catch (err) {
      if (err.fatal) {
        this.log.error(`${err.message}. ${this.t.fatal}`);
        return;
      }
      this.log.warn(`${err.message} (${this.t.retry})`);
    }
    if (!this.stopping) this.timer = setTimeout(() => this.run(), wait * 1000);
  }

  async poll(device) {
    if (this.stopping) return;
    try {
      const controls = await this.cloud.api(`devices/${device.deviceId}/controls`);
      const unit = this.units.get(device.deviceId) || this.setup(device);
      this.revive(unit.acc);
      this.seen.set(unit.acc.UUID, Date.now());
      for (const control of controls) {
        const key = `${control.name}-${control.zoneId ?? 0}`;
        if (!unit.items.has(key)) unit.items.set(key, this.add(unit, key, control, controls));
        const item = unit.items.get(key);
        // Kurz nach dem Schalten meldet die Cloud oft noch den alten Wert.
        if (item && Date.now() > (item.hold || 0)) item.update(control);
      }
      this.alarms(unit, controls);
      await this.updateMatterTemperatures(unit, controls);
      await this.updateMatterControls(unit, controls);
    } catch (err) {
      // Zu viele Anfragen oder abgelehnter Schlüssel: ganze Runde abbrechen. Offline-Gerät: weiter.
      if (err.fatal || [401, 403, 429].includes(err.status)) throw err;
      this.log.warn(`${device.nickname || device.deviceId}: ${err.message}`);
    }
  }

  // Matter exposes measured appliance temperatures as read-only temperature sensors.
  // A refrigerator setpoint is deliberately not modelled as a room thermostat.
  async updateMatterTemperatures(unit, controls) {
    const matter = this.api.matter;
    if (!matter) return;

    for (const control of controls) {
      if (control.type !== 'TemperatureControl') continue;

      const zoneId = control.zoneId ?? 0;
      const uuid = this.api.hap.uuid.generate(`liebherr-matter-temperature-${unit.id}-${zoneId}`);
      const zone = controls.filter((item) => item.type === 'TemperatureControl').length > 1
        ? ` ${this.t[String(control.zonePosition).toLowerCase()] || Number(zoneId) + 1}` : '';
      const displayName = `${unit.name}${zone} ${this.t.temperature}`;
      const measuredValue = control.value == null ? null : Math.round(celsius(control.value, control.unit) * 100);
      const cached = this.matterCached.get(uuid);

      try {
        if (!this.matterRegistered.has(uuid)) {
          await matter.registerPlatformAccessories(PLUGIN, PLATFORM, [{
            UUID: uuid,
            displayName,
            deviceType: matter.deviceTypes.TemperatureSensor,
            manufacturer: 'Liebherr',
            model: unit.acc.getService(this.api.hap.Service.AccessoryInformation)
              .getCharacteristic(this.api.hap.Characteristic.Model).value || 'SmartDevice',
            serialNumber: `${unit.id}-${zoneId}`,
            context: cached?.context || { deviceId: unit.id, zoneId },
            clusters: { temperatureMeasurement: { measuredValue } },
          }]);
          this.matterRegistered.add(uuid);
        }

        await matter.updateAccessoryState(uuid, 'temperatureMeasurement', { measuredValue });
      } catch (err) {
        this.log.warn(`${displayName}: Matter update failed: ${err.message}`);
      }
    }
  }

  // Publish real appliance controls as native Matter endpoints where their semantics match.
  async updateMatterControls(unit, controls) {
    const matter = this.api.matter;
    if (!matter) return;

    const publish = async ({ id, name, deviceType, cluster, state, extraClusters = {}, handlers }) => {
      const uuid = this.api.hap.uuid.generate(`liebherr-matter-control-${unit.id}-${id}`);
      const cached = this.matterCached.get(uuid);
      const accessory = {
        UUID: uuid,
        displayName: `${unit.name} ${name}`,
        deviceType,
        manufacturer: 'Liebherr',
        model: unit.acc.getService(this.api.hap.Service.AccessoryInformation)
          .getCharacteristic(this.api.hap.Characteristic.Model).value || 'SmartDevice',
        serialNumber: `${unit.id}-${id}`,
        context: cached?.context || { deviceId: unit.id, controlId: id },
        clusters: { [cluster]: state, ...extraClusters },
        handlers,
      };
      try {
        if (!this.matterRegistered.has(uuid)) {
          await matter.registerPlatformAccessories(PLUGIN, PLATFORM, [accessory]);
          this.matterRegistered.add(uuid);
        }
        await matter.updateAccessoryState(uuid, cluster, state);
        for (const [extraCluster, extraState] of Object.entries(extraClusters)) {
          await matter.updateAccessoryState(uuid, extraCluster, extraState);
        }
      } catch (err) {
        this.log.warn(`${accessory.displayName}: Matter update failed: ${err.message}`);
      }
    };

    for (const control of controls) {
      const zoneId = control.zoneId ?? 0;
      const key = `${control.name}-${zoneId}`;
      const item = {};
      const send = (data) => this.send(unit, item, control, data);
      // Handler werden nur einmal registriert, deshalb immer den letzten Stand lesen
      this.latestControls ||= new Map();
      const stateKey = `${unit.id}-${key}`;
      this.latestControls.set(stateKey, control);
      const latest = () => this.latestControls.get(stateKey);
      const light = async (target) => {
        await send({ target });
        this.latestControls.set(stateKey, { ...latest(), value: target });
      };

      if (control.type === 'HydroBreezeControl') {
        const level = Math.max(0, BREEZE.indexOf(String(control.currentMode || 'OFF').toUpperCase()));
        const fanTypes = matter.types?.FanControl;
        const fanMode = fanTypes?.FanMode || { Off: 0, Low: 1, Medium: 2, High: 3 };
        const sequence = fanTypes?.FanModeSequence?.OffLowMedHigh ?? 0;
        const mode = [fanMode.Off, fanMode.Low, fanMode.Medium, fanMode.High][level];
        const percent = [0, 33, 66, 100][level];
        await publish({
          id: `${key}-fan`,
          name: this.t.hydrobreeze,
          deviceType: matter.deviceTypes.Fan,
          cluster: 'fanControl',
          state: {
            fanMode: mode,
            fanModeSequence: sequence,
            percentSetting: percent,
            percentCurrent: percent,
          },
          handlers: {
            fanControl: {
              fanModeChange: async (args) => {
                const selected = [fanMode.Off, fanMode.Low, fanMode.Medium, fanMode.High]
                  .indexOf(args?.fanMode);
                if (selected < 0) throw new matter.status.InvalidAction('Unsupported HydroBreeze mode');
                return send({ hydroBreezeMode: BREEZE[selected] });
              },
              percentSettingChange: async (args) => {
                const value = Number(args?.percentSetting) || 0;
                const selected = value <= 0 ? 0 : value <= 33 ? 1 : value <= 66 ? 2 : 3;
                return send({ hydroBreezeMode: BREEZE[selected] });
              },
            },
          },
        });
      } else if (control.type === 'PresentationLightControl') {
        const max = Number(control.max) > 0 ? Number(control.max) : 5;
        const value = Math.max(0, Math.min(max, Number(control.value) || 0));
        await publish({
          id: `${key}-light`,
          name: this.t.presentationlight,
          deviceType: matter.deviceTypes.DimmableLight,
          cluster: 'onOff',
          state: { onOff: value > 0 },
          extraClusters: {
            levelControl: {
              currentLevel: value > 0 ? Math.max(1, Math.min(254, Math.round(value / max * 254))) : 1,
              minLevel: 1,
              maxLevel: 254,
            },
          },
          handlers: {
            onOff: {
              on: async () => (Number(latest().value) > 0 ? undefined : light(Number(latest().max) || 5)),
              off: async () => light(0),
            },
            levelControl: {
              moveToLevel: async (args) => {
                const level = Math.max(1, Math.min(254, Number(args?.level) || 1));
                return light(Math.ceil((level / 254) * (Number(latest().max) || 5)));
              },
            },
          },
        });
      }
    }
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
    const unit = { id: device.deviceId, name, acc, items: new Map(), alarms: new Map() };
    this.units.set(device.deviceId, unit);
    this.bottleTimer(unit);
    return unit;
  }

  // 0 schaltet die jeweilige Funktion ab.
  option(key, fallback) {
    const value = Number(this.config[key] ?? fallback);
    return Number.isFinite(value) && value >= 0 ? value : fallback;
  }

  // Die API meldet keine Alarme, sie werden aus den Messwerten berechnet.
  // Fehlende oder nicht mehr gelieferte Werte setzen den Alarm sicher zurück.
  alarms(unit, controls) {
    const { Service, Characteristic: C } = this.api.hap;
    const margin = this.option('temperatureAlarmMargin', 3);
    const doorDelay = this.option('doorAlarmMinutes', 5);
    const current = new Set();
    for (const c of controls) {
      let key, active, delay, type, reference;
      if (c.type === 'TemperatureControl' && margin > 0) {
        key = `tempalarm-${c.zoneId ?? 0}`; current.add(key);
        if (c.value == null || c.target == null) {
          const state = unit.alarms.get(key) || {}; state.since = null; state.seen = Date.now(); unit.alarms.set(key, state);
          const sensor = unit.acc.getServiceById(Service.LeakSensor, key);
          if (sensor) sensor.updateCharacteristic(C.LeakDetected, 0);
          continue;
        }
        const boost = controls.some((o) => ['supercool', 'superfrost'].includes(o.name) && o.zoneId === c.zoneId && o.value);
        active = !boost && celsius(c.value, c.unit) - celsius(c.target, c.unit) > margin;
        [delay, type, reference] = [this.option('temperatureAlarmMinutes', 30), 'tempalarm', c.target];
      } else if (c.type === 'AutoDoorControl' && doorDelay > 0) {
        key = `dooralarm-${c.zoneId ?? 0}`; current.add(key);
        active = String(c.value).toLowerCase() === 'open'; [delay, type] = [doorDelay, 'dooralarm'];
      } else continue;
      const zone = c.zoneId != null && controls.filter((o) => o.type === c.type).length > 1
        ? ` ${this.t[String(c.zonePosition).toLowerCase()] || c.zoneId + 1}` : '';
      const critical = type === 'tempalarm';
      const old = critical && unit.acc.getServiceById(Service.MotionSensor, key);
      if (old) unit.acc.removeService(old);
      const sensor = this.service(unit, critical ? Service.LeakSensor : Service.MotionSensor, key, this.t[type] + zone);
      const now = Date.now(); const state = unit.alarms.get(key) || {};
      if (!active || state.reference !== reference || now - state.seen > 600000) state.since = active ? now : null;
      else state.since = state.since || now;
      Object.assign(state, { seen: now, reference }); unit.alarms.set(key, state);
      const alarm = !!state.since && now - state.since >= delay * 60000;
      sensor.updateCharacteristic(critical ? C.LeakDetected : C.MotionDetected, critical ? Number(alarm) : alarm);
    }
    for (const [key, state] of unit.alarms) {
      if (current.has(key)) continue;
      state.since = null; state.seen = Date.now();
      const temp = unit.acc.getServiceById(Service.LeakSensor, key); if (temp) temp.updateCharacteristic(C.LeakDetected, 0);
      const door = unit.acc.getServiceById(Service.MotionSensor, key); if (door) door.updateCharacteristic(C.MotionDetected, false);
    }
  }

  // Eigener Timer im Plugin: Deadline und Abschlusszustand werden im Accessory-Kontext gespeichert.
  bottleTimer(unit) {
    const { Service, Characteristic: C } = this.api.hap;
    const minutes = this.option('bottleTimerMinutes', 30);
    if (!minutes) return;

    const timer = this.service(unit, Service.Switch, 'bottletimer', this.t.bottletimer);
    const done = this.service(unit, Service.MotionSensor, 'bottledone', this.t.bottledone);
    const on = timer.getCharacteristic(C.On);
    const context = unit.acc.context || (unit.acc.context = {});
    const state = context.bottleTimer || {};
    let pending;
    let reset;

    const persist = () => {
      // Homebridge serializes accessory context when platform accessories are updated.
      if (typeof this.api.updatePlatformAccessories === 'function') {
        this.api.updatePlatformAccessories([unit.acc]);
      }
    };
    const clear = () => {
      clearTimeout(pending);
      clearTimeout(reset);
      this.pendingTimers.delete(pending);
      this.pendingTimers.delete(reset);
      pending = undefined;
      reset = undefined;
    };
    const scheduleReset = (until) => {
      const remaining = until - Date.now();
      if (remaining <= 0) {
        done.updateCharacteristic(C.MotionDetected, false);
        delete context.bottleTimer;
        persist();
        return;
      }
      done.updateCharacteristic(C.MotionDetected, true);
      reset = setTimeout(() => {
        this.pendingTimers.delete(reset);
        reset = undefined;
        done.updateCharacteristic(C.MotionDetected, false);
        delete context.bottleTimer;
        persist();
      }, remaining);
      this.pendingTimers.add(reset);
    };
    const scheduleFinish = (deadline) => {
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        on.updateValue(false);
        done.updateCharacteristic(C.MotionDetected, true);
        context.bottleTimer = { doneUntil: Date.now() + 60000 };
        persist();
        scheduleReset(context.bottleTimer.doneUntil);
        return;
      }
      on.updateValue(true);
      pending = setTimeout(() => {
        this.pendingTimers.delete(pending);
        pending = undefined;
        on.updateValue(false);
        done.updateCharacteristic(C.MotionDetected, true);
        context.bottleTimer = { doneUntil: Date.now() + 60000 };
        persist();
        scheduleReset(context.bottleTimer.doneUntil);
      }, remaining);
      this.pendingTimers.add(pending);
    };

    clear();
    if (Number.isFinite(state.deadline) && state.deadline > Date.now()) {
      scheduleFinish(state.deadline);
    } else if (Number.isFinite(state.doneUntil) && state.doneUntil > Date.now()) {
      on.updateValue(false);
      scheduleReset(state.doneUntil);
    } else {
      delete context.bottleTimer;
      on.updateValue(false);
      done.updateCharacteristic(C.MotionDetected, false);
    }

    on.onSet((value) => {
      clear();
      done.updateCharacteristic(C.MotionDetected, false);
      if (!value) {
        delete context.bottleTimer;
        on.updateValue(false);
        persist();
        return;
      }
      const deadline = Date.now() + Math.min(minutes, 1440) * 60000;
      context.bottleTimer = { deadline };
      persist();
      scheduleFinish(deadline);
    });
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
      case 'BioFreshPlusControl': {
        const modes = {
          ZERO_ZERO: 'bio00',
          ZERO_MINUS_TWO: 'bio0m2',
          MINUS_TWO_MINUS_TWO: 'biom2m2',
          MINUS_TWO_ZERO: 'biom20',
        };
        const supported = [...new Set((control.supportedModes || [])
          .map((mode) => String(mode).toUpperCase())
          .filter((mode) => Object.hasOwn(modes, mode)))];
        const currentMode = String(control.currentMode || '').toUpperCase();
        if (currentMode && Object.hasOwn(modes, currentMode) && !supported.includes(currentMode)) {
          supported.push(currentMode);
        }
        const multipleZones = all.filter((c) => c.type === 'BioFreshPlusControl').length > 1;
        const zoneSuffix = multipleZones
          ? ` ${this.t[String(control.zonePosition).toLowerCase()] || Number(control.zoneId) + 1}`
          : '';
        const modeServices = new Map();
        for (const mode of supported) {
          const modeName = this.t[modes[mode]];
          const service = this.service(
            unit,
            Service.Switch,
            `${key}-mode-${mode.toLowerCase()}`,
            `${this.t.biofreshplus}${zoneSuffix}: ${modeName}`,
          );
          const characteristic = service.getCharacteristic(C.On);
          set(characteristic, async (value) => {
            if (value) {
              await this.send(unit, item, latest, { bioFreshPlusMode: mode });
            } else {
              characteristic.updateValue(String(latest.currentMode || '').toUpperCase() === mode);
            }
          });
          modeServices.set(mode, characteristic);
        }
        return follow((c) => {
          latest = c;
          const selected = String(c.currentMode || '').toUpperCase();
          for (const [mode, characteristic] of modeServices) {
            characteristic.updateValue(selected === mode);
          }
        });
      }
      case 'HydroBreezeControl': {
        const service = this.service(unit, Service.Fanv2, key, label('hydrobreeze'));
        const active = service.getCharacteristic(C.Active);
        const speed = service.getCharacteristic(C.RotationSpeed);
        const send = (level) => this.send(unit, item, latest, { hydroBreezeMode: BREEZE[level] });
        let speedAt = 0;
        set(speed, (v) => {
          speedAt = Date.now();
          return send(Math.min(3, Math.ceil(v / 33.4)));
        });
        set(active, async (v) => {
          const on = String(latest.currentMode).toUpperCase() !== 'OFF';
          // Beim Einschalten eine bereits laufende Stufe nicht überschreiben
          if (!v) return send(0);
          if (on) return undefined;
          // Kurz warten: HomeKit schickt die gewählte Stufe oft gleichzeitig mit
          const asked = Date.now();
          await new Promise((resolve) => setTimeout(resolve, 300));
          return speedAt >= asked - 300 ? undefined : send(2);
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
        let levelAt = 0;
        set(level, (v) => {
          levelAt = Date.now();
          return send(Math.ceil((v / 100) * max()));
        });
        set(on, async (v) => {
          if (!v) return send(0);
          if (latest.value > 0) return undefined;
          // Kurz warten: HomeKit schickt die Helligkeit oft gleichzeitig mit
          const asked = Date.now();
          await new Promise((resolve) => setTimeout(resolve, 300));
          return levelAt >= asked - 300 ? undefined : send(max());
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
module.exports.Platform = Platform;
