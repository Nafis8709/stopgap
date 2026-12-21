import { addDays } from './engine/risk.js';

export const SAMPLE_LABEL = 'stopgap-sample';

export const SAMPLE_PLANT = {
  equipment: [
    { tag: 'TK-101', name: 'Feed tank', x: 80, y: 340 },
    { tag: 'P-101', name: 'Feed pump', x: 220, y: 340 },
    { tag: 'E-101', name: 'Feed heater', x: 350, y: 250 },
    { tag: 'R-201', name: 'Reactor', x: 490, y: 170 },
    { tag: 'V-201', name: 'Separator', x: 640, y: 250 },
    { tag: 'P-202', name: 'Transfer pump', x: 640, y: 400 },
    { tag: 'T-301', name: 'Column', x: 800, y: 290 },
    { tag: 'E-301', name: 'Condenser', x: 930, y: 130 },
    { tag: 'V-301', name: 'Reflux drum', x: 1060, y: 220 },
    { tag: 'TK-401', name: 'Product tank', x: 1060, y: 400 },
  ],
  links: [['TK-101', 'P-101'], ['P-101', 'E-101'], ['E-101', 'R-201'], ['R-201', 'V-201'], ['V-201', 'P-202'], ['P-202', 'T-301'], ['T-301', 'E-301'], ['E-301', 'V-301'], ['V-301', 'T-301'], ['T-301', 'TK-401']],
};

/** Work orders as a plant might write them. Nothing marks which ones matter: the scan has to find them. */
export function sampleTickets(today) {
  const on = (n) => addDays(today, n);
  return [
    { summary: 'R-201 keeps tripping during start-up', description: `High pressure trip bypassed on R-201 so the batch could finish. Installed ${on(-54)}. Keep until the new transmitter arrives.`, confirm: { expiresAt: on(-12) } },
    { summary: 'Control room noise complaint', description: `Night shift could not concentrate. Silenced the high pressure alarm PAH-201 on R-201 for now. Installed ${on(-31)}.`, done: true },
    { summary: 'P-202 discharge line dripping', description: `Temporary hose fitted on P-202 around the cracked elbow. Installed ${on(-25)}.`, confirm: { expiresAt: on(5) } },
    { summary: 'V-201 level transmitter drifting', description: `Inhibited the low level alarm on V-201 pending replacement. Installed ${on(-10)}.`, confirm: { expiresAt: on(20) } },
    { summary: 'T-301 level control hunting', description: `LIC-301 left in manual on T-301, temporarily, until tuning is done. Since ${on(-33)}.`, confirm: { expiresAt: on(-3) } },
    { summary: 'E-301 flange weeping', description: `Leak clamp fitted on E-301 until the next shutdown. Installed ${on(-140)}.`, done: true },
    { summary: 'PSV-401 failed its bench test', description: `Relief valve isolated on TK-401 pending the spare. Installed ${on(-18)}.`, confirm: { expiresAt: on(12) } },
    { summary: 'P-101 motor burnt out', description: `Loan pump running at P-101 until the motor is repaired. Installed ${on(-28)}.`, confirm: { expiresAt: on(2), extendTo: on(30), reason: 'The motor rewind is four weeks late.' } },
    { summary: 'XV-401 slow to close', description: `Forced output to XV-401 on TK-401 as an interim measure. Installed ${on(-47)}.`, done: true },
    { summary: 'E-101 drain blocked', description: `Temporary hose on E-101 to drain the shell. Hose removed and line tested the same day. Installed ${on(-9)}.`, done: true },
    { summary: 'Replace bearing on P-101', description: 'Vibration above limit. Bearing replaced and aligned.', done: true },
    { summary: 'Repaint handrails at TK-101', description: 'Corrosion on the access platform handrails.' },
  ];
}
